import { expect, test } from 'playwright/test';

test('built-in example opens the bundled two-document workspace with local media', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByRole('button', { name: '内置示例', exact: true }).click();
  await expect(page).toHaveTitle('Decklide 快速开始 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  await expect
    .poll(() =>
      page
        .locator('.dp-grid-card img')
        .evaluateAll((images) =>
          images.filter(
            (image) =>
              image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
          ).length,
        ),
    )
    .toBeGreaterThan(0);

  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await expect(page.locator('.dp-settings-panel')).toContainText(
    '内置示例（不写入，也不随磁盘更新）',
  );
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '文档菜单', exact: true }).click();
  await expect(
    page.getByRole('menuitem', { name: '01-快速开始.md', exact: true }),
  ).toBeVisible();
  const commandMap = page.getByRole('menuitem', {
    name: '02-命令与版式地图.md',
    exact: true,
  });
  await expect(commandMap).toBeVisible();
  await commandMap.click();
  await expect(page).toHaveTitle('Decklide 命令与版式地图 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(37);

  // The command map includes a project-owned 2-page PDF sample; only page 1 is rendered.
  const pdfCard = page.locator('.dp-grid-card').nth(32);
  await pdfCard.focus();
  await page.keyboard.press('Enter');
  const pdfImage = page.locator('.dp-single-viewport .ds-media--pdf img');
  await expect(pdfImage).toHaveCount(1);
  await expect
    .poll(() => pdfImage.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator('.dp-single-viewport .ds-media-placeholder')).toHaveCount(0);
  // The example page's shortened copy leaves the full first-page image visible;
  // the inline percentage image must fit inside its media group, not be clipped.
  const pdfImageFits = await pdfImage.evaluate((image) => {
    const media = image.closest('.ds-media') as HTMLElement | null;
    if (!media) return false;
    const imageRect = image.getBoundingClientRect();
    const mediaRect = media.getBoundingClientRect();
    return imageRect.top >= mediaRect.top - 1 && imageRect.bottom <= mediaRect.bottom + 1;
  });
  expect(pdfImageFits).toBe(true);
  await page.getByRole('button', { name: '全片网格视图', exact: true }).click();

  await page.getByRole('button', { name: '文档菜单', exact: true }).click();
  await page
    .getByRole('menuitem', { name: '01-快速开始.md', exact: true })
    .click();
  await expect(page).toHaveTitle('Decklide 快速开始 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  expect(pageErrors).toEqual([]);
});
