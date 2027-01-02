import { expect, test } from 'playwright/test';
import type { BrowserContext, Page } from 'playwright/test';
import {
  openFixtureDirectory,
  openSample,
  screenControlsFixtureRoot,
} from './helpers';

interface ScreenControlState {
  fullscreenElement: Element | null;
  fullscreenRequests: string[];
  moveCalls: Array<{ x: number; y: number }>;
  resizeCalls: Array<{ width: number; height: number }>;
}

async function installScreenControlStubs(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const builtIn = {
      label: 'Built-in',
      left: 0,
      top: 0,
      width: 1440,
      height: 900,
      availLeft: 0,
      availTop: 0,
      availWidth: 1440,
      availHeight: 900,
      isPrimary: true,
      isInternal: true,
    };
    const external = {
      label: 'External',
      left: 1440,
      top: 0,
      width: 1920,
      height: 1080,
      availLeft: 1440,
      availTop: 0,
      availWidth: 1920,
      availHeight: 1080,
      isPrimary: false,
      isInternal: false,
    };
    const state: ScreenControlState = {
      fullscreenElement: null,
      fullscreenRequests: [],
      moveCalls: [],
      resizeCalls: [],
    };

    Object.defineProperty(window, '__screenControl', {
      configurable: true,
      value: state,
    });
    Object.defineProperty(window.screen, 'isExtended', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, 'getScreenDetails', {
      configurable: true,
      value: async () => ({ screens: [builtIn, external], currentScreen: builtIn }),
    });
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => state.fullscreenElement,
    });

    Element.prototype.requestFullscreen = function (
      options?: FullscreenOptions,
    ): Promise<void> {
      const target = (
        options as unknown as { screen?: { label?: string } } | undefined
      )?.screen;
      state.fullscreenRequests.push(target?.label ?? 'default');
      state.fullscreenElement = this;
      window.setTimeout(
        () => document.dispatchEvent(new Event('fullscreenchange')),
        0,
      );
      return Promise.resolve();
    };
    Document.prototype.exitFullscreen = function (): Promise<void> {
      if (!state.fullscreenElement) {
        return Promise.reject(new DOMException('Not fullscreen', 'InvalidStateError'));
      }
      state.fullscreenElement = null;
      window.setTimeout(
        () => document.dispatchEvent(new Event('fullscreenchange')),
        0,
      );
      return Promise.resolve();
    };

    // Main calls these methods on the presenter window proxy. Keep the
    // geometry observable without moving a real headless window off-screen.
    window.moveTo = (x: number, y: number): void => {
      state.moveCalls.push({ x, y });
    };
    window.resizeTo = (width: number, height: number): void => {
      state.resizeCalls.push({ width, height });
    };
  });
}

async function readScreenControl(page: Page): Promise<{
  fullscreen: boolean;
  fullscreenRequests: string[];
  moveCalls: Array<{ x: number; y: number }>;
  resizeCalls: Array<{ width: number; height: number }>;
}> {
  return page.evaluate(() => {
    const state = (
      window as unknown as { __screenControl: ScreenControlState }
    ).__screenControl;
    return {
      fullscreen: Boolean(state.fullscreenElement),
      fullscreenRequests: [...state.fullscreenRequests],
      moveCalls: [...state.moveCalls],
      resizeCalls: [...state.resizeCalls],
    };
  });
}

async function closePresenterWithEscape(presenter: Page): Promise<void> {
  // The presenter page can close during key dispatch when the main window
  // processes the end command immediately. Its closure is the expected result.
  await presenter.keyboard.press('Escape').catch((error: unknown) => {
    if (!presenter.isClosed()) throw error;
  });
}

async function startWithAutoPresenter(
  page: Page,
  context: BrowserContext,
): Promise<Page> {
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.dp-play-button').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(presenter.locator('.presenter-shell')).toBeVisible();
  return presenter;
}

