import { chromium, expect, test } from 'playwright/test';
import { openSample } from './helpers';

interface TestScreen {
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary: boolean;
  isInternal: boolean;
}

interface TestScreenDetails {
  screens: TestScreen[];
  currentScreen: TestScreen;
}

type TestWindow = Window & {
  getScreenDetails: () => Promise<TestScreenDetails>;
};

// Use Chromium's real Window Management API with two virtual screens. Other
// E2E files keep the normal single-screen environment; this file launches its
// own browser so the screen configuration stays local and explicit.
test('real Window Management API auto-opens the presenter on the other screen', async () => {
  const projectBaseURL =
    (test.info().project.use as { baseURL?: string }).baseURL ??
    'http://127.0.0.1:4192';
  const browser = await chromium.launch({
    ...(process.env.DECKUP_CHROMIUM_PATH
      ? { executablePath: process.env.DECKUP_CHROMIUM_PATH }
      : {}),
    headless: true,
    args: ['--no-sandbox', '--screen-info={800x600 label=Left}{800x600 label=Right}'],
  });
  try {
    const context = await browser.newContext({
      baseURL: projectBaseURL,
      viewport: { width: 1440, height: 900 },
      serviceWorkers: 'allow',
    });
    const page = await context.newPage();
    await openSample(page);

    const browserCdp = await browser.newBrowserCDPSession();
    const targets = await browserCdp.send('Target.getTargets');
    const browserContextId = targets.targetInfos.find(
      (target) => target.type === 'page' && target.browserContextId,
    )?.browserContextId;
    if (!browserContextId) throw new Error('Could not find the browser context for the test page.');
    await browserCdp.send('Browser.grantPermissions', {
      origin: new URL(page.url()).origin,
      permissions: ['windowManagement'],
      browserContextId,
    });

    await expect
      .poll(async () =>
        page.evaluate(async () => {
          try {
            return (
              await navigator.permissions.query({
                name: 'window-management' as unknown as PermissionName,
              })
            ).state;
          } catch {
            return 'unsupported';
          }
        }),
      )
      .toBe('granted');
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const details = await (window as unknown as TestWindow).getScreenDetails();
          return details.screens.map((screen) => screen.label).sort();
        }),
      )
      .toEqual(['Left', 'Right']);

    const presenterPromise = context.waitForEvent('page');
    await page.locator('.dp-play-button').click();
    const presenter = await presenterPromise;
    await presenter.waitForLoadState();
    await expect(page.locator('.present-overlay')).toBeVisible();
    await expect(presenter).toHaveTitle('Decklide 演讲者视图');

    const mainScreen = await page.evaluate(async () => {
      const details = await (window as unknown as TestWindow).getScreenDetails();
      return details.currentScreen.label;
    });
    const presenterScreen = await presenter.evaluate(async () => {
      const details = await (window as unknown as TestWindow).getScreenDetails();
      return details.currentScreen.label;
    });
    expect(mainScreen).toBe('Left');
    expect(presenterScreen).toBe('Right');

    await page.keyboard.press('Escape');
    await expect(page.locator('.present-overlay')).toHaveCount(0);
    await expect.poll(() => presenter.isClosed()).toBe(true);
  } finally {
    await browser.close();
  }
});
