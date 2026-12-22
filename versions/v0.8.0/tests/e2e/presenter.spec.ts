import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';
import { openSample } from './helpers';

async function revealPresentationControls(page: Page): Promise<void> {
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
}

test('presentation builds, black/pause keys, Home/End and presenter window sync', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openSample(page);

  await page.locator('.dp-grid-card').nth(13).dblclick();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('代码与分步高亮');
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(page.locator('.present-counter')).toContainText('14 / 23 · 构建 0 / 1');
  await expect(page.locator('.present-overlay .ds-code-line')).toHaveCount(4);
  await expect(page.locator('.present-overlay .ds-code-line--active')).toHaveCount(1);

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('14 / 23 · 构建 1 / 1');
  await expect(page.locator('.present-overlay .ds-code-line--active')).toHaveCount(2);
  await page.keyboard.press('Shift+Space');
  await expect(page.locator('.present-counter')).toContainText('14 / 23 · 构建 0 / 1');
  await expect(page.locator('.present-overlay .ds-code-line--active')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('14 / 23 · 构建 1 / 1');

  // Black and pause screens are built-in audience-view states.
  await page.keyboard.press('b');
  await expect(page.locator('.present-blank--black')).toHaveCount(1);
  await page.keyboard.press('b');
  await expect(page.locator('.present-blank--black')).toHaveCount(0);
  await page.keyboard.press('w');
  await expect(page.locator('.present-blank--pause')).toContainText('已暂停');
  await page.keyboard.press('w');
  await expect(page.locator('.present-blank--pause')).toHaveCount(0);

  // Presenter view shows the same build state and can drive the audience view.
  await revealPresentationControls(page);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  await expect(presenter.locator('.presenter-shell')).toBeVisible();
  await expect(presenter.locator('.presenter-file')).toContainText('第 14 / 23 页');
  await expect(presenter.locator('.presenter-timer')).toBeVisible();
  await expect(presenter.locator('.presenter-next')).toContainText('图片：位置与尺寸');
  await expect(presenter.locator('.presenter-current .ds-code-line--active')).toHaveCount(2);
  await expect(presenter.locator('.presenter-current')).toContainText('代码与分步高亮');

  await presenter.getByRole('button', { name: '下一张', exact: true }).click();
  await expect(page.locator('.present-counter')).toContainText('15 / 23');
  await expect(presenter.locator('.presenter-file')).toContainText('第 15 / 23 页');
  await expect(presenter.locator('.presenter-current')).toContainText('图片：位置与尺寸');

  await presenter.getByRole('button', { name: '上一张', exact: true }).click();
  await expect(page.locator('.present-counter')).toContainText('14 / 23 · 构建 1 / 1');
  await expect(presenter.locator('.presenter-current .ds-code-line--active')).toHaveCount(2);

  // Home/End jump between the first and last slide; notes live only in presenter view.
  await page.keyboard.press('Home');
  await expect(page.locator('.present-counter')).toContainText('1 / 23');
  await expect(page.locator('.present-overlay')).not.toContainText('中文入门示例');
  await expect(presenter.locator('.presenter-file')).toContainText('第 1 / 23 页');
  await expect(presenter.locator('.presenter-notes-markdown')).toContainText('中文入门示例');

  await page.keyboard.press('End');
  await expect(page.locator('.present-counter')).toContainText('23 / 23');
  await expect(page.locator('.present-counter')).not.toContainText('构建');
  await expect(presenter.locator('.presenter-file')).toContainText('第 23 / 23 页');
  await page.keyboard.press('Home');
  await expect(page.locator('.present-counter')).toContainText('1 / 23');

  await presenter.close();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
