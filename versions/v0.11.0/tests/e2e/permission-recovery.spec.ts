import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';

test.use({ serviceWorkers: 'block' });

interface PermissionDriverState {
  content: string;
  lastModified: number;
  permission: 'granted' | 'prompt' | 'denied';
  cancelNext: boolean;
  reads: number;
  requests: number;
}

interface PermissionDriverHandle {
  setPermission: (state: PermissionDriverState['permission']) => void;
  setCancelNext: (value: boolean) => void;
  setContent: (content: string) => void;
  snapshot: () => PermissionDriverState;
}

interface PermissionDriverWindow extends Window {
  __permissionDriver?: PermissionDriverHandle;
}

async function installMutableFileDriver(
  page: Page,
  content: string,
  fileName = 'permission.md',
): Promise<void> {
  await page.addInitScript(
    ({ initialContent, name }: { initialContent: string; name: string }) => {
      const state: PermissionDriverState = {
        content: initialContent,
        lastModified: 1700000000000,
        permission: 'granted',
        cancelNext: false,
        reads: 0,
        requests: 0,
      };
      const handle = {
        kind: 'file' as const,
        name,
        async getFile() {
          state.reads += 1;
          if (state.permission !== 'granted') {
            throw new DOMException('permission required', 'NotAllowedError');
          }
          return new File([state.content], name, {
            type: 'text/markdown',
            lastModified: state.lastModified,
          });
        },
        async queryPermission() {
          return state.permission;
        },
        async requestPermission() {
          state.requests += 1;
          if (state.cancelNext) {
            state.cancelNext = false;
            throw new DOMException('canceled', 'AbortError');
          }
          if (state.permission === 'denied') return 'denied';
          state.permission = 'granted';
          return 'granted';
        },
        async createWritable() {
          throw new Error('Decklide must never request write access.');
        },
      };
      (window as unknown as PermissionDriverWindow).__permissionDriver = {
        setPermission(value) {
          state.permission = value;
        },
        setCancelNext(value) {
          state.cancelNext = value;
        },
        setContent(value) {
          state.content = value;
          state.lastModified += 2000;
        },
        snapshot() {
          return { ...state };
        },
      };
      (
        window as unknown as {
          showOpenFilePicker: () => Promise<Array<typeof handle>>;
        }
      ).showOpenFilePicker = async () => [handle];
    },
    { initialContent: content, name: fileName },
  );
}

async function installMutableWorkspaceDriver(page: Page, content: string): Promise<void> {
  await page.addInitScript(({ initialContent }: { initialContent: string }) => {
    const state = {
      content: initialContent,
      lastModified: 1700000000000,
      filePermission: 'granted' as 'granted' | 'prompt' | 'denied',
      dirPermission: 'granted' as 'granted' | 'prompt' | 'denied',
      fileRequests: 0,
      dirRequests: 0,
      reads: 0,
    };
    const fileHandle = {
      kind: 'file' as const,
      name: 'workspace.md',
      async getFile() {
        state.reads += 1;
        if (state.filePermission !== 'granted') {
          throw new DOMException('permission required', 'NotAllowedError');
        }
        return new File([state.content], 'workspace.md', {
          type: 'text/markdown',
          lastModified: state.lastModified,
        });
      },
      async queryPermission() {
        return state.filePermission;
      },
      async requestPermission() {
        state.fileRequests += 1;
        if (state.filePermission === 'denied') return 'denied';
        state.filePermission = 'granted';
        return 'granted';
      },
      async createWritable() {
        throw new Error('Decklide must never request write access.');
      },
    };
    const dirHandle = {
      kind: 'directory' as const,
      name: 'permission-workspace',
      async *values() {
        yield fileHandle;
      },
      async queryPermission() {
        return state.dirPermission;
      },
      async requestPermission() {
        state.dirRequests += 1;
        if (state.dirPermission === 'denied') return 'denied';
        state.dirPermission = 'granted';
        return 'granted';
      },
    };
    const target = window as unknown as {
      __permissionDriver?: {
        setPermissions: (
          file: 'granted' | 'prompt' | 'denied',
          directory: 'granted' | 'prompt' | 'denied',
        ) => void;
        setContent: (value: string) => void;
        snapshot: () => typeof state;
      };
      showDirectoryPicker: () => Promise<typeof dirHandle>;
    };
    target.__permissionDriver = {
      setPermissions(file, directory) {
        state.filePermission = file;
        state.dirPermission = directory;
      },
      setContent(value) {
        state.content = value;
        state.lastModified += 2000;
      },
      snapshot() {
        return { ...state };
      },
    };
    target.showDirectoryPicker = async () => dirHandle;
  }, { initialContent: content });
}

