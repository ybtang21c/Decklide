import fs from 'node:fs';
import { expect, test } from 'playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import { openPdfFixtureFolder } from './helpers';

test('PDF JavaScript, actions, forms, links and attachments stay static and do not enter exports', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  const dialogs: string[] = [];
  const actionRequests: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  page.on('request', (request) => {
    if (/open-action|form-action|form-focus|link-followed/.test(request.url())) {
      actionRequests.push(request.url());
    }
  });

  await openPdfFixtureFolder(page, 'security');
  await expect(page).toHaveTitle('PDF 静态内容 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(1);
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator('.ds-media--pdf img')
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);

  const interactive = await page.locator('.ds-slide').evaluate((slide) => ({
    links: slide.querySelectorAll('a').length,
    formControls: slide.querySelectorAll('input, button, select, textarea').length,
    forms: slide.querySelectorAll('form').length,
    embeds: slide.querySelectorAll('iframe, object, embed').length,
    tabbable: slide.querySelectorAll(
      '[tabindex]:not([tabindex="-1"]), a[href], button, input, select, textarea',
    ).length,
  }));
  expect(interactive).toEqual({
    links: 0,
    formControls: 0,
    forms: 0,
    embeds: 0,
    tabbable: 0,
  });
  expect(actionRequests).toEqual([]);
  expect(dialogs).toEqual([]);

  await page.getByRole('button', { name: '导出', exact: true }).click();
  await expect(page.getByTestId('export-panel')).toBeVisible();
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('pdf-security.zip');
  await download.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const indexHtml = strFromU8(archive['index.html']);
  expect(archive['assets/media/active-content.page1.png']).toBeTruthy();
  expect(Object.keys(archive).filter((name) => name.endsWith('.pdf'))).toEqual([]);
  for (const actionUrl of [
    'pdfjs/open-action',
    'pdfjs/link-followed',
    'pdfjs/form-action',
    'pdfjs/form-focus',
  ]) {
    expect(indexHtml).not.toContain(actionUrl);
  }
  expect(actionRequests).toEqual([]);
  expect(dialogs).toEqual([]);
  expect(pageErrors).toEqual([]);
});
