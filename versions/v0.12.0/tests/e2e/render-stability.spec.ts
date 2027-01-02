import { expect, test } from 'playwright/test';
import {
  installFileDriver,
  openFixtureDirectory,
  renderStabilityFixtureRoot,
  renderStabilitySingleFixtureRoot,
} from './helpers';

test.use({ serviceWorkers: 'block' });

interface FitFrame {
  index: string | null;
  ready: string | null;
  cache: string | null;
  fit: string;
}

interface StabilityWindow extends Window {
  MathJax?: {
    typesetPromise?: (elements?: Element[]) => Promise<unknown>;
  };
  __typesetCalls?: number;
  __fitFrames?: FitFrame[];
  __stopFitSampling?: boolean;
}

test('pending MathJax never exposes raw TeX in the visible layer', async ({ page }) => {
  let releaseMathJax: () => void = () => undefined;
  let markMathJaxRequested: () => void = () => undefined;
  const mathJaxGate = new Promise<void>((resolve) => {
    releaseMathJax = resolve;
  });
  const mathJaxRequested = new Promise<void>((resolve) => {
    markMathJaxRequested = resolve;
  });
  await page.route('**/mathjax/tex-chtml.js', async (route) => {
    markMathJaxRequested();
    await mathJaxGate;
    await route.continue();
  });

  await openFixtureDirectory(page, renderStabilityFixtureRoot, 3);
  await Promise.race([
    mathJaxRequested,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('MathJax request was not held')), 8000);
    }),
  ]);
  await expect(
    page.locator('.dp-grid-card .ds-markdown [data-ds-math]').first(),
  ).toBeAttached();

  const pending = await page.evaluate(() => {
    const unprocessed = Array.from(
      document.querySelectorAll<HTMLElement>('[data-ds-math]'),
    ).filter((element) => !element.querySelector('mjx-container'));
    return {
      unprocessed: unprocessed.length,
      visibleUnprocessed: unprocessed.filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden';
      }).length,
      rawFraction: unprocessed.some((element) =>
        (element.textContent ?? '').includes('\\frac'),
      ),
      notReady: Array.from(
        document.querySelectorAll<HTMLElement>('.dp-grid-card .ds-slide'),
      ).filter((slide) => slide.getAttribute('data-slide-ready') !== 'true')
        .length,
    };
  });
  expect(pending.unprocessed).toBeGreaterThan(0);
  expect(pending.visibleUnprocessed).toBe(0);
  expect(pending.rawFraction).toBe(true);
  expect(pending.notReady).toBeGreaterThan(0);

  releaseMathJax();
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]').first(),
  ).toBeVisible();
  await expect(
    page.locator('.dp-grid-card .ds-markdown [data-ds-math] mjx-container').first(),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('[data-ds-math]')).some(
        (element) => {
          const style = getComputedStyle(element);
          return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            !element.querySelector('mjx-container')
          );
        },
      ),
    ),
  ).toBe(false);
});

test('a failed MathJax load never falls back to visible raw TeX', async ({ page }) => {
  await page.route('**/mathjax/tex-chtml.js', (route) => route.abort());
  await openFixtureDirectory(page, renderStabilityFixtureRoot, 3);
  await expect(
    page.locator('.dp-grid-card .ds-slide[data-slide-ready="true"]').first(),
  ).toBeVisible();
  const leak = await page.evaluate(() => {
    const unprocessed = Array.from(
      document.querySelectorAll<HTMLElement>('[data-ds-math]'),
    ).filter((element) => !element.querySelector('mjx-container'));
    return unprocessed.filter((element) => {
      const style = getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden';
    }).length;
  });
  expect(leak).toBe(0);
});

test('grid-to-single-to-grid reuses the prepared scene without re-typesetting', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openFixtureDirectory(page, renderStabilitySingleFixtureRoot, 1);
  const gridSlide = page.locator('.dp-grid-card .ds-slide').first();
  await expect(gridSlide).toHaveAttribute('data-slide-ready', 'true');
  const fitBefore = await gridSlide
    .locator('.ds-content-inner')
    .evaluate((element) => getComputedStyle(element).getPropertyValue('--ds-fit').trim());

  const installed = await page.evaluate(() => {
    const target = window as unknown as StabilityWindow;
    const api = target.MathJax;
    if (!api?.typesetPromise) return false;
    const original = api.typesetPromise.bind(api);
    target.__typesetCalls = 0;
    api.typesetPromise = (elements?: Element[]) => {
      target.__typesetCalls = (target.__typesetCalls ?? 0) + 1;
      return original(elements);
    };
    return true;
  });
  expect(installed).toBe(true);

  await page.locator('.dp-grid-card').first().dblclick();
  const singleSlide = page.locator('.dp-single-viewport .ds-slide').first();
  await expect(singleSlide).toHaveAttribute('data-slide-ready', 'true');
  await expect(singleSlide).toHaveAttribute('data-scene-cache', 'hit');
  await expect(singleSlide.locator('mjx-container').first()).toBeVisible();
  const fitAfter = await singleSlide
    .locator('.ds-content-inner')
    .evaluate((element) => getComputedStyle(element).getPropertyValue('--ds-fit').trim());
  expect(fitAfter).toBe(fitBefore);
  expect(await page.evaluate(() => (window as unknown as StabilityWindow).__typesetCalls)).toBe(0);

  await page.locator('.dp-single-stage').dblclick({ position: { x: 6, y: 6 } });
  await expect(page.locator('.dp-grid-card')).toHaveCount(1);
  const restoredSlide = page.locator('.dp-grid-card .ds-slide').first();
  await expect(restoredSlide).toHaveAttribute('data-slide-ready', 'true');
  await expect(restoredSlide).toHaveAttribute('data-scene-cache', 'hit');
  expect(await page.evaluate(() => (window as unknown as StabilityWindow).__typesetCalls)).toBe(0);
  expect(pageErrors).toEqual([]);
});

