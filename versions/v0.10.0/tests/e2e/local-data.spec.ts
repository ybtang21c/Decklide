import path from 'node:path';
import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';
import { openSample } from './helpers';

async function countRemoteCacheRecords(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open('deckup.v0.10.0.remote-resources');
        request.onerror = () => reject(request.error ?? new Error('open failed'));
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('resources')) {
            db.createObjectStore('resources', { keyPath: 'url' });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          const countRequest = db
            .transaction('resources', 'readonly')
            .objectStore('resources')
            .count();
          countRequest.onsuccess = () => {
            const value = countRequest.result;
            db.close();
            resolve(value);
          };
          countRequest.onerror = () => {
            db.close();
            reject(countRequest.error ?? new Error('count failed'));
          };
        };
      }),
  );
}

async function seedRemoteCacheRecord(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('deckup.v0.10.0.remote-resources', 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('resources')) {
            db.createObjectStore('resources', { keyPath: 'url' });
          }
        };
        request.onerror = () => reject(request.error ?? new Error('open failed'));
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('resources', 'readwrite');
          transaction.objectStore('resources').put({
            url: 'https://example.invalid/manual-cache.png',
            fileName: 'manual-cache.png',
            contentType: 'image/png',
            size: 8,
            sha256: '0'.repeat(64),
            fetchedAt: Date.now(),
            blob: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], {
              type: 'image/png',
            }),
          });
          transaction.oncomplete = () => {
            db.close();
            resolve();
          };
          transaction.onerror = () => {
            db.close();
            reject(transaction.error ?? new Error('seed failed'));
          };
        };
      }),
  );
}

async function countFontRecords(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open('deckup.v0.10.0.fonts');
        request.onerror = () => reject(request.error ?? new Error('open failed'));
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('fonts')) {
            db.close();
            resolve(0);
            return;
          }
          const countRequest = db
            .transaction('fonts', 'readonly')
            .objectStore('fonts')
            .count();
          countRequest.onsuccess = () => {
            const value = countRequest.result;
            db.close();
            resolve(value);
          };
          countRequest.onerror = () => {
            db.close();
            reject(countRequest.error ?? new Error('count failed'));
          };
        };
      }),
  );
}

test('local data clear removes themes, fonts, session keys and keeps the document open', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const fixture = path.resolve(
    process.cwd(),
    'tests/fixtures/fonts/DeckUpTestMono.woff2',
  );
  await page.addInitScript(() => {
    (
      window as unknown as {
        queryLocalFonts: () => Promise<
          Array<{ family: string; style: string; postscriptName: string }>
        >;
      }
    ).queryLocalFonts = async () => [
      {
        family: 'DeckUp System Sans',
        style: 'Regular',
        postscriptName: 'DecklideSystemSans-Regular',
      },
    ];
  });
  await openSample(page);
  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const settings = page.locator('.dp-settings-panel');
  await settings.getByRole('button', { name: '读取本机字体', exact: true }).click();
  await expect(settings).toContainText('已读取 1 个本机字体家族');
  await settings
    .getByLabel('我确认拥有使用并存储所选字体的合法权利')
    .check();
  await settings.locator('.dp-font-library input[type=file]').setInputFiles(fixture);
  await expect(
    settings.locator('.dp-font-library-item').filter({ hasText: 'DeckUpTestMono' }),
  ).toHaveCount(1);
  await page.getByRole('tab', { name: '主题', exact: true }).click();
  await page.getByRole('button', { name: '复制为自定义主题', exact: true }).click();
  await page.locator('.dp-theme-studio > label.dp-field input.dp-input').first().fill('Clear Me');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.dp-theme-library')).toContainText('1 个自定义主题');
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  await page.getByRole('switch', { name: /允许在线加载远程图片/ }).click();
  await page.evaluate(() => {
    localStorage.setItem('deckup.v0.10.0.presentation.v1', '{"probe":true}');
    localStorage.setItem('deckup.v0.10.0.presentation.command.v1', '{"probe":true}');
  });
  const before = await settings.locator('.dp-preflight-grid').first().innerText();
  expect(before).toContain('自定义主题\n1');
  expect(before).toContain('已授权本机字体家族\n1');
  expect(before).toContain('导入字体\n1');
  expect(await countFontRecords(page)).toBe(1);

  await seedRemoteCacheRecord(page);
  expect(await countRemoteCacheRecords(page)).toBe(1);

  page.once('dialog', (dialog) => dialog.accept());
  await settings.getByRole('button', { name: '清除本地应用数据', exact: true }).click();
  await expect(
    page.locator('.dp-toast').filter({ hasText: '已清除本浏览器的 Decklide 本地数据' }),
  ).toHaveCount(1);
  const after = await settings.locator('.dp-preflight-grid').first().innerText();
  expect(after).toContain('自定义主题\n0');
  expect(after).toContain('主题导入来源记录\n0');
  expect(after).toContain('已授权本机字体家族\n0');
  expect(after).toContain('导入字体\n0');
  expect(after).toContain('最近工作区\n0');
  await expect(settings.locator('.dp-font-library-item')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: /允许在线加载远程图片/ })).not.toBeChecked();
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);

  const removedKeys = await page.evaluate(() => ({
    themes: localStorage.getItem('deckup.v0.10.0.custom-themes.v1'),
    systemFonts: localStorage.getItem('deckup.v0.10.0.local-fonts.v1'),
    presentation: localStorage.getItem('deckup.v0.10.0.presentation.v1'),
    command: localStorage.getItem('deckup.v0.10.0.presentation.command.v1'),
  }));
  expect(removedKeys).toEqual({
    themes: null,
    systemFonts: null,
    presentation: null,
    command: null,
  });
  expect(await countFontRecords(page)).toBe(0);
  expect(await countRemoteCacheRecords(page)).toBe(0);
  expect(errors).toEqual([]);
});
