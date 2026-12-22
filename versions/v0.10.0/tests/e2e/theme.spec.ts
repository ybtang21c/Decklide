import fs from 'node:fs';
import { expect, test } from 'playwright/test';
import {
  openSample,
  openThemeDrawer,
  syntheticDsthemePath,
} from './helpers';

test('visual theme editor and advanced JSON share one draft; save and save-as-new', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openSample(page);
  await openThemeDrawer(page);
  await page.getByRole('button', { name: '复制为自定义主题', exact: true }).click();

  const nameInput = page.locator('.dp-theme-studio > label.dp-field input.dp-input').first();
  await nameInput.fill('E2E Visual Theme');
  const backgroundInput = page.locator('.dp-style-panel input.dp-color-text').first();
  await backgroundInput.fill('not-a-color');
  await expect(page.locator('.dp-style-panel .dp-field-error')).toContainText('安全颜色');
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeDisabled();
  await backgroundInput.fill('#102030');
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeEnabled();
  await expect(page.locator('.dp-theme-preview-chip')).toContainText('预览：E2E Visual Theme');
  await expect(page.locator('.dp-style-tabs [role="tab"]')).toHaveCount(13);

  await page.getByRole('button', { name: '高级 JSON', exact: true }).click();
  await expect(page.locator('.theme-editor-modal')).toBeVisible();
  const codeText = await page.locator('.theme-editor-modal .cm-content').innerText();
  expect(codeText).toContain('"name": "E2E Visual Theme"');
  expect(codeText).toContain('"color": "#102030"');
  await page.keyboard.press('Escape');
  await expect(page.locator('.theme-editor-modal')).toHaveCount(0);
  await expect(nameInput).toHaveValue('E2E Visual Theme');
  await expect(backgroundInput).toHaveValue('#102030');

  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.dp-theme-library')).toContainText('1 个自定义主题');
  await expect(page.locator('.dp-library-name')).toHaveText(['E2E Visual Theme']);

  await page.getByRole('button', { name: '另存为', exact: true }).click();
  await expect(page.locator('.dp-theme-library')).toContainText('2 个自定义主题');
  const names = await page.locator('.dp-library-name').allTextContents();
  expect(names).toContain('E2E Visual Theme');
  expect(names.some((name) => name.startsWith('E2E Visual Theme copy'))).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('.dstheme import shows a report before saving, records provenance and supports rename', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openSample(page);
  await openThemeDrawer(page);
  await page.locator('details.dp-theme-library summary').click();
  const dsthemeInput = page.locator('input[type=file][accept=".dstheme"]');
  await dsthemeInput.setInputFiles(syntheticDsthemePath);

  const modal = page.locator('.ds-import-modal');
  await expect(modal).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('.modal')))).toBe(true);
  await page.keyboard.press('Shift+Tab');
  for (let step = 0; step < 8; step += 1) {
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.modal')))).toBe(true);
    await page.keyboard.press('Tab');
  }
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.modal')))).toBe(true);
  await expect(modal).toContainText('基础主题映射');
  await expect(modal).toContainText('next / scheme1');
  await expect(modal).toContainText('Quarto · 1 / Quarto — Ivory');
  await expect(modal).toContainText('已映射字段');
  await expect(modal).toContainText('字体替换');
  await expect(modal).toContainText('Synthetic Studio Theme');
  await expect(modal.getByRole('button', { name: '保存到主题库' })).toBeEnabled();
  await modal.getByRole('button', { name: '保存到主题库' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.dp-library-name')).toHaveText(['Synthetic Studio Theme']);
  await expect(page.locator('.dp-library-imported')).toHaveCount(1);
  const provenance = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('deckup.v0.10.0.dstheme-provenance.v1') ?? '{}'),
  );
  expect(provenance.records).toHaveLength(1);
  expect(provenance.records[0].sourceIdentifier).toBe('SYNTHETIC-DSTHEME-0001');

  // The same source identifier offers replace or save-as-new.
  await dsthemeInput.setInputFiles(syntheticDsthemePath);
  await expect(modal).toBeVisible();
  await expect(modal.locator('.ds-import-radio')).toHaveCount(2);
  await expect(modal.getByRole('button', { name: /替换/ })).toBeVisible();
  await modal.locator('.ds-import-radio').nth(1).click();
  await expect(modal.locator('.ds-import-name-field .ds-import-field-error')).toContainText('重名');
  await modal.locator('.ds-import-name-field input').fill('Synthetic Studio Theme copy');
  await expect(modal.getByRole('button', { name: '保存到主题库' })).toBeEnabled();
  await modal.getByRole('button', { name: '保存到主题库' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.dp-library-name')).toHaveText([
    'Synthetic Studio Theme',
    'Synthetic Studio Theme copy',
  ]);
  await expect(page.locator('.dp-library-imported')).toHaveCount(2);

  // Invalid .dstheme files show readable errors and cannot be saved.
  await dsthemeInput.setInputFiles(
    `${process.cwd()}/tests/fixtures/themes/not-a-dstheme.dstheme`,
  );
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('文件无法转换');
  await expect(modal).toContainText('baseTheme/baseCustomizations/customizations');
  await expect(modal.getByRole('button', { name: '保存到主题库' })).toBeDisabled();
  await modal.getByRole('button', { name: '取消' }).click();
  await expect(modal).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('own theme JSON exports a portable snapshot and imports back through ID-conflict handling', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openSample(page);
  await openThemeDrawer(page);
  await page.getByRole('button', { name: '复制为自定义主题', exact: true }).click();
  const nameInput = page.locator('.dp-theme-studio > label.dp-field input.dp-input').first();
  await nameInput.fill('Round Trip Theme');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.dp-library-name')).toHaveText(['Round Trip Theme']);

  await page.locator('details.dp-theme-library summary').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 Round Trip Theme' }).click();
  const download = await downloadPromise;
  const exportedPath = test.info().outputPath('round-trip.theme.json');
  await download.saveAs(exportedPath);
  const exported = JSON.parse(fs.readFileSync(exportedPath, 'utf8'));
  expect(exported).toMatchObject({
    format: 'deckup-theme',
    schemaVersion: 1,
    name: 'Round Trip Theme',
  });
  expect(exported).toHaveProperty('fonts');
  expect(exported).toHaveProperty('styles');
  expect(JSON.stringify(exported)).not.toContain('provenance');
  expect(JSON.stringify(exported)).not.toContain('dstheme');
  expect(JSON.stringify(exported)).not.toContain('/Users/');

  // Re-importing the same ID asks whether to open the existing theme for replacing.
  const dialogPromise = page.waitForEvent('dialog');
  await page
    .locator('input[type=file][accept*=".theme.json"]')
    .setInputFiles(exportedPath);
  const dialog = await dialogPromise;
  expect(dialog.message()).toContain('已存在相同主题 ID');
  await dialog.accept();
  await expect(nameInput).toHaveValue('Round Trip Theme');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.dp-library-name')).toHaveText(['Round Trip Theme']);
  expect(pageErrors).toEqual([]);
});
