import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'playwright/test';
import { installPdfWorkspaceDriver, pdfFixtureRoot } from './helpers';

const layoutRoot = path.join(pdfFixtureRoot, 'layout');
const singlePageBase64 = fs
  .readFileSync(path.join(layoutRoot, 'single-page.pdf'))
  .toString('base64');
const multipageBase64 = fs
  .readFileSync(path.join(layoutRoot, 'multipage.pdf'))
  .toString('base64');

const textSlides = Array.from({ length: 8 }, (_, index) => `# Slide ${index + 1}

Text for slide ${index + 1}.`).join('\n\n---\n\n');

const markdown = `---
title: PDF 刷新驱动
theme: Kestrel, 1
---

${textSlides}

---

# Slide 9

![alt("驱动 PDF")](demo.pdf)
`;

test('a PDF modification refreshes in place; missing access is visible and selection/scroll are kept', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installPdfWorkspaceDriver(page, {
    markdown,
    pdfBase64: singlePageBase64,
    dirName: 'pdf-refresh-workspace',
  });
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).first().click();
  await expect(page).toHaveTitle('PDF 刷新驱动 — Decklide');
  await expect(page.locator('.dp-notice-chip--action')).toContainText('选择所在文件夹');
  await expect(page.locator('.dp-grid-card')).toHaveCount(9);

  await page.locator('.dp-notice-chip--action').click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(9);
  await page.locator('.dp-grid-card').nth(8).click();
  await expect(page.locator('.dp-grid-card.is-selected')).toHaveAttribute(
    'data-slide-index',
    '8',
  );
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator('.ds-media--pdf img')
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);

  const image = page.locator('.ds-media--pdf img');
  const oldSrc = await image.getAttribute('src');
  const gridScroll = page.locator('.dp-grid-scroll');
  await gridScroll.evaluate((element) => {
    element.scrollTop = 0;
  });
  const scrollBefore = await gridScroll.evaluate((element) => element.scrollTop);
  const markdownBefore = await page.evaluate(() =>
    (window as unknown as {
      __pdfDriver: { readMarkdown: () => Promise<string> };
    }).__pdfDriver.readMarkdown(),
  );

  await page.evaluate(
    (base64) =>
      (window as unknown as {
        __pdfDriver: { writePdfBase64: (value: string) => Promise<void> };
      }).__pdfDriver.writePdfBase64(base64),
    multipageBase64,
  );
  await expect
    .poll(() => image.getAttribute('src'))
    .not.toBe(oldSrc);
  await expect(page.locator('.ds-media-placeholder')).toHaveCount(0);
  await expect(page.locator('.dp-grid-card.is-selected')).toHaveAttribute(
    'data-slide-index',
    '8',
  );
  expect(await gridScroll.evaluate((element) => element.scrollTop)).toBe(scrollBefore);

  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const pdfList = page.locator('.dp-settings-panel').getByTestId('pdf-preflight-list');
  await expect(pdfList.locator('li').filter({ hasText: 'demo.pdf' })).toContainText('3 页');
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-drawer')).toHaveCount(0);
  expect(await gridScroll.evaluate((element) => element.scrollTop)).toBe(scrollBefore);

  await page.evaluate(() =>
    (window as unknown as {
      __pdfDriver: { removePdf: () => Promise<void> };
    }).__pdfDriver.removePdf(),
  );
  await expect(page.locator('.ds-media-placeholder')).toContainText(
    '无法读取 PDF 文件',
    { timeout: 30_000 },
  );
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(0);
  await expect(page.locator('.dp-grid-card.is-selected')).toHaveAttribute(
    'data-slide-index',
    '8',
  );
  expect(await gridScroll.evaluate((element) => element.scrollTop)).toBe(scrollBefore);
  expect(
    await page.evaluate(() =>
      (window as unknown as {
        __pdfDriver: { readMarkdown: () => Promise<string> };
      }).__pdfDriver.readMarkdown(),
    ),
  ).toBe(markdownBefore);
  expect(pageErrors).toEqual([]);
});
