import path from 'node:path';
import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';

async function openColumnsFixture(page: Page): Promise<void> {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(path.resolve(process.cwd(), 'tests/fixtures/columns-media'));
  await expect(page).toHaveTitle('分栏媒体容器验证 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);
}

test('column-contained media uses the column, not the slide, as its layout container', async ({
  page,
}) => {
  await openColumnsFixture(page);

  await page.locator('.dp-grid-card').nth(0).dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expect
    .poll(async () =>
      page.locator('.dp-single-viewport .ds-slide img').evaluateAll((images) =>
        images.every((image) => {
          const img = image as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ),
    )
    .toBe(true);
  await expect(page.locator('.dp-single-viewport .ds-slide')).toHaveAttribute(
    'data-overflow',
    'false',
  );

  const first = await page.locator('.dp-single-viewport').evaluate((viewport) => {
    const slide = viewport.querySelector<HTMLElement>('.ds-slide');
    const content = viewport.querySelector<HTMLElement>('.ds-content');
    const inner = viewport.querySelector<HTMLElement>('.ds-content-inner');
    const group = viewport.querySelector<HTMLElement>('.ds-columns');
    const columns = Array.from(viewport.querySelectorAll<HTMLElement>('.ds-column'));
    const media = columns[1]?.querySelector<HTMLElement>('.ds-media--background');
    if (!slide || !content || !inner || !group || columns.length !== 2 || !media) {
      return null;
    }
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      return {
        left: box.left,
        top: box.top,
        right: box.right,
        bottom: box.bottom,
        width: box.width,
        height: box.height,
      };
    };
    return {
      openAtSlideEnd: group.dataset.dsColumnsOpen,
      groupHeight: rect(group).height,
      innerHeight: rect(inner).height,
      slideWidth: rect(slide).width,
      columns: columns.map(rect),
      media: rect(media),
      paddingLeft: getComputedStyle(content).paddingLeft,
      paddingRight: getComputedStyle(content).paddingRight,
      imageClass: media.className,
    };
  });
  expect(first).not.toBeNull();
  if (!first) return;
  expect(first.openAtSlideEnd).toBe('true');
  expect(first.groupHeight).toBeCloseTo(first.innerHeight, 0);
  expect(first.columns[0].width / first.columns[1].width).toBeCloseTo(1.5, 1);
  expect(first.media.left).toBeCloseTo(first.columns[1].left, 0);
  expect(first.media.right).toBeCloseTo(first.columns[1].right, 0);
  expect(first.media.top).toBeCloseTo(first.columns[1].top, 0);
  expect(first.media.bottom).toBeCloseTo(first.columns[1].bottom, 0);
  expect(first.media.width).toBeLessThan(first.slideWidth * 0.5);
  expect(first.imageClass).toContain('ds-media--background');
  expect(first.imageClass).not.toContain('ds-media--theme-filter');
  expect(first.paddingLeft).toBe('84px');
  expect(first.paddingRight).toBe('84px');

  await page.locator('.dp-single-stage').dblclick({ position: { x: 6, y: 6 } });
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);

  await page.locator('.dp-grid-card').nth(1).dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expect
    .poll(async () =>
      page.locator('.dp-single-viewport .ds-slide img').evaluateAll((images) =>
        images.every((image) => {
          const img = image as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        }),
      ),
    )
    .toBe(true);
  await expect(page.locator('.dp-single-viewport .ds-slide')).toHaveAttribute(
    'data-overflow',
    'false',
  );

  const second = await page.locator('.dp-single-viewport').evaluate((viewport) => {
    const content = viewport.querySelector<HTMLElement>('.ds-content');
    const inner = viewport.querySelector<HTMLElement>('.ds-content-inner');
    const group = viewport.querySelector<HTMLElement>('.ds-columns');
    const columns = Array.from(viewport.querySelectorAll<HTMLElement>('.ds-column'));
    const media = columns[1]?.querySelector<HTMLElement>('.ds-media--right');
    if (!content || !inner || !group || columns.length !== 2 || !media) {
      return null;
    }
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      return {
        left: box.left,
        top: box.top,
        right: box.right,
        bottom: box.bottom,
        width: box.width,
        height: box.height,
      };
    };
    return {
      openAtSlideEnd: group.dataset.dsColumnsOpen,
      groupHeight: rect(group).height,
      innerHeight: rect(inner).height,
      columns: columns.map(rect),
      media: rect(media),
      paddingLeft: getComputedStyle(content).paddingLeft,
      paddingRight: getComputedStyle(content).paddingRight,
    };
  });
  expect(second).not.toBeNull();
  if (!second) return;
  expect(second.openAtSlideEnd).toBe('true');
  expect(second.groupHeight).toBeCloseTo(second.innerHeight, 0);
  expect(second.paddingLeft).toBe('84px');
  expect(second.paddingRight).toBe('84px');
  expect(second.media.left).toBeGreaterThanOrEqual(second.columns[1].left - 1);
  expect(second.media.right).toBeCloseTo(second.columns[1].right, 0);
  expect(second.media.width).toBeCloseTo(second.columns[1].width * 0.5, 0);
  expect(second.media.top).toBeCloseTo(second.columns[1].top, 0);
  expect(second.media.bottom).toBeCloseTo(second.columns[1].bottom, 0);
});


