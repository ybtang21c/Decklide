import { expect, test } from 'playwright/test';
import { installFileDriver } from './helpers';

const deck = `title: Builds Stability
theme: Kestrel, 1
builds: all

# Builds

Intro paragraph.

- parent item

  - child item

- second item

| A | B |
|---|---|
| 1 | 2 |

Tail paragraph.

---

[.builds: notFirst]

# Not first

First content.

Second content.
`;

test('generalized builds reveal units in order without reflowing the final layout', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await installFileDriver(page, deck, 'builds.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page).toHaveTitle('Builds Stability — Decklide');
  await page.locator('.dp-grid-card').first().dblclick();
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();

  const slide = page.locator('.present-overlay .ds-slide');
  const inner = slide.locator('.ds-content-inner');
  await expect(page.locator('.present-counter')).toContainText('1 / 2 · 构建 0 / 6');

  // Layout may legitimately be re-measured once when webfonts finish loading.
  // Wait for that initial fit to settle before comparing build-step geometry.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });

  const hiddenUnits = slide.locator('[data-ds-build-step].ds-build-hidden');
  await expect(hiddenUnits).toHaveCount(6);
  await expect(slide.locator('.ds-build-hidden')).toHaveCount(6);

  const layoutBefore = await page.evaluate(() => {
    const activeSlide = document.querySelector('.present-overlay .ds-slide');
    if (!activeSlide) return null;
    const content = activeSlide.querySelector<HTMLElement>('.ds-content-inner');
    const table = activeSlide.querySelector<HTMLElement>('table');
    return {
      fontSize: content ? getComputedStyle(content).fontSize : null,
      fit: content?.style.getPropertyValue('--ds-fit') ?? null,
      table: table?.getBoundingClientRect().toJSON() ?? null,
    };
  });
  expect(layoutBefore?.fontSize).toBeTruthy();
  expect(layoutBefore?.table?.height ?? 0).toBeGreaterThan(0);

  const parent = slide.locator('li[data-ds-build-step="2"]');
  const child = slide.locator('li[data-ds-build-step="3"]');
  const second = slide.locator('li[data-ds-build-step="4"]');
  await expect(parent).toHaveClass(/ds-build-hidden/);
  await expect(child).toHaveClass(/ds-build-hidden/);
  await expect(second).toHaveClass(/ds-build-hidden/);

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('构建 1 / 6');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('构建 2 / 6');
  await expect(parent).not.toHaveClass(/ds-build-hidden/);
  await expect(page.getByText('parent item').first()).toBeVisible();
  await expect(child).toHaveClass(/ds-build-hidden/);
  await expect(second).toHaveClass(/ds-build-hidden/);

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('构建 3 / 6');
  await expect(child).not.toHaveClass(/ds-build-hidden/);
  await expect(second).toHaveClass(/ds-build-hidden/);

  for (let step = 4; step <= 6; step += 1) {
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.present-counter')).toContainText(`构建 ${step} / 6`);
  }
  await expect(slide.locator('.ds-build-hidden')).toHaveCount(0);

  const layoutAfter = await page.evaluate(() => {
    const activeSlide = document.querySelector('.present-overlay .ds-slide');
    if (!activeSlide) return null;
    const content = activeSlide.querySelector<HTMLElement>('.ds-content-inner');
    const table = activeSlide.querySelector<HTMLElement>('table');
    return {
      fontSize: content ? getComputedStyle(content).fontSize : null,
      fit: content?.style.getPropertyValue('--ds-fit') ?? null,
      table: table?.getBoundingClientRect().toJSON() ?? null,
    };
  });
  expect(layoutAfter).toEqual(layoutBefore);

  // notFirst on the next slide makes only its first build unit visible at step 0.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('2 / 2 · 构建 0 / 1');
  const nextSlide = page.locator('.present-overlay .ds-slide');
  await expect(nextSlide.locator('[data-ds-build-step="0"]')).not.toHaveClass(/ds-build-hidden/);
  await expect(nextSlide.locator('[data-ds-build-step="1"]')).toHaveClass(/ds-build-hidden/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('构建 1 / 1');
  await expect(nextSlide.locator('.ds-build-hidden')).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});