const fileDeck = `---
title: 权限恢复
theme: Kestrel, 1
---

# 权限恢复

原始内容。
`;

const updatedFileDeck = `---
title: 权限恢复
theme: Kestrel, 1
---

# 权限恢复

重新授权后的内容。
`;

test('a lost source permission preserves the last slide, exposes reauthorization, and never retries silently', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installMutableFileDriver(page, fileDeck);
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page).toHaveTitle('权限恢复 — Decklide');
  await expect(page.locator('.dp-grid-card .ds-slide')).toHaveAttribute(
    'data-slide-ready',
    'true',
  );
  await expect(page.locator('.dp-grid-card .ds-slide')).toContainText('原始内容');

  // Wait for the initial watch poll to establish its metadata baseline.
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          (window as unknown as PermissionDriverWindow).__permissionDriver?.snapshot()
            .reads ?? 0,
      ),
    )
    .toBeGreaterThanOrEqual(2);

  await page.evaluate(() => {
    (window as unknown as PermissionDriverWindow).__permissionDriver?.setPermission(
      'prompt',
    );
  });
  const topbarReauthorize = page
    .locator('.dp-topbar')
    .getByRole('button', { name: '重新授权', exact: true });
  await expect(topbarReauthorize).toBeVisible();
  await expect(
    page.locator('.dp-topbar .dp-notice-chip').filter({ hasText: '读取权限已丢失' }),
  ).toHaveCount(1);
  await expect(page.locator('.dp-grid-card .ds-slide')).toContainText('原始内容');

  // The poller stopped. Repeatedly advancing time must not cause new reads or
  // permission requests while the user has not authorized anything.
  await page.waitForTimeout(700);
  const stopped = await page.evaluate(
    () =>
      (window as unknown as PermissionDriverWindow).__permissionDriver?.snapshot(),
  );
  expect(stopped?.requests).toBe(0);
  await page.waitForTimeout(900);
  const stillStopped = await page.evaluate(
    () =>
      (window as unknown as PermissionDriverWindow).__permissionDriver?.snapshot(),
  );
  expect(stillStopped?.reads).toBe(stopped?.reads);

  await page.evaluate((nextContent) => {
    const driver = (window as unknown as PermissionDriverWindow).__permissionDriver;
    driver?.setContent(nextContent);
    driver?.setCancelNext(true);
  }, updatedFileDeck);
  await topbarReauthorize.click();
  await expect(
    page.locator('.dp-toast').filter({ hasText: '重新载入失败：未完成读取授权。' }),
  ).toHaveCount(1);
  await expect(topbarReauthorize).toBeVisible();

  await page.evaluate(() => {
    (window as unknown as PermissionDriverWindow).__permissionDriver?.setCancelNext(
      false,
    );
  });
  await topbarReauthorize.click();
  await expect(
    page.locator('.dp-toast').filter({ hasText: '已重新载入文件。' }),
  ).toHaveCount(1);
  await expect(page.locator('.dp-grid-card .ds-slide')).toContainText(
    '重新授权后的内容',
  );
  await expect(topbarReauthorize).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as PermissionDriverWindow).__permissionDriver?.snapshot()
          .requests,
    ),
  ).toBe(2);
  expect(pageErrors).toEqual([]);
});

test('a lost workspace permission reauthorizes both folder and active file without losing the view', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installMutableWorkspaceDriver(page, fileDeck);
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件夹', exact: true }).click();
  await expect(page).toHaveTitle('权限恢复 — Decklide');
  await expect(page.locator('.dp-grid-card .ds-slide')).toHaveAttribute(
    'data-slide-ready',
    'true',
  );
  await expect(page.locator('.dp-grid-card .ds-slide')).toContainText('原始内容');

  await page.evaluate(() => {
    const driver = (
      window as unknown as {
        __permissionDriver: {
          setPermissions: (
            file: 'granted' | 'prompt' | 'denied',
            directory: 'granted' | 'prompt' | 'denied',
          ) => void;
        };
      }
    ).__permissionDriver;
    driver.setPermissions('prompt', 'prompt');
  });
  const topbarReauthorize = page
    .locator('.dp-topbar')
    .getByRole('button', { name: '重新授权', exact: true });
  await expect(topbarReauthorize).toBeVisible();
  await expect(page.locator('.dp-grid-card .ds-slide')).toContainText('原始内容');
  const before = await page.evaluate(() =>
    (
      window as unknown as {
        __permissionDriver: {
          snapshot: () => { fileRequests: number; dirRequests: number };
        };
      }
    ).__permissionDriver.snapshot(),
  );
  expect(before.fileRequests + before.dirRequests).toBe(0);

  await page.evaluate(() => {
    (
      window as unknown as {
        __permissionDriver: { setContent: (value: string) => void };
      }
    ).__permissionDriver.setContent('重新授权后的工作区内容。');
  });
  await topbarReauthorize.click();
  await expect(
    page.locator('.dp-toast').filter({ hasText: '已重新载入文件。' }),
  ).toHaveCount(1);
  await expect(page.locator('.dp-grid-card .ds-slide')).toContainText(
    '重新授权后的工作区内容',
  );
  const snapshot = await page.evaluate(
    () =>
      (
        window as unknown as {
          __permissionDriver: {
            snapshot: () => {
              fileRequests: number;
              dirRequests: number;
              filePermission: string;
              dirPermission: string;
            };
          };
        }
      ).__permissionDriver.snapshot(),
  );
  expect(snapshot.fileRequests).toBeGreaterThanOrEqual(1);
  expect(snapshot.dirRequests).toBeGreaterThanOrEqual(1);
  expect(snapshot.filePermission).toBe('granted');
  expect(snapshot.dirPermission).toBe('granted');
  expect(pageErrors).toEqual([]);
});

