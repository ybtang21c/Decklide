import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';
import { strFromU8, unzipSync } from 'fflate';

interface RemoteServer {
  origin: string;
  requests: string[];
  close: () => Promise<void>;
}

const coverBytes = fs.readFileSync(
  path.resolve(process.cwd(), 'tests/fixtures/images/assets/cover.png'),
);

function makeBmp(width: number, height: number): Buffer {
  const bytesPerRow = Math.ceil((width * 3) / 4) * 4;
  const pixelSize = bytesPerRow * height;
  const fileSize = 54 + pixelSize;
  const buffer = Buffer.alloc(fileSize);
  buffer.write('BM', 0, 'ascii');
  buffer.writeUInt32LE(fileSize, 2);
  buffer.writeUInt32LE(0, 6);
  buffer.writeUInt32LE(54, 10);
  buffer.writeUInt32LE(40, 14);
  buffer.writeInt32LE(width, 18);
  buffer.writeInt32LE(height, 22);
  buffer.writeUInt16LE(1, 26);
  buffer.writeUInt16LE(24, 28);
  buffer.writeUInt32LE(0, 30);
  buffer.writeUInt32LE(pixelSize, 34);
  return buffer;
}

const bigBmp = makeBmp(1280, 800);

async function startRemoteServer(): Promise<RemoteServer> {
  const requests: string[] = [];
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    requests.push(url.pathname);
    const send = (
      status: number,
      contentType: string,
      body: Buffer,
      cors: boolean,
    ): void => {
      const headers: Record<string, string | number> = {
        'Content-Type': contentType,
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
      };
      if (cors) headers['Access-Control-Allow-Origin'] = '*';
      response.writeHead(status, headers);
      response.end(body);
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      send(405, 'text/plain', Buffer.from('method not allowed'), true);
      return;
    }
    if (url.pathname === '/ok.png') {
      send(200, 'image/png', coverBytes, true);
      return;
    }
    if (url.pathname === '/bad-type.png') {
      send(200, 'text/plain', coverBytes, true);
      return;
    }
    if (url.pathname === '/missing.png') {
      send(404, 'text/plain', Buffer.from('not found'), true);
      return;
    }
    if (url.pathname === '/no-cors.png') {
      send(200, 'image/png', coverBytes, false);
      return;
    }
    if (url.pathname === '/big.bmp') {
      send(200, 'image/bmp', bigBmp, true);
      return;
    }
    if (url.pathname === '/slow.png') {
      setTimeout(() => send(200, 'image/png', coverBytes, true), 1200);
      return;
    }
    send(404, 'text/plain', Buffer.from('unknown'), true);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('remote test server did not bind');
  }
  return {
    origin: `http://127.0.0.1:${address.port}`,
    requests,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

function createRemoteDeck(origin: string): { directory: string; markdownPath: string } {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'deckup-remote-e2e-'));
  const markdownPath = path.join(directory, 'remote-cache.md');
  fs.writeFileSync(
    markdownPath,
    [
      '---',
      'title: 远程缓存验证',
      'theme: Kestrel, 1',
      '---',
      '# 缓存测试',
      '',
      `![inline alt(成功远程图片)](${origin}/ok.png)`,
      '',
      '^ ![inline alt(备注远程图片)](' + origin + '/ok.png)',
      '',
      '---',
      '',
      '# 失败图片',
      '',
      `![inline alt(类型错误)](${origin}/bad-type.png)`,
      '',
      `![inline alt(不存在)](${origin}/missing.png)`,
      '',
      `![inline alt(无 CORS)](${origin}/no-cors.png)`,
      '',
    ].join('\n'),
    'utf8',
  );
  return { directory, markdownPath };
}