async function columnSlideMetrics(scope: ReturnType<Page['locator']>) {
  return scope.evaluate((root) => {
    const inner = root.querySelector<HTMLElement>('.ds-content-inner');
    const group = root.querySelector<HTMLElement>('.ds-columns');
    const columns = Array.from(root.querySelectorAll<HTMLElement>('.ds-column'));
    const media = columns[1]?.querySelector<HTMLElement>('.ds-media--background');
    const content = root.querySelector<HTMLElement>('.ds-content');
    if (!inner || !group || columns.length !== 2 || !media || !content) return null;
    const box = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      };
    };
    return {
      inner: box(inner),
      group: box(group),
      groupStyle: group.getAttribute('style'),
      columns: columns.map(box),
      media: box(media),
      paddingLeft: getComputedStyle(content).paddingLeft,
      paddingRight: getComputedStyle(content).paddingRight,
    };
  });
}

test('column background geometry is preserved in the print render stage', async ({ page }) => {
  await openColumnsFixture(page);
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
  await expect(stage.locator('.ds-slide')).toHaveCount(2);
  const first = stage.locator('.ds-slide').first();
  await expect
    .poll(async () => first.locator('.ds-columns').getAttribute('style'))
    .toContain('height:');
  await expect
    .poll(async () =>
      first.locator('.ds-columns .ds-media--background img').evaluate((image) => {
        const img = image as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    )
    .toBe(true);
  const metrics = await columnSlideMetrics(first);
  expect(metrics).not.toBeNull();
  if (!metrics) return;
  expect(metrics.group.height).toBeCloseTo(metrics.inner.height, 0);
  expect(metrics.media.left).toBeCloseTo(metrics.columns[1].left, 0);
  expect(metrics.media.right).toBeCloseTo(metrics.columns[1].right, 0);
  expect(metrics.media.height).toBeCloseTo(metrics.columns[1].height, 0);
  expect(metrics.columns[0].width / metrics.columns[1].width).toBeCloseTo(1.5, 1);
  expect(metrics.paddingLeft).toBe('84px');
  expect(metrics.paddingRight).toBe('84px');
});

test('column background geometry is preserved in the presenter window', async ({
  page,
  context,
}) => {
  await openColumnsFixture(page);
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
  const current = presenter.locator('.presenter-current .ds-slide');
  await expect(current).toHaveCount(1);
  await expect
    .poll(async () => current.locator('.ds-columns').getAttribute('style'))
    .toContain('height:');
  await expect
    .poll(async () =>
      current.locator('.ds-columns .ds-media--background img').evaluate((image) => {
        const img = image as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }),
    )
    .toBe(true);
  const metrics = await columnSlideMetrics(current);
  expect(metrics).not.toBeNull();
  if (!metrics) return;
  expect(metrics.group.height).toBeCloseTo(metrics.inner.height, 0);
  expect(metrics.media.left).toBeCloseTo(metrics.columns[1].left, 0);
  expect(metrics.media.right).toBeCloseTo(metrics.columns[1].right, 0);
  expect(metrics.media.height).toBeCloseTo(metrics.columns[1].height, 0);
  expect(metrics.paddingLeft).toBe('84px');
  expect(metrics.paddingRight).toBe('84px');
  await presenter.close();
});
