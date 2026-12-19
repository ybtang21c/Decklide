import fs from 'node:fs';
import { expect, test } from 'playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { openSample, waitForServiceWorker } from './helpers';

test('PWA shell, fonts, MathJax and export work after an offline reload', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '内置示例', exact: true })).toBeVisible();
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('.dp-empty-state')).toBeVisible();
  await openSample(page);
  await page.locator('.dp-grid-card').nth(12).dblclick();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('数学：行内与块级');
  await expect
    .poll(() => page.locator('.dp-single-viewport mjx-container').count())
    .toBeGreaterThan(0);
  await expect
    .poll(() => page.evaluate(() => document.fonts.status === 'loaded'))
    .toBe(true);

  await page.getByRole('button', { name: '导出', exact: true }).click();
  const downloadPromise = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('offline-export.zip');
  await download.saveAs(zipPath);
  const entries = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  expect(strFromU8(entries['index.html'])).toContain('Decklide');
  expect(entries['index.html']).toBeTruthy();
  await context.setOffline(false);
});