async function openRemoteFolder(page: Page, directory: string): Promise<void> {
  await page.goto('/');
  const input = page.locator('input[webkitdirectory]');
  await expect(input).toHaveCount(1);
  await input.setInputFiles(directory);
  await expect(page).toHaveTitle('远程缓存验证 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);
}

async function remoteCacheRecords(
  page: Page,
): Promise<Array<{ url: string; size: number; contentType: string; sha256: string }>> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('deckup.v0.10.0.remote-resources');
        open.onerror = () => reject(open.error ?? new Error('open cache failed'));
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('resources')) {
            db.close();
            resolve([]);
            return;
          }
          const request = db
            .transaction('resources', 'readonly')
            .objectStore('resources')
            .getAll();
          request.onerror = () => {
            db.close();
            reject(request.error ?? new Error('read cache failed'));
          };
          request.onsuccess = () => {
            db.close();
            resolve(
              (request.result as Array<{
                url: string;
                size: number;
                contentType: string;
                sha256: string;
              }>).map(({ url, size, contentType, sha256 }) => ({
                url,
                size,
                contentType,
                sha256,
              })),
            );
          };
        };
      }),
  );
}

test('manual remote-image preparation persists locally, drives offline export, and falls back after removal', async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  const remote = await startRemoteServer();
  const { directory, markdownPath } = createRemoteDeck(remote.origin);
  const sourceHash = crypto.createHash('sha256').update(fs.readFileSync(markdownPath)).digest('hex');
  const expectedImageHash = crypto.createHash('sha256').update(coverBytes).digest('hex');
  const remoteRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(remote.origin)) remoteRequests.push(request.url());
  });

  try {
    await openRemoteFolder(page, directory);
    await page.waitForTimeout(400);
    expect(remoteRequests).toEqual([]);
    await expect(page.locator('.dp-grid-card').first()).toContainText('远程图片已拦截');

    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const settings = page.locator('.dp-settings-panel');
    const remotePanel = settings.getByTestId('remote-resources-panel');
    await expect(remotePanel).toBeVisible();
    await expect(remotePanel.getByTestId('remote-resource-list').locator('li')).toHaveCount(4);
    await expect(remotePanel).toContainText('已缓存 0 / 4 张远程图片');
    await expect(remotePanel).toContainText('需要网络');

    await remotePanel.getByTestId('offline-prepare-button').click();
    await expect(
      page.locator('.dp-toast').filter({ hasText: '离线准备完成' }),
    ).toContainText('已缓存 1 张，失败 3 张');
    const okItem = remotePanel.locator(`[data-remote-url="${remote.origin}/ok.png"]`);
    await expect(okItem).toHaveAttribute('data-remote-status', 'cached');
    for (const pathName of ['/bad-type.png', '/missing.png', '/no-cors.png']) {
      await expect(
        remotePanel.locator(`[data-remote-url="${remote.origin}${pathName}"]`),
      ).toHaveAttribute('data-remote-status', 'failed');
    }
    await expect(remotePanel).toContainText('已缓存 1 / 4 张远程图片');
    await expect(remotePanel).toContainText('3 张远程图片下载失败');
    expect(new Set(remoteRequests).size).toBe(4);

    const records = await remoteCacheRecords(page);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      url: `${remote.origin}/ok.png`,
      size: coverBytes.length,
      contentType: 'image/png',
      sha256: expectedImageHash,
    });
    expect(
      crypto.createHash('sha256').update(fs.readFileSync(markdownPath)).digest('hex'),
    ).toBe(sourceHash);

    await expect(page.locator('.dp-grid-card').first().locator('img')).toHaveAttribute(
      'src',
      /^blob:/,
    );

    // Entering presentation with unresolved remote dependencies must warn;
    // the notes pane in the separate presenter window must resolve the cached
    // image from the application-local library independently.
    await page.keyboard.press('Escape');
    await expect(page.locator('.dp-settings-panel')).toHaveCount(0);
    const presentationDialogs: string[] = [];
    page.once('dialog', (dialog) => {
      presentationDialogs.push(dialog.message());
      void dialog.accept();
    });
    await page.locator('.dp-play-button').click();
    await expect(page.locator('.present-overlay')).toBeVisible();
    expect(presentationDialogs).toHaveLength(1);
    expect(presentationDialogs[0]).toContain('离线检查');
    expect(presentationDialogs[0]).toContain('未缓存远程图片：3 张');
    const presenterPromise = context.waitForEvent('page');
    await page.keyboard.press('p');
    const presenter = await presenterPromise;
    await presenter.waitForLoadState();
    await expect(presenter).toHaveTitle('Decklide 演讲者视图');
    const noteImage = presenter.locator('.presenter-notes-markdown img');
    await expect(noteImage).toHaveAttribute('src', /^blob:/);
    await expect(noteImage).toHaveJSProperty('complete', true);
    expect(
      await noteImage.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);
    await presenter.close();
    await page.keyboard.press('Escape');
    await expect(page.locator('.present-overlay')).toHaveCount(0);

    // Simulate an unavailable remote source while keeping the local app
    // available. The cache must survive reload and still render the image.
    await remote.close();
    await page.reload();
    await openRemoteFolder(page, directory);
    await expect(page.locator('.dp-grid-card').first().locator('img')).toHaveAttribute(
      'src',
      /^blob:/,
    );
    await expect(
      page.locator('.dp-grid-card').first().locator('img'),
    ).toHaveJSProperty('complete', true);
    expect(
      await page
        .locator('.dp-grid-card')
        .first()
        .locator('img')
        .evaluate((element) => (element as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);
    expect(remoteRequests.filter((url) => url.includes('/bad-type.png'))).toHaveLength(1);

    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const reloadedSettings = page.locator('.dp-settings-panel');
    const reloadedPanel = reloadedSettings.getByTestId('remote-resources-panel');
    await expect(reloadedPanel).toContainText('已缓存 1 / 4 张远程图片');
    await expect(
      reloadedPanel.locator(`[data-remote-url="${remote.origin}/ok.png"]`),
    ).toHaveAttribute('data-remote-status', 'cached');
    await expect(
      reloadedPanel.locator(`[data-remote-url="${remote.origin}/bad-type.png"]`),
    ).toHaveAttribute('data-remote-status', 'needs-network');

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '导出', exact: true }).click();
    const exportPanel = page.getByTestId('export-panel');
    await expect(exportPanel).toContainText('已缓存的 1 张远程图片会随 HTML 导出并用于 PDF');
    await expect(exportPanel).toContainText('3 个远程媒体需要网络');
    await exportPanel.getByTestId('export-offline-details').click();
    await expect(exportPanel).toContainText('查看离线依赖（1 页）');

    const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByTestId('export-html-button').click();
    const download = await downloadPromise;
    const zipPath = test.info().outputPath('remote-cache-export.zip');
    await download.saveAs(zipPath);
    const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
    const assetNames = Object.keys(archive).filter((name) =>
      name.startsWith('assets/media/remote/'),
    );
    expect(assetNames).toHaveLength(1);
    expect(strFromU8(archive['index.html'])).not.toContain('src="blob:');
    expect(strFromU8(archive['index.html'])).toContain(assetNames[0].split('/').pop() ?? 'ok.png');
    expect(strFromU8(archive['index.html'])).toContain('远程图片已拦截');
    expect(fs.statSync(zipPath).size).toBeLessThan(15 * 1024 * 1024);

    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const afterExportPanel = page.locator('.dp-settings-panel').getByTestId('remote-resources-panel');
    await afterExportPanel
      .locator(`[data-remote-url="${remote.origin}/ok.png"]`)
      .getByRole('button', { name: '移除', exact: true })
      .click();
    await expect(
      afterExportPanel.locator(`[data-remote-url="${remote.origin}/ok.png"]`),
    ).toHaveAttribute('data-remote-status', 'needs-network');
    expect(await remoteCacheRecords(page)).toHaveLength(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.dp-grid-card').first()).toContainText('远程图片已拦截');
    expect(
      crypto.createHash('sha256').update(fs.readFileSync(markdownPath)).digest('hex'),
    ).toBe(sourceHash);
  } finally {
    await remote.close().catch(() => undefined);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('automatic offline preparation discloses hosts, runs before presentation, and follows a persisted per-document override', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const remote = await startRemoteServer();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'deckup-remote-auto-'));
  const markdownPath = path.join(directory, 'auto-cache.md');
  fs.writeFileSync(
    markdownPath,
    [
      '---',
      'title: 自动离线准备验证',
      'theme: Kestrel, 1',
      '---',
      '# 自动缓存',
      '',
      `![inline alt(自动准备远程图片)](${remote.origin}/ok.png)`,
      '',
    ].join('\n'),
    'utf8',
  );
  const sourceHash = crypto.createHash('sha256').update(fs.readFileSync(markdownPath)).digest('hex');
  const remoteRequests: string[] = [];
  const dialogs: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(remote.origin)) remoteRequests.push(request.url());
  });
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });

  try {
    await page.goto('/');
    const input = page.locator('input[webkitdirectory]');
    await input.setInputFiles(directory);
    await expect(page).toHaveTitle('自动离线准备验证 — Decklide');
    await expect(page.locator('.dp-grid-card')).toHaveCount(1);
    await page.waitForTimeout(400);
    expect(remoteRequests).toEqual([]);

    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const settings = page.locator('.dp-settings-panel');
    const panel = settings.getByTestId('remote-resources-panel');
    const autoGroup = panel.getByRole('radiogroup', {
      name: '当前文档的自动离线准备设置',
    });
    await autoGroup.getByRole('radio', { name: '开启', exact: true }).click();
    await expect(autoGroup.getByRole('radio', { name: '开启', exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0]).toContain(`127.0.0.1:${new URL(remote.origin).port}`);
    expect(dialogs[0]).toContain('自动离线准备默认关闭');
    await expect(
      panel.getByRole('switch', { name: '自动离线准备（全局）' }),
    ).toHaveAttribute('aria-checked', 'false');

    await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);
    await page.locator('.dp-play-button').click();
    await expect(page.locator('.present-overlay')).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => remoteRequests.length).toBe(1);
    expect(dialogs).toHaveLength(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('.present-overlay')).toHaveCount(0);
    expect(await remoteCacheRecords(page)).toHaveLength(1);
    expect(
      crypto.createHash('sha256').update(fs.readFileSync(markdownPath)).digest('hex'),
    ).toBe(sourceHash);

    await page.reload();
    await input.setInputFiles(directory);
    await expect(page).toHaveTitle('自动离线准备验证 — Decklide');
    await expect(page.locator('.dp-grid-card')).toHaveCount(1);
    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const reloadedPanel = page
      .locator('.dp-settings-panel')
      .getByTestId('remote-resources-panel');
    await expect(
      reloadedPanel
        .getByRole('radiogroup', { name: '当前文档的自动离线准备设置' })
        .getByRole('radio', { name: '开启', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(
      reloadedPanel.getByRole('switch', { name: '自动离线准备（全局）' }),
    ).toHaveAttribute('aria-checked', 'false');
    await expect(reloadedPanel).toContainText('已缓存 1 / 1 张远程图片');

    // Removing the cached image and exporting exercises the automatic
    // preparation path for export, using the persisted per-document override.
    await reloadedPanel
      .locator(`[data-remote-url="${remote.origin}/ok.png"]`)
      .getByRole('button', { name: '移除', exact: true })
      .click();
    await expect(
      reloadedPanel.locator(`[data-remote-url="${remote.origin}/ok.png"]`),
    ).toHaveAttribute('data-remote-status', 'needs-network');
    expect(await remoteCacheRecords(page)).toHaveLength(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '导出', exact: true }).click();
    const exportPanel = page.getByTestId('export-panel');
    await expect(exportPanel).toContainText('1 个远程媒体需要网络');
    const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
    await page.getByTestId('export-html-button').click();
    const download = await downloadPromise;
    expect(await download.path()).toBeTruthy();
    await expect.poll(() => remoteRequests.length).toBe(2);
    expect(dialogs).toHaveLength(1);
    expect(await remoteCacheRecords(page)).toHaveLength(1);
    expect(
      crypto.createHash('sha256').update(fs.readFileSync(markdownPath)).digest('hex'),
    ).toBe(sourceHash);
  } finally {
    await remote.close().catch(() => undefined);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('per-document online-load override persists and does not create an offline cache entry', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const remote = await startRemoteServer();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'deckup-remote-allow-'));
  const markdownPath = path.join(directory, 'allow-online.md');
  fs.writeFileSync(
    markdownPath,
    [
      '---',
      'title: 按文档允许远程图片',
      'theme: Kestrel, 1',
      '---',
      '# 允许在线加载',
      '',
      `![inline alt(在线允许远程图片)](${remote.origin}/ok.png)`,
      '',
    ].join('\n'),
    'utf8',
  );
  const remoteRequests: string[] = [];
  const dialogs: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(remote.origin)) remoteRequests.push(request.url());
  });
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });

  try {
    await page.goto('/');
    const input = page.locator('input[webkitdirectory]');
    await input.setInputFiles(directory);
    await expect(page).toHaveTitle('按文档允许远程图片 — Decklide');
    await expect(page.locator('.dp-grid-card')).toHaveCount(1);

    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const settings = page.locator('.dp-settings-panel');
    const panel = settings.getByTestId('remote-resources-panel');
    await expect(
      panel.getByRole('switch', { name: '允许在线加载远程图片' }),
    ).toHaveAttribute('aria-checked', 'false');
    const okItem = panel.locator(`[data-remote-url="${remote.origin}/ok.png"]`);
    await expect(okItem).toContainText('需要网络（已拦截）');
    const allowGroup = panel.getByRole('radiogroup', {
      name: '当前文档的在线加载设置',
    });
    await allowGroup.getByRole('radio', { name: '开启', exact: true }).click();
    await expect(allowGroup.getByRole('radio', { name: '开启', exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect.poll(() => remoteRequests.length).toBeGreaterThanOrEqual(1);
    await expect(okItem).toContainText('已允许在线加载');
    await expect(page.locator('.dp-grid-card').first().locator('img')).toHaveAttribute(
      'src',
      `${remote.origin}/ok.png`,
    );
    await expect(
      page.locator('.dp-grid-card').first().locator('img'),
    ).toHaveJSProperty('complete', true);
    expect(await remoteCacheRecords(page)).toHaveLength(0);
    expect(dialogs).toEqual([]);

    await page.reload();
    await input.setInputFiles(directory);
    await expect(page).toHaveTitle('按文档允许远程图片 — Decklide');
    await expect(page.locator('.dp-grid-card')).toHaveCount(1);
    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const reloadedPanel = page
      .locator('.dp-settings-panel')
      .getByTestId('remote-resources-panel');
    await expect(
      reloadedPanel
        .getByRole('radiogroup', { name: '当前文档的在线加载设置' })
        .getByRole('radio', { name: '开启', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(
      reloadedPanel.getByRole('switch', { name: '允许在线加载远程图片' }),
    ).toHaveAttribute('aria-checked', 'false');
    await expect(reloadedPanel).toContainText('当前生效：允许在线加载远程图片');
    expect(await remoteCacheRecords(page)).toHaveLength(0);
  } finally {
    await remote.close().catch(() => undefined);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test.describe('quota failure', () => {
  test.use({ serviceWorkers: 'block' });

  test('reports an IndexedDB quota failure instead of claiming offline readiness', async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);
    const remote = await startRemoteServer();
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'deckup-remote-quota-'));
    const markdownPath = path.join(directory, 'quota-cache.md');
    fs.writeFileSync(
      markdownPath,
      [
        '---',
        'title: 配额失败验证',
        'theme: Kestrel, 1',
        '---',
        '# 配额失败',
        '',
        `![inline alt(超过配额的图片)](${remote.origin}/big.bmp)`,
        '',
      ].join('\n'),
      'utf8',
    );

    try {
      const baseURL =
        (test.info().project.use as { baseURL?: string }).baseURL ??
        'http://127.0.0.1:4192';
      const origin = new URL(baseURL).origin;
      const client = await context.newCDPSession(page);
      await client.send('Storage.overrideQuotaForOrigin', {
        origin,
        quotaSize: 1_000_000,
      });
      await page.goto('/');
      const input = page.locator('input[webkitdirectory]');
      await expect(input).toHaveCount(1);
      await input.setInputFiles(directory);
      await expect(page).toHaveTitle('配额失败验证 — Decklide');
      await expect(page.locator('.dp-grid-card')).toHaveCount(1);

      await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
      await page.getByRole('tab', { name: '设置', exact: true }).click();
      const panel = page
        .locator('.dp-settings-panel')
        .getByTestId('remote-resources-panel');
      await panel.getByTestId('offline-prepare-button').click();
      const item = panel.locator(`[data-remote-url="${remote.origin}/big.bmp"]`);
      await expect(item).toHaveAttribute('data-remote-status', 'failed', {
        timeout: 20_000,
      });
      await expect(item).toContainText(/资源库|配额/);
      await expect(
        page.locator('.dp-toast').filter({ hasText: '离线准备完成' }),
      ).toContainText('失败 1 张');
      expect(await remoteCacheRecords(page)).toHaveLength(0);
    } finally {
      await remote.close().catch(() => undefined);
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});

test('shows an in-progress state for the item being downloaded', async ({ page }) => {
  test.setTimeout(120_000);
  const remote = await startRemoteServer();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'deckup-remote-slow-'));
  const markdownPath = path.join(directory, 'slow-cache.md');
  fs.writeFileSync(
    markdownPath,
    [
      '---',
      'title: 下载中状态验证',
      'theme: Kestrel, 1',
      '---',
      '# 正在下载',
      '',
      `![inline alt(慢速图片)](${remote.origin}/slow.png)`,
      '',
    ].join('\n'),
    'utf8',
  );

  try {
    await page.goto('/');
    const input = page.locator('input[webkitdirectory]');
    await input.setInputFiles(directory);
    await expect(page).toHaveTitle('下载中状态验证 — Decklide');
    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const panel = page
      .locator('.dp-settings-panel')
      .getByTestId('remote-resources-panel');
    const item = panel.locator(`[data-remote-url="${remote.origin}/slow.png"]`);
    await panel.getByTestId('offline-prepare-button').click();
    await expect(item).toContainText('正在下载', { timeout: 800 });
    await expect(item).toHaveAttribute('data-remote-status', 'cached', {
      timeout: 10_000,
    });
    expect(await remoteCacheRecords(page)).toHaveLength(1);
  } finally {
    await remote.close().catch(() => undefined);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('the global online-load switch persists and changes real remote-image loading', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const remote = await startRemoteServer();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'deckup-remote-global-allow-'));
  const markdownPath = path.join(directory, 'global-allow.md');
  fs.writeFileSync(
    markdownPath,
    [
      '---',
      'title: 全局在线加载验证',
      'theme: Kestrel, 1',
      '---',
      '# 全局允许',
      '',
      `![inline alt(全局允许远程图片)](${remote.origin}/ok.png)`,
      '',
    ].join('\n'),
    'utf8',
  );
  const remoteRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(remote.origin)) remoteRequests.push(request.url());
  });

  try {
    await page.goto('/');
    const input = page.locator('input[webkitdirectory]');
    await input.setInputFiles(directory);
    await expect(page).toHaveTitle('全局在线加载验证 — Decklide');
    await expect(page.locator('.dp-grid-card')).toHaveCount(1);
    await page.waitForTimeout(300);
    expect(remoteRequests).toEqual([]);

    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const settings = page.locator('.dp-settings-panel');
    const panel = settings.getByTestId('remote-resources-panel');
    const globalSwitch = panel.getByRole('switch', { name: '允许在线加载远程图片' });
    await globalSwitch.click();
    await expect(globalSwitch).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => remoteRequests.length).toBe(1);
    await expect(panel).toContainText('当前生效：允许在线加载远程图片');
    await page.keyboard.press('Escape');
    await expect(page.locator('.dp-grid-card').first().locator('img')).toHaveAttribute(
      'src',
      `${remote.origin}/ok.png`,
    );
    expect(await remoteCacheRecords(page)).toHaveLength(0);

    await page.reload();
    await input.setInputFiles(directory);
    await expect(page).toHaveTitle('全局在线加载验证 — Decklide');
    await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
    await page.getByRole('tab', { name: '设置', exact: true }).click();
    const reloadedPanel = page
      .locator('.dp-settings-panel')
      .getByTestId('remote-resources-panel');
    const reloadedSwitch = reloadedPanel.getByRole('switch', {
      name: '允许在线加载远程图片',
    });
    await expect(reloadedSwitch).toHaveAttribute('aria-checked', 'true');
    await reloadedSwitch.click();
    await expect(reloadedSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(reloadedPanel).toContainText('当前生效：默认拦截远程图片');
    await page.keyboard.press('Escape');
    await expect(page.locator('.dp-grid-card').first()).toContainText('远程图片已拦截');
    expect(await remoteCacheRecords(page)).toHaveLength(0);
  } finally {
    await remote.close().catch(() => undefined);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
