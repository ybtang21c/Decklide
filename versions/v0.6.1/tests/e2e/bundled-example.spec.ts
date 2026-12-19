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
  await expect(page.locator('.dp-grid-card')).toHaveCount(36);

  await page.getByRole('button', { name: '文档菜单', exact: true }).click();
  await page
    .getByRole('menuitem', { name: '01-快速开始.md', exact: true })
    .click();
  await expect(page).toHaveTitle('Decklide 快速开始 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  expect(pageErrors).toEqual([]);
});
