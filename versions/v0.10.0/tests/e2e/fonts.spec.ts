import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'playwright/test';
import { installFileDriver, openSample } from './helpers';

const inlineFontDeck = `title: Inline Fonts
theme: Kestrel, 1

# Inline Fonts

Normal body.

[System inline]{font="DeckUp System Sans"}

[Imported inline]{font="DeckUpTestMono"}

::: center font="DeckUp System Sans"
Block system.
:::
`;

test('local system fonts require authorization; imported fonts are stored, used, and fall back with a report', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const fontFixture = path.resolve(
    process.cwd(),
    'tests/fixtures/fonts/DeckUpTestMono.woff2',
  );
  expect(fs.existsSync(fontFixture)).toBe(true);

  await page.addInitScript(() => {
    const state = { queries: 0 };
    (window as unknown as { __localFontQueries: number }).__localFontQueries = 0;
    (
      window as unknown as {
        queryLocalFonts: () => Promise<
          Array<{ family: string; style: string; postscriptName: string }>
        >;
      }
    ).queryLocalFonts = async () => {
      state.queries += 1;
      (
        window as unknown as { __localFontQueries: number }
      ).__localFontQueries = state.queries;
      return [
        {
          family: 'DeckUp System Sans',
          style: 'Regular',
          postscriptName: 'DecklideSystemSans-Regular',
        },
        {
          family: 'DeckUp System Mono',
          style: 'Regular',
          postscriptName: 'DecklideSystemMono-Regular',
        },
      ];
    };
  });

  await installFileDriver(page, inlineFontDeck, 'inline-fonts.md');
  await openSample(page);
  expect(await page.evaluate(() => (window as unknown as { __localFontQueries: number }).__localFontQueries)).toBe(0);

  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const settings = page.locator('.dp-settings-panel');
  await expect(settings).toContainText('本机与导入字体');
  await settings.getByRole('button', { name: '读取本机字体', exact: true }).click();
  await expect(settings).toContainText('已读取 2 个本机字体家族');
  await expect(settings.locator('.dp-font-library-list').first()).toContainText(
    'DeckUp System Sans',
  );
  expect(await page.evaluate(() => (window as unknown as { __localFontQueries: number }).__localFontQueries)).toBe(1);

  await settings
    .getByLabel('我确认拥有使用并存储所选字体的合法权利')
    .check();
  await settings.locator('.dp-font-library input[type=file]').setInputFiles(fontFixture);
  await expect(settings.locator('.dp-font-library-item').filter({ hasText: 'DeckUpTestMono' })).toHaveCount(1);

  await page.getByRole('tab', { name: '主题', exact: true }).click();
  await page.getByRole('button', { name: '复制为自定义主题', exact: true }).click();
  const nameInput = page.locator('.dp-theme-studio > label.dp-field input.dp-input').first();
  await nameInput.fill('E2E 字体主题');
  await page.locator('.dp-style-tabs').getByRole('tab', { name: '字体', exact: true }).click();

  const bodyRole = page.locator('[data-font-role="body"]');
  await bodyRole.locator('select').nth(1).selectOption('system:DeckUp System Sans');
  const codeRole = page.locator('[data-font-role="code"]');
  const codeSelect = codeRole.locator('select').nth(1);
  const importedValue = await codeSelect.evaluate((element) => {
    const select = element as HTMLSelectElement;
    return Array.from(select.options).find((option) =>
      option.textContent?.includes('DeckUpTestMono'),
    )?.value;
  });
  expect(importedValue).toContain('library:');
  await codeSelect.selectOption(importedValue ?? '');

  await expect(page.locator('.dp-grid-card .ds-slide').first()).toHaveAttribute(
    'style',
    /DeckUp System Sans/,
  );
  await expect(page.locator('.dp-grid-card .ds-slide').first()).toHaveAttribute(
    'style',
    /DeckUpLibrary_/,
  );
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.dp-theme-library')).toContainText('1 个自定义主题');

  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('deckup.v0.10.0.custom-themes.v1');
    return raw ? JSON.parse(raw) : null;
  });
  const custom = saved.themes.find(
    (theme: { name: string }) => theme.name === 'E2E 字体主题',
  );
  expect(custom.schemaVersion).toBe(2);
  expect(custom.localFonts.body).toMatchObject({
    source: 'system',
    family: 'DeckUp System Sans',
  });
  expect(custom.localFonts.code.source).toBe('library');
  expect(custom.fonts.body).toBeTruthy();
  expect(JSON.stringify(custom)).not.toContain('ArrayBuffer');
  expect(JSON.stringify(custom)).not.toContain('fontData');

  // Block and inline font tokens resolve through the same local/imported
  // registry, with the built-in theme stack retained as their fallback.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '文档菜单', exact: true }).click();
  await page
    .getByRole('menuitem', { name: '打开 Markdown 文件…', exact: true })
    .click();
  await expect(page).toHaveTitle('Inline Fonts — Decklide');
  const inlineSlide = page.locator('.dp-grid-card').first();
  await expect(
    inlineSlide.locator('span[style]').filter({ hasText: 'System inline' }),
  ).toHaveAttribute('style', /DeckUp System Sans/);
  await expect(
    inlineSlide.locator('span[style]').filter({ hasText: 'Imported inline' }),
  ).toHaveAttribute('style', /DeckUpLibrary_/);
  await expect(inlineSlide.locator('.ds-style-block')).toHaveAttribute(
    'style',
    /DeckUp System Sans/,
  );

  // After a reload the imported font library survives, but the cached system
  // authorization is gone. The theme must still open and report the fallback.
  await page.evaluate(() => {
    localStorage.removeItem('deckup.v0.10.0.local-fonts.v1');
  });
  await page.reload();
  await expect(page.locator('.dp-empty-state')).toBeVisible();
  await page.getByRole('button', { name: '内置示例', exact: true }).click();
  await expect(page).toHaveTitle('Decklide 快速开始 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(23);
  expect(await page.evaluate(() => (window as unknown as { __localFontQueries: number }).__localFontQueries)).toBe(0);
  await page.getByRole('button', { name: '主题', exact: true }).click();
  await page.locator('.dp-theme-custom-card').filter({ hasText: 'E2E 字体主题' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：E2E 字体主题');

  await page.locator('.dp-notice-chip').filter({ hasText: '条提示' }).first().click();
  await expect(page.locator('.dp-settings-panel')).toContainText('本机与导入字体');
  await expect(page.locator('.dp-report-list')).toContainText('DeckUp System Sans');
  await expect(page.locator('.dp-report-list')).toContainText('不可用');
  await expect(page.locator('.dp-font-library-item').filter({ hasText: 'DeckUpTestMono' })).toHaveCount(1);
  expect(pageErrors).toEqual([]);
});
