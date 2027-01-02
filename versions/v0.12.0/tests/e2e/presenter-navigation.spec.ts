import { expect, test } from 'playwright/test';
import type { BrowserContext, Page } from 'playwright/test';
import {
  openFixtureDirectory,
  presenterNavigationFixtureRoot,
  presenterNavigationLargeFixtureRoot,
} from './helpers';

async function openPresenter(
  page: Page,
  context: BrowserContext,
  fixtureRoot: string,
  expectedCards: number,
): Promise<Page> {
  await openFixtureDirectory(page, fixtureRoot, expectedCards);
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.mouse.move(720, 450);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  await expect(presenter.locator('.presenter-navigator')).toBeVisible();
  return presenter;
}

function isInsideRail(element: Element): boolean {
  const rail = element.closest<HTMLElement>('.presenter-slide-rail');
  if (!rail) return false;
  const box = element.getBoundingClientRect();
  const railBox = rail.getBoundingClientRect();
  return box.left >= railBox.left - 1 && box.right <= railBox.right + 1;
}

test('presenter thumbnail rail, all-slides dialog, builds and hidden slides', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const presenter = await openPresenter(
    page,
    context,
    presenterNavigationFixtureRoot,
    62,
  );
  presenter.on('pageerror', (error) => errors.push(error.message));

  await expect(page.locator('.dp-card-badge--hidden')).toHaveCount(1);
  await expect(page.locator('.presenter-navigator')).toHaveCount(0);
  await expect(presenter.locator('.presenter-file')).toContainText('第 1 / 61 页');
  await expect(presenter.locator('.presenter-slide-rail .presenter-thumb')).toHaveCount(61);
  await expect(
    presenter.locator('.presenter-slide-rail .presenter-thumb[aria-current="page"]'),
  ).toHaveAttribute('data-visible-index', '0');

  const railRenderedSlides = presenter.locator(
    '.presenter-slide-rail .presenter-thumb .ds-slide',
  );
  await expect(railRenderedSlides.first()).toBeVisible();
  expect(await railRenderedSlides.count()).toBeLessThan(61);

  const buildTile = presenter.locator(
    '.presenter-slide-rail .presenter-thumb[data-visible-index="6"]',
  );
  await expect(buildTile).toHaveAttribute(
    'aria-label',
    /第 7 页，共 61 页：构建页：从第一步开始/,
  );
  await buildTile.click();
  await expect(page.locator('.present-counter')).toContainText('7 / 61 · 构建 0 /');
  await expect(presenter.locator('.presenter-file')).toContainText('第 7 / 61 页');

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('7 / 61 · 构建 1 /');

  // Re-selecting the current page must not reset its build step.
  await buildTile.click();
  await page.waitForTimeout(250);
  await expect(page.locator('.present-counter')).toContainText('7 / 61 · 构建 1 /');

  const allSlidesButton = presenter.getByRole('button', {
    name: '全部幻灯片',
    exact: true,
  });
  const dialog = presenter.locator('dialog.presenter-all-slides');
  await allSlidesButton.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.presenter-all-slides-grid .presenter-thumb')).toHaveCount(61);
  await expect(
    dialog.locator('.presenter-all-slides-grid .presenter-thumb.is-current'),
  ).toBeFocused();
  const dialogRenderedSlides = dialog.locator(
    '.presenter-all-slides-grid .presenter-thumb .ds-slide',
  );
  await expect(dialogRenderedSlides.first()).toBeVisible();

  // Selecting the current page in the dialog closes it without resetting builds.
  await dialog.locator('.presenter-all-slides-grid .presenter-thumb.is-current').click();
  await expect(dialog).toHaveCount(0);
  await expect(allSlidesButton).toBeFocused();
  await expect(page.locator('.present-counter')).toContainText('7 / 61 · 构建 1 /');

  // Moving to another page and returning starts that page from build step zero.
  await presenter
    .locator('.presenter-slide-rail .presenter-thumb[data-visible-index="7"]')
    .click();
  await expect(page.locator('.present-counter')).toContainText('8 / 61');
  await presenter
    .locator('.presenter-slide-rail .presenter-thumb[data-visible-index="6"]')
    .click();
  await expect(page.locator('.present-counter')).toContainText('7 / 61 · 构建 0 /');

  // Enter activates a focused thumbnail; Space does too without also advancing.
  const page8Tile = presenter.locator(
    '.presenter-slide-rail .presenter-thumb[data-visible-index="7"]',
  );
  await page8Tile.focus();
  await presenter.keyboard.press('Enter');
  await expect(page.locator('.present-counter')).toContainText('8 / 61');
  const page9Tile = presenter.locator(
    '.presenter-slide-rail .presenter-thumb[data-visible-index="8"]',
  );
  await page9Tile.focus();
  await presenter.keyboard.press('Space');
  await expect(page.locator('.present-counter')).toContainText('9 / 61');
  await page.waitForTimeout(200);
  await expect(page.locator('.present-counter')).toContainText('9 / 61');

  await allSlidesButton.click();
  await expect(dialog).toBeVisible();
  await presenter.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(allSlidesButton).toBeFocused();

  // A distant jump closes the dialog, updates both windows, and scrolls the
  // active rail thumbnail into view.
  await allSlidesButton.click();
  await dialog
    .locator('.presenter-all-slides-grid .presenter-thumb[data-visible-index="60"]')
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.present-counter')).toContainText('61 / 61');
  await expect(presenter.locator('.presenter-file')).toContainText('第 61 / 61 页');
  const currentRailTile = presenter.locator(
    '.presenter-slide-rail .presenter-thumb[aria-current="page"]',
  );
  await expect(currentRailTile).toHaveAttribute('data-visible-index', '60');
  await expect.poll(() => currentRailTile.evaluate(isInsideRail)).toBe(true);
  await expect(allSlidesButton).toBeFocused();

  const collapseButton = presenter.locator(
    '.presenter-navigator-actions button[aria-controls="presenter-slide-rail"]',
  );
  await expect(collapseButton).toHaveAttribute('aria-expanded', 'true');
  await collapseButton.click();
  await expect(presenter.locator('.presenter-slide-rail')).toHaveCount(0);
  await expect(collapseButton).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.present-counter')).toContainText('61 / 61');
  await presenter
    .getByRole('button', { name: '展开幻灯片缩略图导航', exact: true })
    .click();
  await expect(presenter.locator('.presenter-slide-rail')).toBeVisible();

  // Clicking the backdrop closes the modal without sharing its UI with the
  // audience window.
  await allSlidesButton.click();
  await expect(dialog).toBeVisible();
  await presenter.mouse.click(8, 8);
  await expect(dialog).toHaveCount(0);

  await page.keyboard.press('Escape');
  await presenter.close();
  expect(errors).toEqual([]);
});