test('the next presentation page is prepared off-screen before it becomes current', async ({
  page,
}) => {
  const source = [
    ...Array.from({ length: 79 }, () => '<!-- hidden -->'),
    '# First visible\n\nFirst visible body.',
    '# Second visible\n\nSecond visible body.',
  ].join('\n\n---\n\n');
  await installFileDriver(page, source, 'prefetch.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(81, { timeout: 30_000 });
  // The selected hidden page resolves to visible slide 79; the next visible
  // page is far outside the grid's lazy-render window and has no card canvas.
  await expect(
    page.locator('.dp-grid-card[data-slide-index="80"] .ds-slide'),
  ).toHaveCount(0);
  await page.locator('.dp-play-button').click();
  await expect(
    page.locator('.present-overlay .ds-slide[data-slide-index="79"]'),
  ).toHaveAttribute('data-slide-ready', 'true');
  await expect(
    page.locator('.dp-scene-prefetch .ds-slide[data-slide-index="80"]'),
  ).toHaveAttribute('data-slide-ready', 'true');
  await page.keyboard.press('ArrowRight');
  const target = page.locator(
    '.present-overlay .ds-slide[data-slide-index="80"]',
  );
  await expect(target).toHaveAttribute('data-slide-ready', 'true');
  await expect(target).toHaveAttribute('data-scene-cache', 'hit');
});

test('presentation reveals a freshly prepared page only after its final fit', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const paragraphs = Array.from(
    { length: 10 },
    () =>
      '这一段与下一段共同占据较多纵向空间，用来触发自动缩放。公式 $\\int_0^1 x^2\\,dx=\\frac{1}{3}$ 必须与其他内容一起缩放。',
  ).join('\n\n');
  const source = [
    ...Array.from(
      { length: 99 },
      (_, index) => `# Slide ${index + 1}\n\nBody for slide ${index + 1}.`,
    ),
    `# 密集内容需要缩放\n\n${paragraphs}\n\n$$\na^2+b^2=c^2\n$$`,
  ].join('\n\n---\n\n');
  await installFileDriver(page, source, 'render-stability-many.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(100, { timeout: 30_000 });
  await page.locator('.dp-grid-card').first().dblclick();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toHaveAttribute(
    'data-slide-ready',
    'true',
  );
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay .ds-slide')).toBeVisible();

  await page.evaluate(() => {
    const target = window as unknown as StabilityWindow;
    target.__fitFrames = [];
    target.__stopFitSampling = false;
    let remaining = 360;
    const capture = (): void => {
      const slide = document.querySelector<HTMLElement>(
        '.present-overlay .ds-slide',
      );
      const inner = slide?.querySelector<HTMLElement>('.ds-content-inner');
      target.__fitFrames?.push({
        index: slide?.getAttribute('data-slide-index') ?? null,
        ready: slide?.getAttribute('data-slide-ready') ?? null,
        cache: slide?.getAttribute('data-scene-cache') ?? null,
        fit: inner
          ? getComputedStyle(inner).getPropertyValue('--ds-fit').trim()
          : '',
      });
      remaining -= 1;
      if (remaining > 0 && !target.__stopFitSampling) requestAnimationFrame(capture);
    };
    requestAnimationFrame(capture);
  });

  await page.keyboard.press('End');
  const targetSlide = page
    .locator('.present-overlay .ds-slide[data-slide-index="99"]')
    .first();
  await expect(targetSlide).toHaveAttribute('data-slide-ready', 'true');
  // The jump skips the prefetched neighbour, so this page must go through the
  // hidden first-preparation path rather than a cache hit.
  await expect(targetSlide).toHaveAttribute('data-scene-cache', 'miss');
  await expect(targetSlide.locator('.ds-content')).toHaveCSS('visibility', 'visible');

  const result = await page.evaluate(() => {
    const target = window as unknown as StabilityWindow;
    const slide = document.querySelector<HTMLElement>(
      '.present-overlay .ds-slide[data-slide-index="99"]',
    );
    const inner = slide?.querySelector<HTMLElement>('.ds-content-inner');
    const finalFit = inner
      ? getComputedStyle(inner).getPropertyValue('--ds-fit').trim()
      : '';
    const frames = (target.__fitFrames ?? []).filter(
      (frame) => frame.index === '99',
    );
    target.__stopFitSampling = true;
    return { finalFit, frames };
  });
  expect(Number(result.finalFit)).toBeLessThan(1);
  expect(Number.isFinite(Number(result.finalFit))).toBe(true);
  const readyFrames = result.frames.filter((frame) => frame.ready === 'true');
  expect(readyFrames.length).toBeGreaterThan(0);
  expect(new Set(readyFrames.map((frame) => frame.fit)).size).toBe(1);
  expect(readyFrames.every((frame) => frame.fit === result.finalFit)).toBe(true);
  expect(pageErrors).toEqual([]);
});
