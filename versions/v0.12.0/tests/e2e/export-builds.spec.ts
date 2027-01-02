import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { installFileDriver } from './helpers';

const deck = `title: Export Builds
theme: Kestrel, 1
builds: all

# First

First paragraph.

Second paragraph.

---

[.builds: notFirst]

# Second

Visible first.

Hidden second.
`;

test('exported HTML player supports build steps without reflowing', async ({
  page,
  context,
}) => {
  await installFileDriver(page, deck, 'export-builds.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page).toHaveTitle('Export Builds — Decklide');

  await page.getByRole('button', { name: '导出', exact: true }).click();
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('export-builds.zip');
  await download.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const indexHtml = strFromU8(archive['index.html']);
  expect(indexHtml).toContain('data-build-total="2"');
  expect(indexHtml).toContain('data-build-total="1"');
  expect(indexHtml).toContain('data-ds-build-step="0"');

  const extractRoot = test.info().outputPath('export-builds-player');
  fs.mkdirSync(extractRoot, { recursive: true });
  for (const [name, bytes] of Object.entries(archive)) {
    if (name.endsWith('/')) continue;
    const target = path.join(extractRoot, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  }
  await context.setOffline(true);
  const player = await context.newPage();
  const playerErrors: string[] = [];
  player.on('pageerror', (error) => playerErrors.push(error.message));
  await player.goto(pathToFileURL(path.join(extractRoot, 'index.html')).href);
  await expect(player.locator('.export-counter')).toHaveText('1 / 2');
  await expect(player.locator('#export-build-counter')).toHaveText('构建 0 / 2');
  await expect(player.locator('.export-slide').nth(0).locator('[data-ds-build-step="1"]')).toHaveClass(
    /ds-build-hidden/,
  );
  await expect(player.locator('.export-slide').nth(0).locator('[data-ds-build-step="2"]')).toHaveClass(
    /ds-build-hidden/,
  );

  await player.getByRole('button', { name: '下一页', exact: true }).click();
  await expect(player.locator('#export-build-counter')).toHaveText('构建 1 / 2');
  await expect(player.locator('.export-slide').nth(0).locator('[data-ds-build-step="1"]')).not.toHaveClass(
    /ds-build-hidden/,
  );
  await expect(player.locator('.export-slide').nth(0).locator('[data-ds-build-step="2"]')).toHaveClass(
    /ds-build-hidden/,
  );
  await player.getByRole('button', { name: '下一页', exact: true }).click();
  await expect(player.locator('#export-build-counter')).toHaveText('构建 2 / 2');
  await expect(player.locator('.export-slide').nth(0).locator('.ds-build-hidden')).toHaveCount(0);

  await player.getByRole('button', { name: '下一页', exact: true }).click();
  await expect(player.locator('.export-counter')).toHaveText('2 / 2');
  await expect(player.locator('#export-build-counter')).toHaveText('构建 0 / 1');
  await expect(player.locator('.export-slide').nth(1).locator('[data-ds-build-step="0"]')).not.toHaveClass(
    /ds-build-hidden/,
  );
  await expect(player.locator('.export-slide').nth(1).locator('[data-ds-build-step="1"]')).toHaveClass(
    /ds-build-hidden/,
  );
  await player.getByRole('button', { name: '下一页', exact: true }).click();
  await expect(player.locator('#export-build-counter')).toHaveText('构建 1 / 1');
  await expect(player.locator('.export-slide').nth(1).locator('.ds-build-hidden')).toHaveCount(0);
  expect(playerErrors).toEqual([]);
  await context.setOffline(false);
  await player.close();
});
