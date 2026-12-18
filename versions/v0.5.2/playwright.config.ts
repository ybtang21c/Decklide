import { defineConfig } from 'playwright/test';

const chromiumPath = process.env.DECKUP_CHROMIUM_PATH;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4192',
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'allow',
    launchOptions: {
      ...(chromiumPath ? { executablePath: chromiumPath } : {}),
      args: ['--no-sandbox'],
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `"${process.execPath}" ./node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4192`,
    url: 'http://127.0.0.1:4192',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
