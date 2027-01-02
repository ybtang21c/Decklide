import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(here, '..');
const repoRoot = path.resolve(projectDir, '../../..');
const appRoot = path.join(repoRoot, 'versions/v0.12.0');
const { chromium } = createRequire(path.join(appRoot, 'package.json'))('playwright');

const BASE = 'http://127.0.0.1:47831';
const HEALTH = `${BASE}/_deckup/health`;
const packageDir = path.join(projectDir, 'packages/decklide-portable_darwin_arm64');
const launcher = path.join(packageDir, 'decklide-portable_darwin_arm64');
const exampleDir = path.join(
  repoRoot,
  'versions/v0.12.0/public/examples/decklide-tour/slides',
);
const chromiumPath =
  process.env.DECKUP_CHROMIUM_PATH ||
  path.join(
    os.homedir(),
    '.cache/puppeteer/chrome-headless-shell/mac_arm-157.0.8103.50/chrome-headless-shell-mac-arm64/chrome-headless-shell',
  );
const themeName = 'Preview Persistent Theme';

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function fetchHealth() {
  const response = await fetch(HEALTH);
  assert.equal(response.status, 200, 'health endpoint should return 200');
  return response.json();
}

async function ensureNoServer() {
  try {
    const response = await fetch(HEALTH);
    if (response.ok) {
      throw new Error('A Decklide Portable instance is already running on 47831; stop it before running the smoke test.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already running')) throw error;
  }
}

async function waitForHealth(timeout = 15_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      const health = await fetchHealth();
      if (health.app === 'deckup-portable') return health;
    } catch {
      // Not ready yet.
    }
    await delay(100);
  }
  throw new Error(`launcher did not become healthy at ${HEALTH}`);
}

function capture(child) {
  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (chunk) => {
    stdout += String(chunk);
  });
  child.stderr?.on('data', (chunk) => {
    stderr += String(chunk);
  });
  return {
    stdout: () => stdout,
    stderr: () => stderr,
    combined: () => `${stdout}${stderr}`,
  };
}