async function installPersistedWorkspaceDriver(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const content = `---
title: Reauth Workspace
theme: Kestrel, 1
---

# Reauth Workspace

已保存的最近工作区。
`;
    const seed = (async () => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('recent-reauth-workspace', {
        create: true,
      });
      const file = await dir.getFileHandle('demo.md', { create: true });
      const writable = await file.createWritable();
      await writable.write(content);
      await writable.close();
      return dir;
    })();
    (
      window as unknown as {
        showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker = async () => seed;
  });
}

test('a persisted recent workspace exposes reauthorization and cancels without silence', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installPersistedWorkspaceDriver(page);
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件夹', exact: true }).click();
  await expect(page).toHaveTitle('Reauth Workspace — Decklide');

  // Install a simulated permission revocation for the directory handle that
  // survives a reload through IndexedDB. The OPFS file handle remains readable;
  // only the app-facing permission status is changed.
  await page.addInitScript(() => {
    const state = {
      directory: 'prompt' as 'prompt' | 'granted',
      cancelNext: false,
      directoryRequests: 0,
    };
    const target = window as unknown as {
      __fsPermissionState?: typeof state;
    };
    target.__fsPermissionState = state;
    type QueryResult = 'granted' | 'prompt' | 'denied';
    interface PermissionMethods {
      queryPermission?: (descriptor?: {
        mode: 'read';
      }) => Promise<QueryResult>;
      requestPermission?: (descriptor?: {
        mode: 'read';
      }) => Promise<QueryResult>;
    }
    const proto = FileSystemHandle.prototype as unknown as PermissionMethods;
    proto.queryPermission = function queryPermission(this: FileSystemHandle) {
      return Promise.resolve(
        this.kind === 'directory' ? state.directory : 'granted',
      );
    };
    proto.requestPermission = function requestPermission(this: FileSystemHandle) {
      if (this.kind === 'directory') {
        state.directoryRequests += 1;
        if (state.cancelNext) {
          state.cancelNext = false;
          return Promise.reject(new DOMException('canceled', 'AbortError'));
        }
        state.directory = 'granted';
      }
      return Promise.resolve('granted');
    };
  });
  await page.reload();
  await expect(page.locator('.dp-recent-workspaces')).toBeVisible();
  const recentItem = page.locator('.dp-recent-workspaces .dp-recent-item').first();
  await expect(recentItem).toContainText('recent-reauth-workspace');
  const reauthorize = recentItem.locator('.dp-recent-reauth');
  await expect(reauthorize).toBeVisible();

  await page.evaluate(() => {
    const state = (
      window as unknown as {
        __fsPermissionState: { cancelNext: boolean };
      }
    ).__fsPermissionState;
    state.cancelNext = true;
  });
  await reauthorize.click();
  await expect(
    page.locator('.dp-toast').filter({
      hasText: '无法打开最近工作区：未完成重新授权或已取消。',
    }),
  ).toHaveCount(1);
  await expect(reauthorize).toBeVisible();

  await reauthorize.click();
  await expect(page).toHaveTitle('Reauth Workspace — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(1);
  expect(
    await page.evaluate(
      () =>
        (
          window as unknown as {
            __fsPermissionState: { directoryRequests: number };
          }
        ).__fsPermissionState.directoryRequests,
    ),
  ).toBe(2);
  expect(pageErrors).toEqual([]);
});
