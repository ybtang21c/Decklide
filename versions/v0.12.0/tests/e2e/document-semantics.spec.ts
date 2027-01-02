import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { installFileDriver } from './helpers';

const deck = `title: Anchor Lab
theme: Kestrel, 1

# First

<a name="first"></a>

Second: [jump](#second) · footnote[^shared].

Safe raw HTML: <span style="color: #B42318">red</span>, H<sub>2</sub>O, x<sup>2</sup>.

<script>window.__deckXss = true</script>

---

# Second

<a name="second"></a>

Back to [first](#first).

[^shared]: Shared footnote text.
`;

test('cross-slide anchors and footnotes work in grid, single and presenter views', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installFileDriver(page, deck, 'anchors.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);

  const firstCard = page.locator('.dp-grid-card').nth(0);
  await expect(
    firstCard.locator('a.ds-anchor-link[data-ds-anchor-id]'),
  ).toHaveAttribute('data-ds-anchor-id', 'second');
  await expect(
    firstCard.locator('a.ds-anchor-link[data-ds-anchor-id]'),
  ).not.toHaveAttribute('data-ds-anchor-target');
  await expect(firstCard.locator('.footnotes')).toContainText('Shared footnote text.');
  await expect(firstCard.locator('span[style*="color"]')).toContainText('red');
  expect(await page.evaluate(() => (window as { __deckXss?: boolean }).__deckXss)).toBeUndefined();

  await firstCard.locator('a.ds-anchor-link[data-ds-anchor-id]').click();
  await expect(page.locator('.dp-grid-card.is-selected')).toHaveAttribute(
    'data-slide-index',
    '1',
  );
  await expect(page.locator('.dp-single-viewport')).toHaveCount(0);

  await firstCard.dblclick();
  await expect(page.locator('.dp-single-viewport')).toBeVisible();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('First');
  await page.locator('.dp-single-viewport a.ds-anchor-link[data-ds-anchor-id]').click();
  await expect(page.locator('.dp-single-viewport .ds-slide')).toContainText('Second');

  await page.locator('.dp-slide-nav--left').click();
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.locator('.present-overlay a.ds-anchor-link[data-ds-anchor-id]').click();
  await expect(page.locator('.present-overlay .ds-slide')).toContainText('Second');
  expect(errors).toEqual([]);
});

test('presenter window anchor links drive the audience view', async ({ page, context }) => {
  await installFileDriver(page, deck, 'presenter-anchors.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await expect(page.locator('.dp-grid-card')).toHaveCount(2);
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  await expect(presenter.locator('.presenter-current')).toContainText('First');
  await presenter.locator('.presenter-current a.ds-anchor-link[data-ds-anchor-id]').click();
  await expect(page.locator('.present-counter')).toContainText('2 / 2');
  await expect(presenter.locator('.presenter-current')).toContainText('Second');
  await presenter.close();
  await page.keyboard.press('Escape');
});

test('exported HTML player supports anchor jumps and document footnotes', async ({
  page,
  context,
}) => {
  await installFileDriver(page, deck, 'anchor-export.md');
  await page.goto('/');
  await page.getByRole('button', { name: '打开文件', exact: true }).click();
  await page.getByRole('button', { name: '导出', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-html-button').click();
  const download = await downloadPromise;
  const zipPath = test.info().outputPath('anchor-export.zip');
  await download.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  expect(strFromU8(archive['README.txt'])).toContain('文档内锚点链接');
  const root = test.info().outputPath('player');
  fs.mkdirSync(root, { recursive: true });
  for (const [name, bytes] of Object.entries(archive)) {
    if (name.endsWith('/')) continue;
    const target = path.join(root, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  }
  await context.setOffline(true);
  const player = await context.newPage();
  const errors: string[] = [];
  player.on('pageerror', (error) => errors.push(error.message));
  await player.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await expect(player.locator('.export-counter')).toHaveText('1 / 2');
  await expect(
    player.locator('.export-slide.is-active .footnotes'),
  ).toContainText('Shared footnote text.');
  await player
    .locator('.export-slide.is-active a.ds-anchor-link[data-ds-anchor-id]')
    .click();
  await expect(player.locator('.export-counter')).toHaveText('2 / 2');
  await player
    .locator('.export-slide.is-active a.ds-anchor-link[data-ds-anchor-id]')
    .click();
  await expect(player.locator('.export-counter')).toHaveText('1 / 2');
  expect(errors).toEqual([]);
});
