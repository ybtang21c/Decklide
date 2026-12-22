import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';

interface WorkspaceDriverOptions {
  mode?: 'workspace' | 'nested-only';
}

async function installWorkspaceDriver(
  page: Page,
  options: WorkspaceDriverOptions = {},
): Promise<void> {
  await page.addInitScript(({ mode }) => {
    const alpha = `title: Alpha
theme: Kestrel, 1

# Alpha

![inline alt(Shared image)](media/shared.svg)

- first
- second
`;
    const beta = `title: Beta
theme: Kestrel, 1

# Beta

![inline alt(Shared image)](media/shared.svg)

Body.
`;
    const gamma = `# Gamma

Nested document.
`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#2d6a4f"/></svg>`;

    async function ensureFiles(): Promise<{
      dir: FileSystemDirectoryHandle;
      alphaHandle: FileSystemFileHandle | null;
    }> {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(
        mode === 'nested-only' ? 'nested-only' : 'workspace-demo',
        { create: true },
      );
      async function write(
        target: FileSystemDirectoryHandle,
        name: string,
        content: string,
      ): Promise<FileSystemFileHandle> {
        const handle = await target.getFileHandle(name, { create: true });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        return handle;
      }
      if (mode === 'nested-only') {
        const notes = await dir.getDirectoryHandle('notes', { create: true });
        await write(notes, 'gamma.md', gamma);
        return { dir, alphaHandle: null };
      }
      await write(dir, 'alpha.md', alpha);
      const betaHandle = await write(dir, 'beta.md', beta);
      void betaHandle;
      const media = await dir.getDirectoryHandle('media', { create: true });
      await write(media, 'shared.svg', svg);
      const notes = await dir.getDirectoryHandle('notes', { create: true });
      await write(notes, 'gamma.md', gamma);
      const alphaHandle = await dir.getFileHandle('alpha.md');
      return { dir, alphaHandle };
    }

    let seed: Promise<{ dir: FileSystemDirectoryHandle; alphaHandle: FileSystemFileHandle | null }> | null =
      null;
    const getSeed = (): Promise<{
      dir: FileSystemDirectoryHandle;
      alphaHandle: FileSystemFileHandle | null;
    }> => {
      if (!seed) seed = ensureFiles();
      return seed;
    };

    (
      window as unknown as {
        showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker = async () => (await getSeed()).dir;

    (
      window as unknown as {
        showOpenFilePicker: () => Promise<FileSystemFileHandle[]>;
      }
    ).showOpenFilePicker = async () => {
      const { alphaHandle } = await getSeed();
      if (!alphaHandle) {
        return [(await (await getSeed()).dir.getFileHandle('alpha.md'))];
      }
      return [alphaHandle];
    };
  }, { mode: options.mode ?? 'workspace' });
}

test('folder workspace lists only top-level Markdown, switches docs and restores the last doc', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installWorkspaceDriver(page);
  await page.goto('/');

  await page.getByRole('button', { name: '打开文件夹', exact: true }).click();
  const modal = page.locator('.ds-workspace-modal');
  await expect(modal).toBeVisible();
  await expect(modal.locator('.ds-workspace-doc')).toHaveCount(2);
  await expect(modal).toContainText('alpha.md');
  await expect(modal).toContainText('beta.md');
  await expect(modal).not.toContainText('gamma.md');
  await modal.getByRole('button', { name: /alpha\.md/ }).click();
  await expect(page).toHaveTitle('Alpha — Decklide');

  const image = page.locator('.dp-grid-card').first().locator('.ds-media img');
  await expect(image).toHaveCount(1);
  await expect
    .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  // A session theme preview survives changing the active workspace document.
  await page.getByRole('button', { name: '主题', exact: true }).click();
  await page.getByRole('button', { name: '预览主题 Kestrel Cobalt' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：Kestrel — Cobalt');

  await page.getByRole('button', { name: '文档菜单', exact: true }).click();
  const fileMenu = page.getByRole('menu', { name: '文档菜单' });
  await expect(fileMenu).toContainText('当前工作区');
  await fileMenu.getByRole('menuitem', { name: /beta\.md/ }).click();
  await expect(page).toHaveTitle('Beta — Decklide');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：Kestrel — Cobalt');
  await expect(page.locator('.dp-toast').filter({ hasText: '已切换到：beta.md' })).toHaveCount(1);

  // The last active top-level document is remembered and restored on return.
  await page.reload();
  await expect(page.locator('.dp-recent-workspaces')).toBeVisible();
  const recent = page.locator('.dp-recent-workspaces .dp-recent-main').first();
  await expect(recent).toContainText('workspace-demo');
  await expect(recent).toContainText('beta.md');
  await recent.click();
  await expect(page).toHaveTitle('Beta — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(1);

  // Clearing app data removes the recent-workspace record but not the open
  // workspace or its files.
  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const settings = page.locator('.dp-settings-panel');
  await expect(
    settings
      .locator('.dp-preflight-grid')
      .first()
      .locator('div')
      .filter({ hasText: '最近工作区' })
      .locator('dd'),
  ).toHaveText('1');
  page.once('dialog', (dialog) => dialog.accept());
  await settings.getByRole('button', { name: '清除本地应用数据', exact: true }).click();
  await expect(
    page.locator('.dp-toast').filter({ hasText: '已清除本浏览器的 Decklide 本地数据' }),
  ).toHaveCount(1);
  await expect(page).toHaveTitle('Beta — Decklide');

  await page.reload();
  await expect(page.locator('.dp-recent-workspaces')).toHaveCount(0);
  await context.setOffline(false);
  expect(pageErrors).toEqual([]);
});

test('a folder with only nested Markdown is rejected with a top-level explanation', async ({
  page,
}) => {
  await installWorkspaceDriver(page, { mode: 'nested-only' });
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件夹', exact: true }).click();
  await expect(page.locator('.ds-workspace-modal')).toHaveCount(0);
  await expect(page.locator('.dp-toast')).toContainText('工作区只列出顶层 Markdown');
});

test('a single file can explicitly associate its containing folder', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installWorkspaceDriver(page);
  await page.goto('/');

  await page.getByRole('button', { name: '打开文件', exact: true }).first().click();
  await expect(page).toHaveTitle('Alpha — Decklide');
  const associate = page.locator('.dp-notice-chip--action');
  await expect(associate).toContainText('选择所在文件夹');
  await expect(page.locator('.dp-grid-card').first().locator('.ds-media-placeholder')).toHaveCount(1);

  await associate.click();
  await expect(page.locator('.ds-workspace-modal')).toHaveCount(0);
  const image = page.locator('.dp-grid-card').first().locator('.ds-media img');
  await expect(image).toHaveCount(1);
  await expect
    .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);

  await page.getByRole('button', { name: '文档菜单', exact: true }).click();
  const fileMenu = page.getByRole('menu', { name: '文档菜单' });
  await expect(fileMenu.getByRole('menuitem', { name: /beta\.md/ })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