test('105-page presenter deck keeps its thumbnails lazy and navigable', async ({
  page,
  context,
}) => {
  const presenter = await openPresenter(
    page,
    context,
    presenterNavigationLargeFixtureRoot,
    105,
  );

  await expect(presenter.locator('.presenter-file')).toContainText('第 1 / 105 页');
  await expect(presenter.locator('.presenter-slide-rail .presenter-thumb')).toHaveCount(105);

  const railRenderedSlides = presenter.locator(
    '.presenter-slide-rail .presenter-thumb .ds-slide',
  );
  await expect(railRenderedSlides.first()).toBeVisible();
  expect(await railRenderedSlides.count()).toBeLessThan(105);

  const allSlidesButton = presenter.getByRole('button', {
    name: '全部幻灯片',
    exact: true,
  });
  const dialog = presenter.locator('dialog.presenter-all-slides');
  await allSlidesButton.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.presenter-all-slides-grid .presenter-thumb')).toHaveCount(105);
  const dialogRenderedSlides = dialog.locator(
    '.presenter-all-slides-grid .presenter-thumb .ds-slide',
  );
  await expect(dialogRenderedSlides.first()).toBeVisible();
  expect(await dialogRenderedSlides.count()).toBeLessThan(105);

  await dialog
    .locator('.presenter-all-slides-grid .presenter-thumb[data-visible-index="104"]')
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.present-counter')).toContainText('105 / 105');
  await expect(presenter.locator('.presenter-file')).toContainText('第 105 / 105 页');
});
