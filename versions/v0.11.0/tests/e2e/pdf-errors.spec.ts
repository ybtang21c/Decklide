import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import { openPdfFixtureFolder, pdfFixtureRoot } from './helpers';

function hashErrorsFolder(): Record<string, string> {
  const folder = path.join(pdfFixtureRoot, 'errors');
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

test('PDF failure states stay visible offline, never fetch remote PDFs and keep presenter/export honest', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  const dialogs: string[] = [];
  const remoteRequests: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (request.url().includes('example.invalid')) remoteRequests.push(request.url());
  });
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });
  const before = hashErrorsFolder();

  await openPdfFixtureFolder(page, 'errors');
  await expect(page).toHaveTitle('PDF 错误路径 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(7);
  await expect(page.locator('.ds-media-placeholder')).toHaveCount(7);
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(0);

  await expect(page.locator('[data-ds-pdf-error="PDF_PASSWORD"]')).toContainText(
    'PDF 已加密或需要密码',
  );
  await expect(page.locator('[data-ds-pdf-error="PDF_INVALID"]')).toContainText(
    'PDF 已损坏或格式不受支持',
  );
  await expect(page.locator('[data-ds-pdf-error="PDF_NO_PAGES"]')).toContainText(
    'PDF 中没有可显示的页面',
  );
  await expect(page.locator('[data-ds-pdf-error="PDF_PAGE_TOO_LARGE"]')).toContainText(
    'PDF 第一页尺寸超出可渲染上限',
  );
  await expect(page.locator('[data-ds-pdf-error="PDF_TOO_MANY_PAGES"]')).toContainText(
    'PDF 页数为 2001',
  );
  await expect(page.locator('.ds-media-placeholder', { hasText: '找不到本地 PDF 文件' })).toHaveCount(1);
  await expect(page.locator('.ds-media-placeholder', { hasText: 'PDF 仅支持本地文件' })).toHaveCount(1);
  expect(remoteRequests).toEqual([]);

  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const settings = page.locator('.dp-settings-panel');
  const pdfList = settings.getByTestId('pdf-preflight-list');
  await expect(pdfList.locator('li')).toHaveCount(6);
  await expect(pdfList.locator('li').filter({ hasText: 'encrypted.pdf' })).toContainText(
    '失败：PDF 已加密或需要密码',
  );
  await expect(pdfList.locator('li').filter({ hasText: 'no-pages.pdf' })).toContainText('0 页');
  await expect(pdfList.locator('li').filter({ hasText: 'oversized-page.pdf' })).toContainText('1 页');
  await expect(pdfList.locator('li').filter({ hasText: 'too-many-pages.pdf' })).toContainText(
    '2001 页',
  );
  await expect(pdfList.locator('li').filter({ hasText: 'missing.pdf' })).toContainText(
    '缺失：找不到本地 PDF 文件',
  );
  await expect(pdfList.locator('li').filter({ hasText: 'encrypted.pdf' })).toContainText(
    '页数未知',
  );

  const offlineSection = settings
    .locator('.dp-drawer-section')
    .filter({ hasText: '不联网的依赖预检' });
  await expect(offlineSection.locator('.dp-status-pill')).toHaveText('有错误');

  const remotePanel = settings.getByTestId('remote-resources-panel');
  const allowSwitch = remotePanel.getByRole('switch', {
    name: '允许在线加载远程图片',
  });
  await expect(allowSwitch).toHaveAttribute('aria-checked', 'false');
  await allowSwitch.click();
  await expect(allowSwitch).toHaveAttribute('aria-checked', 'true');
  await page.waitForTimeout(500);
  expect(remoteRequests).toEqual([]);
  await expect(page.locator('.ds-media-placeholder', { hasText: 'PDF 仅支持本地文件' })).toHaveCount(1);

  await settings.locator('.dp-section-toggle').filter({ hasText: '兼容性与渲染提示' }).click();
  const reportCodes = await settings
    .getByTestId('compatibility-report')
    .locator('code')
    .allInnerTexts();
  expect(reportCodes).toContain('MEDIA_PDF_ERROR');
  expect(reportCodes).toContain('MEDIA_PDF_MISSING');
  expect(reportCodes).toContain('MEDIA_PDF_REMOTE_UNSUPPORTED');
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-drawer')).toHaveCount(0);

  // Failure placeholders survive in the audience and presenter views.
  await page.locator('.dp-grid-card').first().dblclick();
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(page.locator('.present-overlay .ds-media-placeholder')).toContainText(
    'PDF 已加密或需要密码',
  );
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  const presenterErrors: string[] = [];
  presenter.on('pageerror', (error) => presenterErrors.push(error.message));
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  await expect(presenter.locator('.presenter-current .ds-media-placeholder')).toContainText(
    'PDF 已加密或需要密码',
  );
  await presenter.close();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);

  // Export warning names PDF failures and keeps the visible placeholders in
  // the generated player without trying to embed any source PDF.
  await page.getByRole('button', { name: '导出', exact: true }).click();
  const exportPanel = page.getByTestId('export-panel');
  const warning = exportPanel.locator('.dp-export-warning');
  await expect(warning).toContainText('本地资源缺失');
  await expect(warning).toContainText('本地 PDF 无法渲染');
  await expect(warning).toContainText('渲染/兼容性错误');
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('pdf-errors.zip');
  await download.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const indexHtml = strFromU8(archive['index.html']);
  expect(indexHtml).toContain('PDF 已加密或需要密码');
  expect(indexHtml).toContain('PDF 仅支持本地文件');
  expect(indexHtml).toContain('找不到本地 PDF 文件');
  expect(Object.keys(archive).filter((name) => name.endsWith('.pdf'))).toEqual([]);

  expect(dialogs).toHaveLength(1);
  expect(dialogs[0]).toContain('离线检查');
  expect(dialogs[0]).toContain('PDF');
  expect(pageErrors).toEqual([]);
  expect(presenterErrors).toEqual([]);
  expect(hashErrorsFolder()).toEqual(before);
});
