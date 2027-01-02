const path = require('node:path');
const { defineConfig } = require(
  path.resolve(__dirname, '../node_modules/playwright/test'),
);

const packageDir = path.resolve(__dirname, 'packages/decklide-portable_darwin_arm64');
const launcher = path.join(packageDir, 'decklide-portable_darwin_arm64');
// Default to the fixed product port; DECKUP_PORTABLE_PORT is only for
// isolated test runs while another Decklide instance owns 47831.
const port = Number(process.env.DECKUP_PORTABLE_PORT || 47831);
const origin = `http://127.0.0.1:${port}`;

module.exports = defineConfig({
  testDir: path.resolve(__dirname, '../tests/e2e'),
  outputDir: path.resolve(__dirname, 'test-results'),
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: origin,
    browserName: 'chromium',
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'allow',
    launchOptions: {
      ...(process.env.DECKUP_CHROMIUM_PATH
        ? { executablePath: process.env.DECKUP_CHROMIUM_PATH }
        : {}),
      args: ['--no-sandbox'],
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `"${launcher}" --no-open --port ${port}`,
    url: `${origin}/_deckup/health`,
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
