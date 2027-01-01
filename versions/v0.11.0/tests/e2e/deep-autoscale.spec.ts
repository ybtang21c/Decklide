import fs from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, test, type Locator, type Page } from 'playwright/test';

type FitMetrics = {
  dataOverflow: string | null;
  fit: number;
  innerClientHeight: number;
  innerClientWidth: number;
  innerScrollHeight: number;
  innerScrollWidth: number;
  mathClientWidth: number;
  mathScrollWidth: number;
};

async function openDeepFixture(page: Page): Promise<void> {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await input.setInputFiles(path.resolve(process.cwd(), 'tests/fixtures/deep-autoscale'));
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);
  await expect(page.locator('.ds-math-block mjx-container')).toHaveCount(2);
}

async function readSlideFit(card: Locator): Promise<FitMetrics> {
  return card.locator('.ds-slide').evaluate((slide) => {
    const inner = slide.querySelector<HTMLElement>('.ds-content-inner');
    const math = slide.querySelector<HTMLElement>('.ds-math-block mjx-container');
    if (!inner || !math) throw new Error('missing fitted slide elements');
    return {
      dataOverflow: slide.getAttribute('data-overflow'),
      fit: Number(inner.style.getPropertyValue('--ds-fit') || '1'),
      innerClientHeight: inner.clientHeight,
      innerClientWidth: inner.clientWidth,
      innerScrollHeight: inner.scrollHeight,
      innerScrollWidth: inner.scrollWidth,
      mathClientWidth: math.clientWidth,
      mathScrollWidth: math.scrollWidth,
    };
  });
}

test('opt-in deep autoscale lowers the floor, persists, and reaches export and presenter', async ({
  page,
  context,
}) => {
  await openDeepFixture(page);
  const cards = page.locator('.dp-grid-card');
  await expect
    .poll(async () =>
      cards
        .locator('.ds-slide')
        .evaluateAll((slides) => slides.map((slide) => slide.getAttribute('data-overflow'))),
    )
    .toEqual(['true', 'true']);

  const before = await readSlideFit(cards.nth(0));
  expect(before.fit).toBe(0.55);
  expect(before.dataOverflow).toBe('true');
  expect(before.mathScrollWidth).toBeGreaterThan(before.mathClientWidth + 1);

  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const settings = page.getByTestId('autoscale-settings');
  const toggle = settings.getByRole('switch', { name: /允许内容缩小到 55% 以下/ });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(settings).toContainText('当前自动缩放最小比例：30%');

  await expect
    .poll(async () =>
      cards
        .locator('.ds-slide')
        .evaluateAll((slides) => slides.map((slide) => slide.getAttribute('data-overflow'))),
    )
    .toEqual(['false', 'true']);

  const deep = await readSlideFit(cards.nth(0));
  expect(deep.fit).toBeLessThan(0.55);
  expect(deep.fit).toBeGreaterThanOrEqual(0.3);
  expect(deep.dataOverflow).toBe('false');
  expect(deep.innerScrollHeight).toBeLessThanOrEqual(deep.innerClientHeight + 1);
  expect(deep.innerScrollWidth).toBeLessThanOrEqual(deep.innerClientWidth + 1);
  expect(deep.mathScrollWidth - deep.mathClientWidth).toBeLessThanOrEqual(1);

  const beyondFloorAfterOptIn = await readSlideFit(cards.nth(1));
  expect(beyondFloorAfterOptIn.fit).toBe(0.3);
  expect(beyondFloorAfterOptIn.dataOverflow).toBe('true');
  expect(beyondFloorAfterOptIn.innerScrollHeight).toBeLessThanOrEqual(
    beyondFloorAfterOptIn.innerClientHeight + 1,
  );
  expect(beyondFloorAfterOptIn.mathScrollWidth).toBeGreaterThan(
    beyondFloorAfterOptIn.mathClientWidth + 1,
  );

  // Export captures the effective floor in the static HTML payload.
  await page.getByRole('button', { name: '关闭抽屉' }).click();
  await page.getByRole('button', { name: '导出', exact: true }).click();
  await expect(page.getByTestId('export-panel')).toBeVisible();
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('deep-autoscale-export.zip');
  await download.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const exportedHtml = strFromU8(archive['index.html']);
  expect(exportedHtml).toContain('--ds-fit: 0.45');
  expect(exportedHtml).toContain('--ds-fit: 0.3');
  await expect(page.locator('.dp-export-progress')).toHaveCount(0);

  // The preference and the deeper fit survive a reload.
  await page.reload();
  await openDeepFixture(page);
  const cardsAfterReload = page.locator('.dp-grid-card');
  await expect
    .poll(async () =>
      cardsAfterReload
        .locator('.ds-slide')
        .evaluateAll((slides) => slides.map((slide) => slide.getAttribute('data-overflow'))),
    )
    .toEqual(['false', 'true']);
  const reloadedDeep = await readSlideFit(cardsAfterReload.nth(0));
  expect(reloadedDeep.fit).toBe(deep.fit);

  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  await expect(
    page.getByTestId('autoscale-settings').getByRole('switch', {
      name: /允许内容缩小到 55% 以下/,
    }),
  ).toBeChecked();
  await page.getByRole('button', { name: '关闭抽屉' }).click();

  // The separate presenter window receives the same effective floor.
  await cardsAfterReload.nth(0).dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  await expect(presenter.locator('.presenter-current .ds-math-block mjx-container')).toBeVisible();
  await expect
    .poll(async () =>
      Number(
        await presenter
          .locator('.presenter-current .ds-content-inner')
          .evaluate((inner) => inner.style.getPropertyValue('--ds-fit') || '1'),
      ),
    )
    .toBe(deep.fit);
  await expect(presenter.locator('.presenter-current .ds-slide')).toHaveAttribute(
    'data-overflow',
    'false',
  );
  await presenter.close();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
});
