import path from 'node:path';
import { expect, test, type Locator } from 'playwright/test';

type FitMetrics = {
  dataOverflow: string | null;
  fit: number;
  innerClientHeight: number;
  innerScrollHeight: number;
  mathClientWidth: number;
  mathScrollWidth: number;
};

async function readSlideFit(card: Locator): Promise<FitMetrics> {
  return card.locator('.ds-slide').evaluate((slide) => {
    const inner = slide.querySelector<HTMLElement>('.ds-content-inner');
    const math = slide.querySelector<HTMLElement>('.ds-math-block mjx-container');
    if (!inner || !math) throw new Error('missing fitted slide elements');
    return {
      dataOverflow: slide.getAttribute('data-overflow'),
      fit: Number(inner.style.getPropertyValue('--ds-fit') || '1'),
      innerClientHeight: inner.clientHeight,
      innerScrollHeight: inner.scrollHeight,
      mathClientWidth: math.clientWidth,
      mathScrollWidth: math.scrollWidth,
    };
  });
}

test('wide display math participates in autoscale and warns at the minimum', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await input.setInputFiles(path.resolve(process.cwd(), 'tests/fixtures/autoscale-overflow'));
  const cards = page.locator('.dp-grid-card');
  await expect(cards).toHaveCount(2);
  await expect(page.locator('.ds-math-block mjx-container')).toHaveCount(2);

  await expect
    .poll(async () =>
      cards
        .locator('.ds-slide')
        .evaluateAll((slides) => slides.map((slide) => slide.getAttribute('data-overflow'))),
    )
    .toEqual(['false', 'true']);

  const wide = await readSlideFit(cards.nth(0));
  const tooWide = await readSlideFit(cards.nth(1));

  // The first formula is wide but can fit: width must now participate in the
  // fit loop, leaving no internal MathJax horizontal overflow.
  expect(wide.fit).toBeLessThan(1);
  expect(wide.fit).toBeGreaterThanOrEqual(0.55);
  expect(wide.dataOverflow).toBe('false');
  expect(wide.innerScrollHeight).toBeLessThanOrEqual(wide.innerClientHeight + 1);
  expect(wide.mathScrollWidth - wide.mathClientWidth).toBeLessThanOrEqual(1);

  // The second formula is intentionally wider than the 55% readability
  // floor, but short enough to fit vertically. It must still be reported as
  // overflowing rather than silently hiding the extra width in MathJax.
  expect(tooWide.fit).toBe(0.55);
  expect(tooWide.dataOverflow).toBe('true');
  expect(tooWide.innerScrollHeight).toBeLessThanOrEqual(tooWide.innerClientHeight + 1);
  expect(tooWide.mathScrollWidth).toBeGreaterThan(tooWide.mathClientWidth + 1);
});
