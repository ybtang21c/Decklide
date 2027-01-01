import path from 'node:path';
import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';

async function openPercentFixture(page: Page): Promise<void> {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(path.resolve(process.cwd(), 'tests/fixtures/media-percent'));
  await expect(page).toHaveTitle('百分比回归验证 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(4);
}

test('Deckset percentages use intrinsic size and keep fixed placement slots', async ({
  page,
}) => {
  await openPercentFixture(page);
  const cards = page.locator('.dp-grid-card');

  await expect
    .poll(async () =>
      page.locator('.dp-grid-card .ds-media img').evaluateAll((images) =>
        images.every((image) => {
          const img = image as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ),
    )
    .toBe(true);

  const first = cards.nth(0);
  await expect(first.locator('.ds-slide')).toHaveAttribute('data-overflow', 'false');
  const firstMetrics = await first.evaluate((card) => {
    const slide = card.querySelector('.ds-slide') as HTMLElement;
    const slot = card.querySelector('.ds-media--right') as HTMLElement;
    const img = slot.querySelector('img') as HTMLElement;
    const content = card.querySelector('.ds-content') as HTMLElement;
    const slideRect = slide.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    const imgRect = img.getBoundingClientRect();
    const contentStyle = getComputedStyle(content);
    const imgStyle = getComputedStyle(img);
    const slotStyle = getComputedStyle(slot);
    return {
      slotToSlide: slotRect.width / slideRect.width,
      imgCssWidth: Number.parseFloat(imgStyle.width),
      imgCssHeight: Number.parseFloat(imgStyle.height),
      imgCenterOffset:
        imgRect.left + imgRect.width / 2 - (slotRect.left + slotRect.width / 2),
      imgVerticalCenterOffset:
        imgRect.top + imgRect.height / 2 - (slotRect.top + slotRect.height / 2),
      paddingRight: Number.parseFloat(contentStyle.paddingRight),
      slotOverflow: slotStyle.overflow,
    };
  });
  expect(firstMetrics.slotToSlide).toBeCloseTo(0.5, 3);
  // The PNG pHYs metadata stores integer pixels-per-metre; the resulting
  // logical size is within a fraction of a pixel of 508×845 at exactly 150 DPI.
  expect(firstMetrics.imgCssWidth).toBeCloseTo(390.144, 0);
  expect(firstMetrics.imgCssHeight).toBeCloseTo(648.96, 0);
  expect(firstMetrics.imgCenterOffset).toBeCloseTo(0, 1);
  expect(firstMetrics.imgVerticalCenterOffset).toBeCloseTo(0, 1);
  expect(firstMetrics.paddingRight).toBeCloseTo(668, 1);
  expect(firstMetrics.slotOverflow).toBe('hidden');
  await expect(first.locator('.ds-media--right')).toHaveClass(/ds-media--percent-sized/);

  const second = cards.nth(1);
  await expect(second.locator('.ds-slide')).toHaveAttribute('data-overflow', 'false');
  const inlineImage = second.locator('.ds-media--inline img');
  await expect(inlineImage).toHaveCount(1);
  await expect(second.locator('.ds-media--inline')).toHaveClass(/ds-media--percent-sized/);
  const inlineMetrics = await inlineImage.evaluate((image) => {
    const img = image as HTMLElement;
    const style = getComputedStyle(img);
    return { width: Number.parseFloat(style.width), height: Number.parseFloat(style.height) };
  });
  expect(inlineMetrics.width).toBeCloseTo(200, 0);
  expect(inlineMetrics.height).toBeCloseTo(150, 0);

  const third = cards.nth(2);
  await expect(third.locator('.ds-slide')).toHaveAttribute('data-overflow', 'false');
  const backgroundImage = third.locator('.ds-media--background img');
  await expect(backgroundImage).toHaveCount(1);
  await expect(third.locator('.ds-media--background')).toHaveClass(/ds-media--percent-sized/);
  const backgroundMetrics = await backgroundImage.evaluate((image) => {
    const img = image as HTMLElement;
    const style = getComputedStyle(img);
    const slide = img.closest('.ds-slide') as HTMLElement;
    const slideRect = slide.getBoundingClientRect();
    const imgRect = img.getBoundingClientRect();
    return {
      width: Number.parseFloat(style.width),
      height: Number.parseFloat(style.height),
      centerOffset:
        imgRect.left + imgRect.width / 2 - (slideRect.left + slideRect.width / 2),
    };
  });
  expect(backgroundMetrics.width).toBeCloseTo(121.92, 0);
  expect(backgroundMetrics.height).toBeCloseTo(202.8, 0);
  expect(backgroundMetrics.centerOffset).toBeCloseTo(0, 1);
  const backgroundFrame = third.locator('.ds-media--background');
  expect(
    await backgroundFrame.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        display: style.display,
        overflow: style.overflow,
        afterWidth: Number.parseFloat(getComputedStyle(element, '::after').width),
      };
    }),
  ).toMatchObject({ display: 'flex', overflow: 'hidden' });
  expect(
    Number.parseFloat(
      await backgroundFrame.evaluate(
        (element) => getComputedStyle(element, '::after').width,
      ),
    ),
  ).toBeCloseTo(121.92, 0);

  const fourth = cards.nth(3);
  await expect(fourth.locator('.ds-slide')).toHaveAttribute('data-overflow', 'false');
  const clippedSlot = fourth.locator('.ds-media--right');
  await expect(clippedSlot).toHaveCount(1);
  const clippedMetrics = await clippedSlot.evaluate((slot) => {
    const image = slot.querySelector('img') as HTMLElement;
    const imgStyle = getComputedStyle(image);
    const slotStyle = getComputedStyle(slot);
    return {
      imageWidth: Number.parseFloat(imgStyle.width),
      imageHeight: Number.parseFloat(imgStyle.height),
      slotOverflow: slotStyle.overflow,
    };
  });
  // 508×845 at 150 DPI, scaled to 300%.
  expect(clippedMetrics.imageWidth).toBeCloseTo(731.52, 0);
  expect(clippedMetrics.imageHeight).toBeCloseTo(1216.8, 0);
  expect(clippedMetrics.slotOverflow).toBe('hidden');
});


