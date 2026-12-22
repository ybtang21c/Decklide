import { expect, test } from 'playwright/test';
import { installFileDriver } from './helpers';

test('100-slide deck keeps the grid lazy, scrollable and usable', async ({ page }) => {
  const source = Array.from(
    { length: 100 },
    (_, index) => `# Slide ${index + 1}\n\nBody for slide ${index + 1}.`,
  ).join('\n\n---\n\n');
  await installFileDriver(page, source, 'hundred.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(100);
  await expect(page.locator('.dp-grid')).toHaveAttribute(
    'aria-label',
    '幻灯片全片视图，共 100 页',
  );

  const last = page.locator('.dp-grid-card').last();
  await expect(last).toHaveAttribute('aria-label', /第 100 页，Slide 100/);
  await last.scrollIntoViewIfNeeded();
  await expect(last.locator('.ds-slide')).toHaveCount(1, { timeout: 30_000 });
  await last.dblclick();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('Slide 100');
  await page.keyboard.press('Space');
  await expect(page.locator('.dp-grid-card')).toHaveCount(100);
  await expect(page.locator('.dp-grid-card.is-selected')).toHaveAttribute(
    'aria-label',
    /第 100 页/,
  );
  await expect(page.locator('.dp-grid-card.is-selected')).toBeInViewport();
});
