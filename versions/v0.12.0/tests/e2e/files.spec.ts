import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'playwright/test';
import {
  imageFixturePaths,
  imageFixtureRoot,
  installFileDriver,
  openFixtureFolderViaInput,
  updateLiveFile,
} from './helpers';

function hashFixtureFiles(): Record<string, string> {
  return Object.fromEntries(
    imageFixturePaths.map((relative) => [
      relative,
      crypto
        .createHash('sha256')
        .update(fs.readFileSync(path.join(imageFixtureRoot, relative)))
        .digest('hex'),
    ]),
  );
}

test('folder fallback keeps relative media working and source bytes unchanged', async ({
  page,
}) => {
  const before = hashFixtureFiles();
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await openFixtureFolderViaInput(page);
  await expect(page.locator('.dp-card-badge--hidden')).toHaveCount(1);
  await expect(page.locator('.dp-notice-chip--warning')).toContainText('自动刷新不可用');
  await expect(page.locator('.dp-card-badge--hidden').first()).toContainText('隐藏');

  const firstCardImages = page.locator('.dp-grid-card').first().locator('img');
  await expect(firstCardImages).toHaveCount(2);
  for (const image of await firstCardImages.all()) {
    await expect(image).toHaveJSProperty('complete', true);
    expect(await image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await expect(page.locator('.dp-grid-card').nth(5)).toContainText('远程图片已拦截');

  // Preview and presentation do not mutate the selected source folder.
  await page.getByRole('button', { name: '主题', exact: true }).click();
  await page.getByRole('button', { name: '预览主题 Kestrel Cobalt' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：Kestrel — Cobalt');
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('离线检查');
    void dialog.accept();
  });
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);

  expect(hashFixtureFiles()).toEqual(before);
  expect(pageErrors).toEqual([]);
});

test('dropping a Markdown file opens it through the static fallback', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.dp-app')).toBeVisible();
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File(['# Dropped file\n\nBody from drop.\n'], 'dropped.md', {
        type: 'text/markdown',
      }),
    );
    document
      .querySelector('.dp-app')
      ?.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
        }),
      );
  });
  await expect(page).toHaveTitle('dropped.md — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(1);
  await expect(page.locator('.dp-single-viewport')).toHaveCount(0);
  await expect(page.locator('.dp-notice-chip--warning')).toContainText('自动刷新不可用');
});

test('folder picker handle opens and its read-only watcher refreshes', async ({ page }) => {
  const initial = `title: Folder live
theme: Kestrel, 1

# Folder first

Body.
`;
  await installFileDriver(page, initial, 'folder-live.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件夹', exact: true }).click();
  await expect(page).toHaveTitle('Folder live — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(1);
  await expect(page.locator('.dp-notice-chip--warning')).toHaveCount(0);

  await updateLiveFile(
    page,
    `${initial}
---

# Folder second

Added from disk.
`,
  );
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);
});
