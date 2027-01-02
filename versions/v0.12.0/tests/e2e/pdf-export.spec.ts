import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { openPdfFixtureFolder, pdfFixtureRoot } from './helpers';

function hashLayoutFolder(): Record<string, string> {
  const folder = path.join(pdfFixtureRoot, 'layout');
  const result: Record<string, string> = {};
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(absolute);
      } else {
        result[path.relative(pdfFixtureRoot, absolute)] = crypto
          .createHash('sha256')
          .update(fs.readFileSync(absolute))
          .digest('hex');
      }
    }
  };
  walk(folder);
  return result;
}

test('HTML/PDF export embeds rendered PDF first pages and never needs the source PDF', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const before = hashLayoutFolder();

  await openPdfFixtureFolder(page, 'layout');
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(9);
  await expect
    .poll(() =>
      page.locator('.ds-media--pdf img').evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);

  await page.getByRole('button', { name: '导出', exact: true }).click();
  const exportPanel = page.getByTestId('export-panel');
  await expect(exportPanel).toContainText('7 个本地资源');
  await expect(exportPanel.locator('.dp-export-warning')).toHaveCount(0);
  const downloadPromise = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('pdf-layout.zip');
  await download.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const names = Object.keys(archive);
  expect(names).toEqual(
    expect.arrayContaining([
      'index.html',
      'README.txt',
      'assets/media/single-page.page1.png',
      'assets/media/single-page.png',
      'assets/media/multipage.page1.png',
      'assets/media/crop-rotate.page1.png',
      'assets/media/transparent.page1.png',
      'assets/media/embedded-font.page1.png',
      'assets/media/standard-fonts.page1.png',
      'licenses/PDFJS-APACHE-2.0.txt',
      'licenses/ARIMO-OFL-1.1.txt',
    ]),
  );
  expect(names.filter((name) => name.endsWith('.pdf'))).toEqual([]);
  const indexHtml = strFromU8(archive['index.html']);
  const readme = strFromU8(archive['README.txt']);
  expect(indexHtml).toContain('assets/media/single-page.page1.png');
  expect(indexHtml).toContain('assets/media/crop-rotate.page1.png');
  expect(indexHtml).toContain('<title>本地 PDF 布局 — Decklide</title>');
  expect(indexHtml).not.toContain('src="blob:');
  expect(readme).toContain('本地 PDF 图片只内嵌第一页渲染图');
  expect(readme).toContain('不依赖接收方的 PDF 插件');

  // Extract and open the player while the browser is offline.
  const extractRoot = test.info().outputPath('pdf-layout-player');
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
  await expect(player.locator('.export-slide')).toHaveCount(7);
  await expect(player.locator('.export-slide .ds-media--pdf img')).toHaveCount(9);
  await expect
    .poll(() =>
      player.locator('.export-slide .ds-media--pdf img').evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      player.locator('.export-slide img').evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
  await expect(player.locator('.export-slide .ds-media-placeholder')).toHaveCount(0);
  expect(playerErrors).toEqual([]);
  await context.setOffline(false);
  await player.close();

  // Print stage uses the same already-rendered first pages, not a PDF plugin.
  await page.evaluate(() => {
    const target = window as unknown as { __printed: number };
    target.__printed = 0;
    window.print = () => {
      target.__printed += 1;
    };
  });
  await page.getByRole('button', { name: '导出', exact: true }).click();
  await page.getByTestId('print-button').click();
  await page.waitForFunction(
    () => (window as unknown as { __printed: number }).__printed === 1,
  );
  const printStage = page.locator('.export-stage[data-purpose="print"]');
  await expect(printStage.locator('.ds-slide')).toHaveCount(7);
  await expect(printStage.locator('.ds-media--pdf img')).toHaveCount(9);
  await expect(printStage.locator('.ds-media-placeholder')).toHaveCount(0);
  await expect(printStage.locator('iframe, object, embed')).toHaveCount(0);
  await expect
    .poll(() =>
      printStage.locator('.ds-media--pdf img').evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
  await page.emulateMedia({ media: 'print' });
  const pdfPath = test.info().outputPath('pdf-layout.pdf');
  await page.pdf({
    path: pdfPath,
    printBackground: true,
    preferCSSPageSize: true,
  });
  const pdfBytes = fs.readFileSync(pdfPath);
  expect(pdfBytes.length).toBeGreaterThan(500_000);
  const pdfText = pdfBytes.toString('latin1');
  expect((pdfText.match(/\/Type\s*\/Page\b/g) ?? []).length).toBe(7);
  expect((pdfText.match(/\/Subtype\s*\/Image\b/g) ?? []).length).toBeGreaterThan(0);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.export-stage[data-purpose="print"]')).toHaveCount(0);

  expect(pageErrors).toEqual([]);
  expect(hashLayoutFolder()).toEqual(before);
});
