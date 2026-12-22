import { expect, test } from 'playwright/test';
import {
  installFileDriver,
  liveState,
  setLiveReadFailure,
  updateLiveFile,
} from './helpers';

const initial = `title: Live Test
theme: Monolith, 1

# First live

- one
- two

---

# Second live

Body.
`;

const updated = `title: Live Test
theme: Quiet, 1

# First live

- one
- two

---

# Second live

Body.

---

# Third from disk

Loaded by the read-only watcher.
`;

test('read-only file handle refreshes after external saves and reports source theme changes', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installFileDriver(page, initial);
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page).toHaveTitle('Live Test — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);

  // Pick a session preview before an external source-theme change.
  await page.getByRole('button', { name: '主题', exact: true }).click();
  await page.getByRole('button', { name: '预览主题 Quarto Ivory' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('源：Monolith — Obsidian');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：Quarto — Ivory');

  // Current page is preserved when an external save adds a slide and changes theme.
  await page.locator('.dp-grid-card').first().dblclick();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('First live');
  await updateLiveFile(page, updated);
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('First live');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('源：Quiet — Paper');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：Quarto — Ivory');
  await expect(page.locator('.dp-notice-chip')).toContainText('1 条提示');

  // The source-theme change is reported while the preview is retained.
  await page.locator('.dp-notice-chip').click();
  await expect(page.locator('.dp-drawer')).toBeVisible();
  await expect(page.getByTestId('compatibility-report')).toContainText('源文件主题已从');
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-drawer')).toHaveCount(0);

  // Transient read failure keeps the last valid slide and reports the problem.
  await setLiveReadFailure(page, true);
  await expect(page.locator('.dp-notice-chip--error')).toContainText('无法读取文件');
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('First live');
  await setLiveReadFailure(page, false);
  await expect(page.locator('.dp-notice-chip--error')).toHaveCount(0);

  // Restore the source theme after the external change.
  await page.getByRole('button', { name: '主题', exact: true }).click();
  await expect(page.locator('.dp-theme-status')).toContainText('源主题：Quiet — Paper');
  await expect(page.locator('.dp-theme-status')).toContainText('正在预览：Quarto — Ivory');
  await page.getByRole('button', { name: '恢复源主题', exact: true }).click();
  await expect(page.locator('.dp-theme-preview-label')).toHaveCount(0);
  await expect(page.locator('.dp-theme-preview-chip')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-theme-tray')).toHaveCount(0);
  await expect(page.locator('.dp-notice-chip')).toHaveCount(0);

  // The app never requested write access to the read-only handle.
  expect((await liveState(page)).writes).toBe(0);
  expect(pageErrors).toEqual([]);
});
