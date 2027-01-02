import path from 'node:path';
import { expect, test } from 'playwright/test';

test('Deckset image compatibility: global background, inline rows, filters and split pairing', async ({
  page,
}) => {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(path.resolve(process.cwd(), 'tests/fixtures/media-compat'));
  await expect(page).toHaveTitle('图片兼容验证 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(4);

  const cards = page.locator('.dp-grid-card');

  await expect(
    cards.nth(0).locator('.ds-media--global-background'),
  ).toHaveCount(1);
  await expect(page.locator('.dp-grid-card .ds-media--global-background')).toHaveCount(4);
  await expect(cards.nth(0).locator('.ds-media--theme-filter')).toHaveCount(1);
  await expect
    .poll(async () =>
      cards.nth(0).locator('.ds-media-row img, .ds-media img').evaluateAll((images) =>
        images.every((image) => {
          const img = image as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ),
    )
    .toBe(true);
  expect(
    await cards
      .nth(0)
      .locator('.ds-media--global-background')
      .evaluate((element) => getComputedStyle(element).borderRadius),
  ).toBe('12px');
  expect(
    await cards.nth(0).locator('.ds-media--theme-filter > img').evaluate((element) =>
      getComputedStyle(element).filter,
    ),
  ).toContain('brightness(');

  await expect(cards.nth(1).locator('.ds-media-group--inline')).toHaveCount(1);
  await expect(cards.nth(1).locator('.ds-media-row')).toHaveCount(2);
  await expect(cards.nth(1).locator('.ds-media-row img')).toHaveCount(3);
  expect(
    await cards.nth(1).locator('.ds-media-row').evaluateAll((rows) =>
      rows.map((row) => (row as HTMLElement).style.getPropertyValue('--ds-media-row-cols')),
    ),
  ).toEqual(['2', '1']);
  await expect(cards.nth(1).locator('.ds-slide')).toHaveAttribute('data-overflow', 'false');

  const filterSpan = cards.nth(2).locator('.ds-media--inline.ds-media--image').first();
  await expect(filterSpan).toHaveCount(1);
  expect(
    await filterSpan.evaluate((element) => ({
      opacity: getComputedStyle(element).opacity,
      borderRadius: getComputedStyle(element).borderRadius,
      filter: getComputedStyle(element.querySelector('img') as HTMLElement).filter,
    })),
  ).toEqual({
    opacity: '0.6',
    borderRadius: '20px',
    filter: 'saturate(0.6)',
  });

  await expect(cards.nth(3).locator('.ds-media-group--split')).toHaveCount(1);
  await expect(cards.nth(3).locator('.ds-media--left')).toHaveCount(1);
  await expect(cards.nth(3).locator('.ds-media--right')).toHaveCount(1);
  await expect(cards.nth(3).locator('.ds-media--theme-filter')).toHaveCount(0);
});
