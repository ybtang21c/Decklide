import { expect, test } from 'playwright/test';
import { openSample } from './helpers';

test('read-only viewer shell: default grid, double-click, Space, theme preview and settings', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page.getByRole('button', { name: '打开文件', exact: true })).toBeVisible();
  await expect(page.locator('.dp-empty-state')).toBeVisible();
  await expect(page.locator('textarea, [contenteditable="true"]')).toHaveCount(0);

  await page.getByRole('button', { name: '内置示例', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  expect(
    await page.locator('.dp-grid').evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length,
    ),
  ).toBe(4);
  await expect(page.locator('.rail-item')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '全片网格视图' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.dp-grid-card.is-selected')).toHaveCount(1);

  // Double-click a card to enter single mode, then double-click outer canvas to return.
  await page.locator('.dp-grid-card').nth(3).dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('Decklide 在你的工作流里');
  await expect(page.locator('.dp-grid-card')).toHaveCount(0);
  await page.locator('.dp-single-stage').dblclick({ position: { x: 6, y: 6 } });
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  await expect(page.locator('.dp-grid-card.is-selected .ds-slide')).toHaveAttribute(
    'data-slide-index',
    '3',
  );

  // Space toggles the reading mode.
  await page.keyboard.press('Space');
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  await expect(page.locator('.dp-grid-card.is-selected .ds-slide')).toHaveAttribute(
    'data-slide-index',
    '3',
  );

  // Theme tray: six families, three swatches each, preview and restore.
  await page.getByRole('button', { name: '主题', exact: true }).click();
  await expect(page.locator('.dp-theme-tray')).toBeVisible();
  await expect(page.locator('.dp-theme-family')).toHaveCount(6);
  await expect(page.locator('.dp-theme-swatch')).toHaveCount(18);
  await expect(page.locator('.dp-theme-swatch').first()).toBeFocused();
  await expect(page.locator('.dp-theme-status')).toContainText('源主题：Quarto — Ivory');

  const slideBackground = page.locator('.dp-grid-card.is-selected .ds-slide');
  const beforeBackground = await slideBackground.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await page.getByRole('button', { name: '预览主题 Monolith Obsidian' }).click();
  await expect(page.locator('.dp-theme-preview-label')).toContainText(
    '正在预览：Monolith — Obsidian',
  );
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('源：Quarto — Ivory');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：Monolith — Obsidian');
  await expect(page.locator('.dp-theme-preview-chip')).toBeVisible();
  const afterBackground = await slideBackground.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  expect(afterBackground).not.toBe(beforeBackground);

  await page.getByRole('button', { name: '恢复源主题', exact: true }).click();
  await expect(page.locator('.dp-theme-preview-label')).toHaveCount(0);
  await expect(page.locator('.dp-theme-preview-chip')).toHaveCount(0);
  await expect(page.locator('.dp-theme-status')).toContainText('源主题：Quarto — Ivory');

  // Escape closes the tray even when one of its buttons holds focus.
  await page.locator('.dp-theme-swatch').first().focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-theme-tray')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '主题', exact: true })).toBeFocused();

  // Settings drawer has only Theme/Settings tabs and no Presentation tab.
  const settingsButton = page.getByRole('button', { name: '设置与主题编辑' });
  await settingsButton.click();
  await expect(page.locator('.dp-drawer')).toBeVisible();
  await expect(page.locator('.dp-drawer-tab')).toHaveText(['主题', '设置']);
  await expect(page.locator('.dp-settings-panel')).toBeVisible();
  await expect(page.locator('#dp-tab-settings')).toBeFocused();
  await expect(page.locator('.dp-drawer')).not.toContainText('Presentation');
  await expect(page.locator('.dp-drawer textarea')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-drawer')).toHaveCount(0);
  await expect(settingsButton).toBeFocused();

  expect(pageErrors).toEqual([]);
});
