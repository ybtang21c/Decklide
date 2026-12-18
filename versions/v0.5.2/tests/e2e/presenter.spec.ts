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

  await page.locator('.dp-grid-card').nth(4).dblclick();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('代码只读');
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(page.locator('.present-counter')).toContainText('5 / 8 · 构建 0 / 1');
  await expect(page.locator('.present-overlay .ds-code-line')).toHaveCount(5);
  await expect(page.locator('.present-overlay .ds-code-line--active')).toHaveCount(2);

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('5 / 8 · 构建 1 / 1');
  await expect(page.locator('.present-overlay .ds-code-line--active')).toHaveCount(1);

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
  await expect(presenter.locator('.presenter-file')).toContainText('第 5 / 8 页');
  await expect(presenter.locator('.presenter-timer')).toBeVisible();
  await expect(presenter.locator('.presenter-next')).toContainText('六套原创主题');
  await expect(presenter.locator('.presenter-current .ds-code-line--active')).toHaveCount(1);
  await expect(presenter.locator('.presenter-current')).toContainText('代码只读');

  await presenter.getByRole('button', { name: '下一张', exact: true }).click();
  await expect(page.locator('.present-counter')).toContainText('6 / 8');
  await expect(presenter.locator('.presenter-file')).toContainText('第 6 / 8 页');
  await expect(presenter.locator('.presenter-current')).toContainText('六套原创主题');

  await presenter.getByRole('button', { name: '上一张', exact: true }).click();
  await expect(page.locator('.present-counter')).toContainText('5 / 8 · 构建 1 / 1');
  await expect(presenter.locator('.presenter-current .ds-code-line--active')).toHaveCount(1);

  // Home/End jump with a legal build state; notes live only in presenter view.
  await page.keyboard.press('Home');
  await expect(page.locator('.present-counter')).toContainText('1 / 8');
  await expect(page.locator('.present-overlay')).not.toContainText('你正在查看内置示例');
  await expect(presenter.locator('.presenter-file')).toContainText('第 1 / 8 页');
  await expect(presenter.locator('.presenter-notes-markdown')).toContainText(
    '你正在查看内置示例',
  );

  await page.keyboard.press('End');
  await expect(page.locator('.present-counter')).toContainText('8 / 8 · 构建 3 / 3');
  await expect(presenter.locator('.presenter-file')).toContainText('第 8 / 8 页');
  await page.keyboard.press('Shift+Space');
  await expect(page.locator('.present-counter')).toContainText('8 / 8 · 构建 2 / 3');
  await page.keyboard.press('Home');
  await expect(page.locator('.present-counter')).toContainText('1 / 8');

  await presenter.close();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
