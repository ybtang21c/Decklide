import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';
import { openSample } from './helpers';

interface ReliabilityStubOptions {
  extended?: boolean;
  denyScreenDetails?: boolean;
  stubFullscreen?: boolean;
  missingWakeLock?: boolean;
}

interface ReliabilityState {
  wakeRequests: number;
  wakeReleases: number;
  fullscreenRequests: string[];
  screenDetailRequests: number;
}

async function installReliabilityStubs(
  page: Page,
  options: ReliabilityStubOptions,
): Promise<void> {
  await page.addInitScript((opts) => {
    const state: ReliabilityState & { releaseActive: () => void } = {
      wakeRequests: 0,
      wakeReleases: 0,
      fullscreenRequests: [],
      screenDetailRequests: 0,
      releaseActive: () => undefined,
    };
    Object.defineProperty(window, '__reliability', {
      configurable: true,
      value: state,
    });

    const activeSentinels: Array<{ release: () => Promise<void> }> = [];
    state.releaseActive = () => {
      for (const sentinel of [...activeSentinels]) {
        void sentinel.release();
      }
    };

    const requestWakeLock = async () => {
      state.wakeRequests += 1;
      let released = false;
      const releaseListeners = new Set<() => void>();
      const sentinel = {
        get released() {
          return released;
        },
        async release() {
          if (released) return;
          released = true;
          state.wakeReleases += 1;
          for (const listener of releaseListeners) listener();
        },
        addEventListener(type: string, listener: () => void) {
          if (type === 'release') releaseListeners.add(listener);
        },
        removeEventListener(type: string, listener: () => void) {
          if (type === 'release') releaseListeners.delete(listener);
        },
      };
      activeSentinels.push(sentinel);
      return sentinel;
    };

    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: opts.missingWakeLock ? undefined : { request: requestWakeLock },
    });

    if (!opts.extended) return;

    Object.defineProperty(window.screen, 'isExtended', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, 'getScreenDetails', {
      configurable: true,
      value: async () => {
        state.screenDetailRequests += 1;
        if (opts.denyScreenDetails) {
          throw Object.assign(new Error('screen access denied'), { name: 'NotAllowedError' });
        }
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
        return { screens: [builtIn, external], currentScreen: builtIn };
      },
    });

    if (opts.stubFullscreen) {
      Element.prototype.requestFullscreen = async function (
        fullscreenOptions?: FullscreenOptions,
      ): Promise<void> {
        const target = (
          fullscreenOptions as unknown as
            | { screen?: { label?: string } }
            | undefined
        )?.screen;
        state.fullscreenRequests.push(target?.label ?? 'unknown');
      };
    }
  }, options);
}

async function readReliability(page: Page): Promise<ReliabilityState> {
  return page.evaluate(() => {
    const state = (
      window as unknown as {
        __reliability: ReliabilityState;
      }
    ).__reliability;
    return {
      wakeRequests: state.wakeRequests,
      wakeReleases: state.wakeReleases,
      fullscreenRequests: [...state.fullscreenRequests],
      screenDetailRequests: state.screenDetailRequests,
    };
  });
}

async function revealPresentationControls(page: Page): Promise<void> {
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
}

test('multi-display start opens the presenter, keeps a screen wake lock, and closes the presenter on end', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installReliabilityStubs(page, { extended: true, stubFullscreen: true });
  await openSample(page);

  const presenterPromise = context.waitForEvent('page');
  await page.locator('.dp-play-button').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  await expect(presenter.locator('.presenter-shell')).toBeVisible();
  await expect(presenter.locator('.presenter-file')).toBeVisible();

  await expect
    .poll(async () => (await readReliability(page)).fullscreenRequests)
    .toContain('External');
  await expect
    .poll(async () => (await readReliability(page)).wakeRequests)
    .toBeGreaterThanOrEqual(1);

  // A browser-initiated lock release (for example after a visibility change)
  // must be followed by a fresh request while the presentation is still active.
  const beforeReacquire = await readReliability(page);
  await page.evaluate(() => {
    const state = (
      window as unknown as {
        __reliability: ReliabilityState & { releaseActive: () => void };
      }
    ).__reliability;
    state.releaseActive();
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect
    .poll(async () => (await readReliability(page)).wakeRequests)
    .toBeGreaterThan(beforeReacquire.wakeRequests);

  // Reaching the last slide is not an end of the presentation.
  await page.keyboard.press('End');
  await expect(page.locator('.present-counter')).toContainText('23 / 23');
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect.poll(() => presenter.isClosed()).toBe(false);

  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  await expect.poll(() => presenter.isClosed()).toBe(true);
  await expect
    .poll(async () => (await readReliability(page)).wakeReleases)
    .toBeGreaterThanOrEqual(2);
  expect(pageErrors).toEqual([]);
});

test('a denied screen permission falls back to the manual presenter path and still auto-closes it', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installReliabilityStubs(page, {
    extended: true,
    denyScreenDetails: true,
    stubFullscreen: true,
  });
  await openSample(page);
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(
    page.locator('.dp-toast').filter({ hasText: '未获得屏幕访问权限' }),
  ).toBeVisible();
  await page.waitForTimeout(250);
  expect(context.pages()).toHaveLength(1);

  const presenterPromise = context.waitForEvent('page');
  await revealPresentationControls(page);
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  await expect(presenter.locator('.presenter-file')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  await expect.poll(() => presenter.isClosed()).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('an unavailable wake lock is reported without blocking the presentation', async ({
  page,
}) => {
  await installReliabilityStubs(page, { extended: false, missingWakeLock: true });
  await openSample(page);
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(
    page.locator('.dp-toast').filter({ hasText: '当前浏览器不支持保持屏幕唤醒' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
});

test('automatic presenter preference defaults on, persists off, and suppresses auto-opening', async ({
  page,
  context,
}) => {
  await installReliabilityStubs(page, { extended: true, stubFullscreen: true });
  await openSample(page);
  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const toggle = page
    .getByTestId('presentation-settings')
    .getByRole('switch', { name: '多屏时自动打开演讲者视图' });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();

  await page.reload();
  await openSample(page);
  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  await expect(
    page
      .getByTestId('presentation-settings')
      .getByRole('switch', { name: '多屏时自动打开演讲者视图' }),
  ).not.toBeChecked();
  await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();

  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.waitForTimeout(300);
  expect(context.pages()).toHaveLength(1);
  await page.keyboard.press('x');
  await page.waitForTimeout(150);
  expect((await readReliability(page)).fullscreenRequests).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
});

test('closing the presentation window closes the presenter window', async ({
  page,
  context,
}) => {
  await installReliabilityStubs(page, { extended: false });
  await openSample(page);
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();

  const presenterPromise = context.waitForEvent('page');
  await revealPresentationControls(page);
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  await expect(presenter.locator('.presenter-file')).toBeVisible();

  await page.close();
  await expect.poll(() => presenter.isClosed()).toBe(true);
});