test('percent geometry is preserved in the print/export render stage', async ({
  page,
}) => {
  await openPercentFixture(page);
  await page.getByRole('button', { name: '导出', exact: true }).click();
  await page.evaluate(() => {
    const target = window as unknown as { __printed: number };
    target.__printed = 0;
    window.print = () => {
      target.__printed += 1;
    };
  });
  await page.getByTestId('print-button').click();
  await page.waitForFunction(
    () => (window as unknown as { __printed: number }).__printed === 1,
  );
  const stage = page.locator('.export-stage[data-purpose="print"]');
  await expect(stage.locator('.ds-slide')).toHaveCount(4);
  const printImage = stage.locator('.export-slide').nth(0).locator('.ds-media--right img');
  await expect(printImage).toHaveCount(1);
  await expect
    .poll(async () =>
      printImage.evaluate((image) => {
        const img = image as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    )
    .toBe(true);
  const printMetrics = await printImage.evaluate((image) => {
    const img = image as HTMLElement;
    const content = img.closest('.ds-content') as HTMLElement;
    return {
      width: Number.parseFloat(getComputedStyle(img).width),
      height: Number.parseFloat(getComputedStyle(img).height),
      paddingRight: Number.parseFloat(getComputedStyle(content).paddingRight),
    };
  });
  expect(printMetrics.width).toBeCloseTo(390.144, 0);
  expect(printMetrics.height).toBeCloseTo(648.96, 0);
  expect(printMetrics.paddingRight).toBeCloseTo(668, 1);
});

test('percent geometry is preserved in the presenter window', async ({
  page,
  context,
}) => {
  await openPercentFixture(page);
  await page.locator('.dp-grid-card').first().dblclick();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toBeVisible();
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  const presenterImage = presenter.locator('.presenter-current .ds-media--right img');
  await expect(presenterImage).toHaveCount(1);
  await expect
    .poll(async () =>
      presenterImage.evaluate((image) => {
        const img = image as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    )
    .toBe(true);
  const presenterMetrics = await presenterImage.evaluate((image) => {
    const img = image as HTMLElement;
    const content = img.closest('.ds-content') as HTMLElement;
    return {
      width: Number.parseFloat(getComputedStyle(img).width),
      height: Number.parseFloat(getComputedStyle(img).height),
      paddingRight: Number.parseFloat(getComputedStyle(content).paddingRight),
    };
  });
  expect(presenterMetrics.width).toBeCloseTo(390.144, 0);
  expect(presenterMetrics.height).toBeCloseTo(648.96, 0);
  expect(presenterMetrics.paddingRight).toBeCloseTo(668, 1);
  await presenter.close();
});
