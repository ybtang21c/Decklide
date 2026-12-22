import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'playwright/test';
import type { Locator, Page } from 'playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { aspectRatioFixtureRoot, openFixtureDirectory } from './helpers';

function fixtureHash(folder: string): string {
  return crypto
    .createHash('sha256')
    .update(
      fs.readFileSync(path.join(aspectRatioFixtureRoot, folder, 'demo.md')),
    )
    .digest('hex');
}

async function frameRatio(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.height > 0 ? rect.width / rect.height : 0;
  });
}

async function expectFrameRatio(locator: Locator, ratio: number): Promise<void> {
  await expect(locator).toBeVisible();
  await expect.poll(() => frameRatio(locator)).toBeCloseTo(ratio, 2);
}

async function revealPresentationControls(page: Page): Promise<void> {
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
}

test('3:4 source ratio flows through grid, single view and presenter without an in-app selector', async ({
  page,
  context,
}) => {
  const before = fixtureHash('portrait');
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await openFixtureDirectory(
    page,
    path.join(aspectRatioFixtureRoot, 'portrait'),
    3,
  );
  await expect(page).toHaveTitle('画幅 3:4 — Decklide');
  await expectFrameRatio(page.locator('.dp-grid-card .ds-frame').first(), 0.75);

  await page.getByRole('button', { name: '设置与主题编辑' }).click();
  await expect(page.locator('.dp-drawer-tab')).toHaveText(['主题', '设置']);
  await expect(page.locator('.dp-drawer')).not.toContainText('页面比例');
  await expect(page.locator('.dp-drawer')).not.toContainText('幻灯片尺寸');
  await expect(page.locator('.dp-drawer')).not.toContainText('Presentation');
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const autoPresenter = page
    .getByTestId('presentation-settings')
    .getByRole('switch', { name: '多屏时自动打开演讲者视图' });
  await autoPresenter.click();
  await expect(autoPresenter).not.toBeChecked();
  await page.keyboard.press('Escape');

  await page.locator('.dp-grid-card').first().dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expectFrameRatio(
    page.locator('.dp-single-frame .ds-frame__world'),
    0.75,
  );

  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expectFrameRatio(page.locator('.present-frame-host .ds-frame__world'), 0.75);
  await revealPresentationControls(page);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter.locator('.presenter-shell')).toBeVisible();
  await expectFrameRatio(
    presenter.locator('.presenter-current-stage .ds-frame__world'),
    0.75,
  );
  await expectFrameRatio(
    presenter.locator('.presenter-thumb-viewport').first(),
    0.75,
  );

  await presenter.close();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  expect(fixtureHash('portrait')).toBe(before);
  expect(pageErrors).toEqual([]);
});

test('custom 21:9 source ratio drives HTML and print page dimensions', async ({
  page,
}) => {
  const before = fixtureHash('wide');
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await openFixtureDirectory(page, path.join(aspectRatioFixtureRoot, 'wide'), 3);
  await expect(page).toHaveTitle('画幅 21:9 — Decklide');
  await expectFrameRatio(page.locator('.dp-grid-card .ds-frame').first(), 21 / 9);

  await page.getByRole('button', { name: '导出', exact: true }).click();
  const exportPanel = page.getByTestId('export-panel');
  await expect(exportPanel).toContainText('3 张可见幻灯片');
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('aspect-ratio-21x9-html.zip');
  await download.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  const indexHtml = strFromU8(archive['index.html']);
  expect(indexHtml).toContain('data-base-width="1280"');
  expect(indexHtml).toContain('data-base-height="548.5714285714286"');
  await expect(page.locator('.dp-export-progress')).toHaveCount(0);

  await page.evaluate(() => {
    const target = window as unknown as { __printed: number };
    target.__printed = 0;
    window.print = () => {
      target.__printed += 1;
    };
  });
  await page.getByRole('button', { name: '导出', exact: true }).click();
  await page.getByTestId('print-button').click();
  const pageStyle = page.locator('style[data-deckup-print-page="true"]');
  await expect(pageStyle).toHaveCount(1);
  await expect
    .poll(async () => (await pageStyle.textContent()) ?? '')
    .toContain('@page { size: 1280px 548.5714285714286px; margin: 0; }');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(pageStyle).toHaveCount(0);

  expect(fixtureHash('wide')).toBe(before);
  expect(pageErrors).toEqual([]);
});

test('1:4 and 4:1 source ratio boundaries render without page errors', async ({
  page,
}) => {
  const tallBefore = fixtureHash('tall');
  const ultrawideBefore = fixtureHash('ultrawide');
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  for (const [folder, cards, ratio] of [
    ['tall', 2, 0.25],
    ['ultrawide', 2, 4],
  ] as const) {
    await openFixtureDirectory(
      page,
      path.join(aspectRatioFixtureRoot, folder),
      cards,
    );
    await expectFrameRatio(
      page.locator('.dp-grid-card .ds-frame').first(),
      ratio,
    );
    await page.locator('.dp-grid-card').first().dblclick();
    await expect(page.locator('.dp-single-viewport')).toBeVisible();
    await expectFrameRatio(
      page.locator('.dp-single-frame .ds-frame__world'),
      ratio,
    );
  }

  expect(fixtureHash('tall')).toBe(tallBefore);
  expect(fixtureHash('ultrawide')).toBe(ultrawideBefore);
  expect(pageErrors).toEqual([]);
});