test('multi-display layout uses the primary screen, X swaps for this show, and presenter Esc ends it', async ({
  page,
  context,
}) => {
  await installScreenControlStubs(context);
  await openFixtureDirectory(page, screenControlsFixtureRoot, 8);
  const presenter = await startWithAutoPresenter(page, context);

  await expect(page.locator('.present-counter')).toContainText('1 / 7');
  await expect(presenter.locator('.presenter-file')).toContainText('第 1 / 7 页');
  await expect
    .poll(async () => (await readScreenControl(page)).fullscreenRequests)
    .toEqual(['External']);
  expect((await readScreenControl(page)).fullscreen).toBe(true);

  // Move into a build step so the swap can be checked against page and build
  // state, not just the window title.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('3 / 7');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('3 / 7 · 构建 1 /');
  await expect(presenter.locator('.presenter-file')).toContainText('构建 1 /');

  // Wait for the presenter timer to advance, then keep a window property as a
  // reload marker. Re-scrubbing the show would lose it and reset the timer.
  await expect
    .poll(async () => (await presenter.locator('.presenter-timer-value').textContent())?.trim())
    .not.toBe('00:00');
  await presenter.evaluate(() => {
    (window as unknown as { __swapProbe?: string }).__swapProbe = 'present';
  });
  const timerBefore = (
    await presenter.locator('.presenter-timer-value').textContent()
  )?.trim();

  // X from the slides window: presenter moves to External, slides fullscreen
  // target becomes Built-in (the former presenter screen).
  await page.keyboard.press('x');
  await expect
    .poll(async () => (await readScreenControl(page)).fullscreenRequests)
    .toEqual(['External', 'Built-in']);
  await expect(page.locator('.present-counter')).toContainText('3 / 7 · 构建 1 /');
  await expect(presenter.locator('.presenter-file')).toContainText('构建 1 /');
  expect(await presenter.evaluate(() => (window as unknown as { __swapProbe?: string }).__swapProbe)).toBe('present');
  expect(await presenter.locator('.presenter-timer-value').textContent()).not.toBe('00:00');
  const presenterAfterFirstSwap = await readScreenControl(presenter);
  expect(presenterAfterFirstSwap.moveCalls.at(-1)).toEqual({ x: 1820, y: 100 });
  expect(presenterAfterFirstSwap.resizeCalls.at(-1)).toEqual({ width: 1160, height: 880 });
  expect(timerBefore).toBeTruthy();

  // X from the presenter window sends the same command back to the main window.
  await presenter.keyboard.press('x');
  await expect
    .poll(async () => (await readScreenControl(page)).fullscreenRequests)
    .toEqual(['External', 'Built-in', 'External']);
  await expect(page.locator('.present-counter')).toContainText('3 / 7 · 构建 1 /');
  expect(await presenter.evaluate(() => (window as unknown as { __swapProbe?: string }).__swapProbe)).toBe('present');
  expect((await readScreenControl(presenter)).moveCalls.at(-1)).toEqual({ x: 140, y: 24 });
  expect((await readScreenControl(presenter)).resizeCalls.at(-1)).toEqual({ width: 1160, height: 852 });

  // The all-slides modal owns Escape and ignores X while it is open.
  await presenter.getByRole('button', { name: '全部幻灯片', exact: true }).click();
  const allSlidesDialog = presenter.locator('dialog.presenter-all-slides');
  await expect(allSlidesDialog).toBeVisible();
  await presenter.keyboard.press('x');
  await presenter.waitForTimeout(200);
  await expect(allSlidesDialog).toBeVisible();
  expect((await readScreenControl(page)).fullscreenRequests).toEqual([
    'External',
    'Built-in',
    'External',
  ]);
  await presenter.keyboard.press('Escape');
  await expect(allSlidesDialog).toHaveCount(0);
  await expect(page.locator('.present-overlay')).toBeVisible();

  // Escape in the presenter window ends the show and closes both windows.
  await closePresenterWithEscape(presenter);
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  await expect.poll(() => presenter.isClosed()).toBe(true);
});

test('screen roles from X reset to the default on the next presentation', async ({
  page,
  context,
}) => {
  await installScreenControlStubs(context);
  await openFixtureDirectory(page, screenControlsFixtureRoot, 8);
  let presenter = await startWithAutoPresenter(page, context);
  await expect
    .poll(async () => (await readScreenControl(page)).fullscreenRequests)
    .toEqual(['External']);

  await page.keyboard.press('x');
  await expect
    .poll(async () => (await readScreenControl(page)).fullscreenRequests)
    .toEqual(['External', 'Built-in']);

  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  await expect.poll(() => presenter.isClosed()).toBe(true);

  presenter = await startWithAutoPresenter(page, context);
  await expect
    .poll(async () => (await readScreenControl(page)).fullscreenRequests)
    .toEqual(['External', 'Built-in', 'External']);
  await expect(presenter.locator('.presenter-file')).toContainText('第 1 / 7 页');

  await closePresenterWithEscape(presenter);
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  await expect.poll(() => presenter.isClosed()).toBe(true);
});


test('F only toggles fullscreen, while an unexpected fullscreen exit ends the show', async ({
  page,
  context,
}) => {
  await installScreenControlStubs(context);
  await openSample(page);
  const presenter = await startWithAutoPresenter(page, context);
  await expect.poll(async () => (await readScreenControl(page)).fullscreen).toBe(true);

  // F exits native fullscreen without ending the show.
  await page.keyboard.press('f');
  await expect.poll(async () => (await readScreenControl(page)).fullscreen).toBe(false);
  await expect(page.getByRole('button', { name: '全屏', exact: true })).toBeVisible();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect.poll(() => presenter.isClosed()).toBe(false);

  // F enters fullscreen again.
  await page.keyboard.press('f');
  await expect.poll(async () => (await readScreenControl(page)).fullscreen).toBe(true);
  await expect(page.getByRole('button', { name: '退出全屏', exact: true })).toBeVisible();
  await expect(page.locator('.present-overlay')).toBeVisible();

  // Simulate the browser consuming Escape to leave native fullscreen: the
  // app sees fullscreenElement become null without an intentional-exit marker.
  await page.evaluate(async () => {
    try {
      await document.exitFullscreen();
    } catch {
      // The browser may already have left fullscreen.
    }
  });
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  await expect.poll(() => presenter.isClosed()).toBe(true);
});

test('Escape in single view closes an open panel first and then returns to grid', async ({
  page,
}) => {
  await openSample(page);
  await page.locator('.dp-grid-card').nth(3).dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();

  await page.getByRole('button', { name: '主题', exact: true }).click();
  await expect(page.locator('.dp-theme-tray')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-theme-tray')).toHaveCount(0);
  await expect(page.locator('.dp-single-viewport')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  await expect(page.locator('.dp-grid-card.is-selected .ds-slide')).toHaveAttribute(
    'data-slide-index',
    '3',
  );

  // Escape in grid mode must be a no-op.
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  await expect(page.locator('.dp-single-viewport')).toHaveCount(0);
});
