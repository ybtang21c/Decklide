import path from 'node:path';
import { expect, test } from 'playwright/test';

test('media groups render as a grid and columns scale independently', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(path.resolve(process.cwd(), 'tests/fixtures/semantics'));
  await expect(page).toHaveTitle('P0 语义验证 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);

  const mediaCard = page.locator('.dp-grid-card').nth(0);
  await expect(mediaCard.locator('.ds-media-group--inline')).toHaveCount(1);
  await expect(mediaCard.locator('.ds-media-group--inline img')).toHaveCount(2);
  await expect(mediaCard.locator('.ds-slide')).toHaveAttribute('data-overflow', 'false');
  await expect
    .poll(async () =>
      mediaCard.locator('.ds-media-group--inline img').evaluateAll((images) =>
        images.every((image) => {
          const img = image as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ),
    )
    .toBe(true);

  await page.locator('.dp-grid-card').nth(1).dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expect
    .poll(async () => {
      const fits = await page
        .locator('.dp-single-viewport .ds-column-inner')
        .evaluateAll((columns) =>
          columns.map((column) =>
            Number(
              (column as HTMLElement).style.getPropertyValue('--ds-column-fit') || '1',
            ),
          ),
        );
      return fits.length === 2 && fits[0] < 1 && fits[1] === 1;
    })
    .toBe(true);
  await expect(
    page
      .locator('.dp-single-viewport .ds-content-inner')
      .evaluate((element) => (element as HTMLElement).style.getPropertyValue('--ds-fit')),
  ).resolves.toBe('1');
  await expect(page.locator('.dp-single-viewport .ds-slide')).toHaveAttribute(
    'data-overflow',
    'false',
  );
});