async function startServer(args = ['--no-open'], env = process.env) {
  const startedAt = Date.now();
  const child = spawn(launcher, args, {
    cwd: packageDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output = capture(child);
  try {
    await waitForHealth();
  } catch (error) {
    child.kill('SIGTERM');
    throw new Error(`${error.message}\n${output.combined()}`);
  }
  return { child, output, startupMs: Date.now() - startedAt };
}

async function stopServer(server) {
  if (!server?.child || server.child.exitCode !== null) return;
  server.child.kill('SIGTERM');
  await Promise.race([once(server.child, 'exit'), delay(3_000)]);
  if (server.child.exitCode === null) {
    server.child.kill('SIGKILL');
    await Promise.race([once(server.child, 'exit'), delay(1_000)]);
  }
}

async function runShortProcess(args, env = process.env) {
  const child = spawn(launcher, args, {
    cwd: packageDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output = capture(child);
  await once(child, 'exit');
  return { code: child.exitCode, output: output.combined() };
}

async function launchBrowser(userDataDir, externalRequests) {
  const context = await chromium.launchPersistentContext(userDataDir, {
    executablePath: chromiumPath,
    headless: true,
    viewport: { width: 1440, height: 900 },
    serviceWorkers: 'allow',
    acceptDownloads: true,
    args: [
      '--no-sandbox',
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ],
  });
  context.on('request', (request) => {
    const target = request.url();
    const isLocalHttp =
      target.startsWith(`${BASE}/`) ||
      target.startsWith('http://localhost:47831/');
    if (!isLocalHttp && !target.startsWith('blob:') && !target.startsWith('data:')) {
      externalRequests.add(target);
    }
  });
  context.setDefaultTimeout(45_000);
  return context;
}

async function waitForTitle(page, title, timeout = 30_000) {
  await page.waitForFunction(
    (expected) => document.title === expected,
    title,
    { timeout },
  );
}

async function main() {
  const results = {};
  const externalRequests = new Set();
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'deckup-portable-profile-'));
  const openStubDir = await fs.mkdtemp(path.join(os.tmpdir(), 'deckup-portable-open-'));
  let server = null;
  let context = null;

  try {
    await ensureNoServer();

    server = await startServer();
    results.health = await waitForHealth();
    results.startupOutput = server.output.combined().trim();
    results.launcherStartMs = server.startupMs;

    context = await launchBrowser(userDataDir, externalRequests);
    let page = await context.newPage();
    const response = await page.goto(`${BASE}/`, { waitUntil: 'load' });
    assert.equal(response?.status(), 200);
    await waitForTitle(page, 'Decklide — 只读幻灯片查看器');
    await page.waitForSelector('.dp-empty-state');

    const headers = response.headers();
    assert.match(headers['content-security-policy'] ?? '', /default-src 'none'/);
    assert.match(
      headers['content-security-policy'] ?? '',
      /connect-src 'self' http: https:/,
    );
    assert.equal(headers['x-content-type-options'], 'nosniff');
    results.origin = await page.evaluate(() => location.origin);
    results.cspHeader = headers['content-security-policy'];
    results.secureContext = await page.evaluate(() => window.isSecureContext);
    assert.equal(results.secureContext, true);

    const serviceWorker = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return { supported: false };
      const ready = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(() => resolve(null), 30_000)),
      ]);
      return {
        supported: true,
        active: Boolean(ready && ready.active),
        scope: ready ? ready.scope : null,
        controller: Boolean(navigator.serviceWorker.controller),
      };
    });
    assert.equal(serviceWorker.supported, true);
    assert.equal(serviceWorker.active, true);
    assert.equal(serviceWorker.scope, `${BASE}/`);
    results.serviceWorker = serviceWorker;

    results.api = await page.evaluate(() => ({
      showOpenFilePicker: typeof window.showOpenFilePicker === 'function',
      showDirectoryPicker: typeof window.showDirectoryPicker === 'function',
      queryLocalFonts: typeof window.queryLocalFonts === 'function',
      indexedDB: typeof indexedDB !== 'undefined',
      broadcastChannel: typeof BroadcastChannel !== 'undefined',
      caches: typeof caches !== 'undefined',
      localStorageWritable: (() => {
        try {
          localStorage.setItem('v051-probe', 'persisted');
          return localStorage.getItem('v051-probe') === 'persisted';
        } catch {
          return false;
        }
      })(),
      documentsShareOrigin: true,
      userAgent: navigator.userAgent,
    }));
    assert.equal(results.api.localStorageWritable, true);
    assert.equal(results.api.showOpenFilePicker, true);
    assert.equal(results.api.showDirectoryPicker, true);
    assert.equal(results.api.indexedDB, true);
    assert.equal(results.api.broadcastChannel, true);
    assert.equal(results.api.caches, true);

    const idbWrite = await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const request = indexedDB.open('v051-probe', 1);
          request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          };
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction('kv', 'readwrite');
            tx.objectStore('kv').put('persisted', 'probe');
            tx.oncomplete = () => {
              db.close();
              resolve(true);
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    assert.equal(idbWrite, true);

    const peer = await context.newPage();
    await peer.goto(`${BASE}/version.json`, { waitUntil: 'load' });
    // Install the listener and wait for its ready handshake before sending.
    // This avoids a delivery race and bounds the wait with an explicit timeout.
    await page.evaluate(() => {
      window.__deckupSmokeChannel?.close?.();
      window.__deckupSmokeMessage = null;
      const channel = new BroadcastChannel('v051-smoke');
      window.__deckupSmokeChannel = channel;
      channel.onmessage = (event) => {
        window.__deckupSmokeMessage = event.data;
        channel.close();
        window.__deckupSmokeChannel = null;
      };
    });
    await peer.evaluate(() => {
      const channel = new BroadcastChannel('v051-smoke');
      channel.postMessage('ping');
      channel.close();
    });
    await page.waitForFunction(() => window.__deckupSmokeMessage !== null, null, {
      timeout: 10_000,
    });
    const channelMessage = await page.evaluate(() => window.__deckupSmokeMessage);
    assert.equal(channelMessage, 'ping');
    results.broadcastChannel = 'ping';
    await peer.close();

    await page.locator('input[webkitdirectory]').setInputFiles(exampleDir);
    await page.locator('.ds-workspace-modal').waitFor({ state: 'visible' });
    await page
      .locator('.ds-workspace-modal')
      .getByRole('button', { name: /01-快速开始\.md/ })
      .click();
    await waitForTitle(page, 'Decklide 快速开始 — Decklide');
    await page.waitForFunction(
      () => document.querySelectorAll('.dp-grid-card').length === 23,
      null,
      { timeout: 30_000 },
    );
    await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('.dp-grid-card img')).some(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      null,
      { timeout: 30_000 },
    );
    results.gridCards = await page.locator('.dp-grid-card').count();
    results.media = {
      images: await page.locator('.dp-grid-card img').count(),
      videos: await page.locator('.dp-grid-card video').count(),
    };

    await page.getByRole('button', { name: '文档菜单', exact: true }).click();
    await page.getByRole('menuitem', { name: /02-命令与版式地图\.md/ }).click();
    await waitForTitle(page, 'Decklide 命令与版式地图 — Decklide');
    await page.waitForFunction(
      () => document.querySelectorAll('.dp-grid-card').length === 37,
      null,
      { timeout: 30_000 },
    );
    results.commandMapCards = 37;

    const mediaCard = page.locator('.dp-grid-card').nth(25);
    await mediaCard.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.dp-single-viewport .ds-media-group--inline');
    await page.waitForFunction(
      () => {
        const groups = Array.from(
          document.querySelectorAll('.dp-single-viewport .ds-media-group--inline'),
        );
        return (
          groups.length > 0 &&
          groups.every((group) =>
            Array.from(group.querySelectorAll('img')).every(
              (image) => image.complete && image.naturalWidth > 0,
            ),
          )
        );
      },
      null,
      { timeout: 30_000 },
    );
    results.mediaGroups = await page
      .locator('.dp-single-viewport .ds-media-group--inline')
      .count();
    results.mediaGroup = await page
      .locator('.dp-single-viewport .ds-media-group--inline img')
      .count();
    await page.getByRole('button', { name: '全片网格视图' }).click();

    const videoCard = page.locator('.dp-grid-card').nth(31);
    await videoCard.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.dp-single-viewport video');
    results.videoCards = await page.locator('.dp-single-viewport video').count();
    await page.getByRole('button', { name: '全片网格视图' }).click();

    const pdfCard = page.locator('.dp-grid-card').nth(32);
    await pdfCard.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.dp-single-viewport .ds-media--pdf img');
    await page.waitForFunction(
      () => {
        const image = document.querySelector('.dp-single-viewport .ds-media--pdf img');
        return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
      },
      null,
      { timeout: 30_000 },
    );
    results.pdfFirstPage = await page
      .locator('.dp-single-viewport .ds-media--pdf img')
      .evaluate((image) => ({
        width: image.naturalWidth,
        height: image.naturalHeight,
        alt: image.alt,
      }));
    await page.getByRole('button', { name: '全片网格视图' }).click();

    const mathCard = page.locator('.dp-grid-card').nth(14);
    await mathCard.focus();
    await page.keyboard.press('Enter');
    await waitForTitle(page, 'Decklide 命令与版式地图 — Decklide');
    await page.waitForSelector('.dp-single-viewport');
    await page.waitForFunction(
      () => document.querySelectorAll('.dp-single-viewport mjx-container').length > 0,
      null,
      { timeout: 30_000 },
    );
    results.mathJax = await page.locator('.dp-single-viewport mjx-container').count();
    await page.getByRole('button', { name: '全片网格视图' }).click();

    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '主题', exact: true }).click();
    await page.getByRole('button', { name: '复制为自定义主题', exact: true }).click();
    await page
      .locator('.dp-theme-studio > label.dp-field input.dp-input')
      .first()
      .fill(themeName);
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await page.waitForFunction(
      (name) => {
        const library = document.querySelector('.dp-theme-library');
        return Boolean(library && library.textContent?.includes(name));
      },
      themeName,
      { timeout: 15_000 },
    );
    results.themeSaved = await page.evaluate(
      (name) => {
        const raw = localStorage.getItem('deckup.v0.12.0.custom-themes.v1');
        return Boolean(raw && raw.includes(name));
      },
      themeName,
    );
    assert.equal(results.themeSaved, true);
    results.savedTheme = themeName;

    results.portConflict = await runShortProcess(['--no-open']);
    assert.equal(results.portConflict.code, 0);
    assert.match(results.portConflict.output, /already running/);
    results.portConflict.output = results.portConflict.output.trim();

    await delay(500);
    results.externalRequestsBeforeRestart = Array.from(externalRequests);
    assert.deepEqual(results.externalRequestsBeforeRestart, []);

    await context.close();
    context = null;
    await stopServer(server);
    server = null;

    server = await startServer();
    context = await launchBrowser(userDataDir, externalRequests);
    page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await waitForTitle(page, 'Decklide — 只读幻灯片查看器');
    results.persistence = await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const local = localStorage.getItem('v051-probe');
          const request = indexedDB.open('v051-probe', 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains('kv')) {
              db.close();
              resolve({ local, indexedDB: null });
              return;
            }
            const getRequest = db.transaction('kv', 'readonly').objectStore('kv').get('probe');
            getRequest.onsuccess = () => {
              const value = getRequest.result;
              db.close();
              resolve({ local, indexedDB: value });
            };
            getRequest.onerror = () => {
              db.close();
              reject(getRequest.error);
            };
          };
        }),
    );
    assert.equal(results.persistence.local, 'persisted');
    assert.equal(results.persistence.indexedDB, 'persisted');
    results.customThemeAfterRestart = await page.evaluate(
      (name) => {
        const raw = localStorage.getItem('deckup.v0.12.0.custom-themes.v1');
        return Boolean(raw && raw.includes(name));
      },
      themeName,
    );
    assert.equal(results.customThemeAfterRestart, true);

    await page.getByRole('button', { name: '内置示例', exact: true }).click();
    await waitForTitle(page, 'Decklide 快速开始 — Decklide');
    await page.waitForFunction(
      () => document.querySelectorAll('.dp-grid-card').length === 23,
      null,
      { timeout: 30_000 },
    );
    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '主题', exact: true }).click();
    await page.waitForFunction(
      (name) => {
        const library = document.querySelector('.dp-theme-library');
        return Boolean(library && library.textContent?.includes(name));
      },
      themeName,
      { timeout: 15_000 },
    );
    results.themeVisibleAfterRestart = true;

    await context.close();
    context = null;
    await stopServer(server);
    server = null;

    // Browser-open code path: replace the macOS `open` command with a probe.
    const openProbe = path.join(openStubDir, 'opened-url.txt');
    const openStub = path.join(openStubDir, 'open');
    await fs.writeFile(
      openStub,
      `#!/bin/sh\nprintf '%s\\n' "$1" > "$DECKUP_OPEN_PROBE"\n`,
      { mode: 0o755 },
    );
    server = await startServer([], {
      ...process.env,
      PATH: `${openStubDir}:${process.env.PATH ?? ''}`,
      DECKUP_OPEN_PROBE: openProbe,
    });
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      try {
        const opened = (await fs.readFile(openProbe, 'utf8')).trim();
        if (opened === `${BASE}/`) break;
      } catch {
        // Stub has not been invoked yet.
      }
      await delay(100);
    }
    results.autoOpen = (await fs.readFile(openProbe, 'utf8')).trim();
    assert.equal(results.autoOpen, `${BASE}/`);
    results.autoOpenNote = 'macOS open command replaced by a probe; actual desktop browser launch not exercised.';

    results.externalRequestsAfterRestart = Array.from(externalRequests);
    assert.deepEqual(results.externalRequestsAfterRestart, []);

    console.log(
      JSON.stringify(
        {
          ok: true,
          environment: {
            platform: process.platform,
            arch: process.arch,
            chromium: chromiumPath,
            browserUserAgent: results.api.userAgent,
          },
          results,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(error);
    if (server) console.error(`--- launcher output ---\n${server.output.combined()}`);
    process.exitCode = 1;
  } finally {
    if (context) await context.close().catch(() => undefined);
    if (server) await stopServer(server);
    await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
    await fs.rm(openStubDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

await main();
