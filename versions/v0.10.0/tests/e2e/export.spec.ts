import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import {
  imageFixturePaths,
  imageFixtureRoot,
  openFixtureFolderViaInput,
} from './helpers';

function hashFixtureFiles(): Record<string, string> {
  return Object.fromEntries(
    imageFixturePaths.map((relative) => [
      relative,
      crypto
        .createHash('sha256')
        .update(fs.readFileSync(path.join(imageFixtureRoot, relative)))
        .digest('hex'),
    ]),
  );
}

test('HTML export is a self-contained offline player; print uses final state and source bytes stay untouched', async ({
  page,
  context,
}) => {
  const before = hashFixtureFiles();
  const pageErrors: string[] = [];
  const remoteRequests: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (request.url().includes('example.invalid')) remoteRequests.push(request.url());
  });

  await openFixtureFolderViaInput(page);
  await page.getByRole('button', { name: '导出', exact: true }).click();
  const exportPanel = page.getByTestId('export-panel');
  await expect(exportPanel).toContainText('6 张可见幻灯片');
  await expect(exportPanel).toContainText('Monolith — Midnight');
  await expect(exportPanel).toContainText('3 个本地资源');
  await expect(exportPanel).toContainText('1 个远程媒体需要网络');
  await expect(exportPanel).toContainText('远程媒体需要网络');

  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
  const zipPath = test.info().outputPath('demo-html.zip');
  await download.saveAs(zipPath);
  expect(fs.statSync(zipPath).size).toBeLessThan(15 * 1024 * 1024);
  await expect(page.locator('.dp-export-progress')).toHaveCount(0);

  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const indexHtml = strFromU8(archive['index.html']);
  const readme = strFromU8(archive['README.txt']);
  expect(indexHtml).toContain('<title>本地媒体验证 — Decklide</title>');
  expect(indexHtml).toContain('本地图片与导出');
  expect(indexHtml).not.toContain('讲者备注：这一段只应出现在演讲者窗口');
  expect(readme).toContain('Decklide HTML 导出');
  expect(readme).toContain('HTML 播放器支持普通 builds、build-lists 与代码高亮的逐步前进/后退');
  expect(readme).toContain('本机/导入字体不会随包附带');
  for (const relative of imageFixturePaths.filter((item) => item.startsWith('assets/'))) {
    expect(archive[`assets/media/${relative}`]).toBeTruthy();
  }
  expect(archive['theme.json']).toBeTruthy();
  expect(strFromU8(archive['LICENSE'])).toContain('Apache License');
  expect(strFromU8(archive['NOTICE'])).toContain('Decklide');
  expect(strFromU8(archive['THIRD_PARTY_NOTICES.md'])).toContain('v0.10.0');
  expect(readme).toContain('Apache-2.0 许可');
  expect(JSON.parse(strFromU8(archive['theme.json'])).name).toBe('Monolith — Midnight');

  // Extract and open the exported player from file:// while the context is offline.
  const extractRoot = test.info().outputPath('offline-player');
  fs.mkdirSync(extractRoot, { recursive: true });
  for (const [name, bytes] of Object.entries(archive)) {
    if (name.endsWith('/')) continue;
    const target = path.join(extractRoot, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  }
  const player = await context.newPage();
  const playerErrors: string[] = [];
  player.on('pageerror', (error) => playerErrors.push(error.message));
  await context.setOffline(true);
  await player.goto(pathToFileURL(path.join(extractRoot, 'index.html')).href);
  await expect(player.locator('.export-slide')).toHaveCount(6);
  await expect(player.locator('.export-counter')).toHaveText('1 / 6');
  await expect(player.locator('.export-slide').nth(5)).toContainText('远程图片已拦截');
  await player.getByRole('button', { name: '下一页' }).click();
  await expect(player.locator('.export-counter')).toHaveText('2 / 6');
  await context.setOffline(false);
  await player.close();
  expect(playerErrors).toEqual([]);

  // Print path: render the final state and call the browser print dialog.
  await page.evaluate(() => {
    const target = window as unknown as { __printed: number };
    target.__printed = 0;
    window.print = () => {
      target.__printed += 1;
    };
  });
  await page.getByRole('button', { name: '导出', exact: true }).click();
  await page.getByTestId('print-button').click();
  await page.waitForFunction(() => (window as unknown as { __printed: number }).__printed === 1);
  await expect(page.locator('.export-stage[data-purpose="print"]')).toHaveCount(1);
  await expect(page.locator('.export-stage[data-purpose="print"] .ds-slide')).toHaveCount(6);

  // The actual print CSS/page path, including video fallback, produces a PDF.
  await page.emulateMedia({ media: 'print' });
  await expect(
    page.locator('.export-stage[data-purpose="print"] .ds-media--video video'),
  ).toBeHidden();
  await expect(
    page.locator('.export-stage[data-purpose="print"] .ds-media--video .ds-video-fallback'),
  ).toBeVisible();
  const pdfPath = test.info().outputPath('demo-print.pdf');
  await page.pdf({
    path: pdfPath,
    printBackground: true,
    preferCSSPageSize: true,
  });
  expect(fs.statSync(pdfPath).size).toBeGreaterThan(20_000);
  const pdfPages = (
    fs.readFileSync(pdfPath).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []
  ).length;
  expect(pdfPages).toBe(6);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.export-stage[data-purpose="print"]')).toHaveCount(0);
  await expect(page.locator('.dp-export-progress')).toHaveCount(0);

  expect(remoteRequests).toEqual([]);
  expect(hashFixtureFiles()).toEqual(before);
  expect(pageErrors).toEqual([]);
});
