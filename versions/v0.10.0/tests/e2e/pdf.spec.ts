import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'playwright/test';
import type { Page } from 'playwright/test';
import { openPdfFixtureFolder, pdfFixtureRoot } from './helpers';

function hashFixtureFolder(folder: string): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(absolute);
      } else {
        result[path.relative(pdfFixtureRoot, absolute)] = crypto
          .createHash('sha256')
          .update(fs.readFileSync(absolute))
          .digest('hex');
      }
    }
  };
  walk(folder);
  return result;
}

async function waitForPdfImages(page: Page, count: number): Promise<void> {
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(count);
  await expect
    .poll(() =>
      page.locator('.ds-media--pdf img').evaluateAll((images) =>
        images.every(
          (image) =>
            (image as HTMLImageElement).complete &&
            (image as HTMLImageElement).naturalWidth > 0,
        ),
      ),
    )
    .toBe(true);
}

interface ScaledMediaStyle {
  width: number;
  height: number;
}

async function scaledMediaStyle(
  page: Page,
  alt: string,
  selector = '.ds-media--image img',
): Promise<ScaledMediaStyle> {
  const style = await page.evaluate(
    ({ alt: expectedAlt, selector: imageSelector }) => {
      const image = [...document.querySelectorAll<HTMLImageElement>(imageSelector)].find(
        (item) => item.alt === expectedAlt,
      );
      return image?.closest('.ds-media')?.getAttribute('style') ?? '';
    },
    { alt, selector },
  );
  const width = /--ds-media-scaled-width:\s*([0-9.]+)px/.exec(style)?.[1];
  const height = /--ds-media-scaled-height:\s*([0-9.]+)px/.exec(style)?.[1];
  if (!width || !height) {
    throw new Error(`Missing scaled media geometry for ${alt}: ${style}`);
  }
  return { width: Number(width), height: Number(height) };
}

interface ImagePoint {
  name: string;
  x: number;
  y: number;
}

async function sampleImage(
  page: Page,
  alt: string,
  points: ImagePoint[],
  selector = '.ds-media--pdf img',
): Promise<Array<{ name: string; rgba: number[] }>> {
  return page.evaluate(
    async ({ alt: expectedAlt, points: samplePoints, selector: imageSelector }) => {
      const image = [...document.querySelectorAll<HTMLImageElement>(imageSelector)].find(
        (item) => item.alt === expectedAlt,
      );
      if (!image) throw new Error(`Image not found: ${expectedAlt}`);
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('2D canvas unavailable');
      context.drawImage(image, 0, 0);
      return samplePoints.map((point) => {
        const x = Math.min(
          canvas.width - 1,
          Math.max(0, Math.floor(point.x * canvas.width)),
        );
        const y = Math.min(
          canvas.height - 1,
          Math.max(0, Math.floor(point.y * canvas.height)),
        );
        return {
          name: point.name,
          rgba: [...context.getImageData(x, y, 1, 1).data],
        };
      });
    },
    { alt, points, selector },
  );
}

async function darkPixelCount(
  page: Page,
  alt: string,
  selector = '.ds-media--pdf img',
): Promise<number> {
  return page.evaluate(
    ({ alt: expectedAlt, selector: imageSelector }) => {
      const image = [...document.querySelectorAll<HTMLImageElement>(imageSelector)].find(
        (item) => item.alt === expectedAlt,
      );
      if (!image) throw new Error(`Image not found: ${expectedAlt}`);
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = Math.max(1, Math.round((512 * image.naturalHeight) / image.naturalWidth));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('2D canvas unavailable');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let dark = 0;
      for (let index = 0; index < data.length; index += 4) {
        if (data[index + 3] > 0 && data[index] + data[index + 1] + data[index + 2] < 300) {
          dark += 1;
        }
      }
      return dark;
    },
    { alt, selector },
  );
}

test('local PDF first page renders crop/rotation, transparency, fonts and page counts', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];
  const projectBaseURL =
    (test.info().project.use as { baseURL?: string }).baseURL ??
    'http://127.0.0.1:4192';
  const projectOrigin = new URL(projectBaseURL).origin;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/i.test(url) && new URL(url).origin !== projectOrigin) {
      externalRequests.push(url);
    }
  });
  const before = hashFixtureFolder(path.join(pdfFixtureRoot, 'layout'));

  await openPdfFixtureFolder(page, 'layout');
  await expect(page).toHaveTitle('本地 PDF 布局 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(7);
  await waitForPdfImages(page, 9);
  await expect(page.locator('.ds-media-placeholder')).toHaveCount(0);

  const pdfSizes = await page
    .locator('.ds-media--pdf img')
    .evaluateAll((images) =>
      [...new Set(images.map((image) => `${(image as HTMLImageElement).naturalWidth}x${(image as HTMLImageElement).naturalHeight}`))],
    );
  expect(pdfSizes).toContain('4096x2304');
  expect(pdfSizes).toContain('3072x4096');

  // Same logical 100% size as the PDF (640x360) even though the PDF render is
  // a high-resolution raster; both 35% images use the same inline geometry.
  const pdfStyle = await scaledMediaStyle(page, 'PDF 第一页');
  const pngStyle = await scaledMediaStyle(page, '同尺寸 PNG 对照');
  expect(pdfStyle.width).toBeCloseTo(224, 1);
  expect(pdfStyle.height).toBeCloseTo(126, 1);
  expect(Math.abs(pdfStyle.width - pngStyle.width)).toBeLessThan(0.2);
  expect(Math.abs(pdfStyle.height - pngStyle.height)).toBeLessThan(0.2);

  // CropBox 320x240 + /Rotate 90 => visible 240x320 pt; 48% => 115.2x153.6.
  const cropStyle = await scaledMediaStyle(page, '裁切并旋转后的可见页面');
  expect(cropStyle.width).toBeCloseTo(115.2, 1);
  expect(cropStyle.height).toBeCloseTo(153.6, 1);
  const cropSize = await page
    .locator('.ds-media--pdf img')
    .evaluateAll((images) => {
      const image = images.find(
        (item) => (item as HTMLImageElement).alt === '裁切并旋转后的可见页面',
      ) as HTMLImageElement;
      return { width: image.naturalWidth, height: image.naturalHeight };
    });
  expect(cropSize.height).toBeGreaterThan(cropSize.width);
  expect(cropSize.width / cropSize.height).toBeCloseTo(240 / 320, 3);

  // Only the first (light blue) page of the multipage PDF appears.
  const multipageColors = await sampleImage(page, '多页 PDF 的第一页', [
    { name: 'background', x: 0.02, y: 0.5 },
  ]);
  expect(multipageColors[0].rgba[0]).toBeGreaterThan(210);
  expect(multipageColors[0].rgba[2]).toBeGreaterThan(245);
  expect(multipageColors[0].rgba[1]).toBeGreaterThan(225);

  // The transparent PDF page keeps alpha 0 outside its painted content.
  const transparentColors = await sampleImage(page, '透明背景 PDF', [
    { name: 'corner', x: 0.01, y: 0.01 },
    { name: 'red', x: 0.2, y: 0.4 },
    { name: 'blue', x: 0.656, y: 0.5 },
  ]);
  expect(transparentColors[0].rgba[3]).toBe(0);
  expect(transparentColors[1].rgba[3]).toBe(255);
  expect(transparentColors[2].rgba[3]).toBe(255);

  // Embedded Arimo and non-embedded standard PDF fonts both produce visible
  // text pixels; the renderer did not substitute a blank page or device font
  // dependency at the layout level.
  expect(await darkPixelCount(page, '嵌入 OFL 字体的 PDF')).toBeGreaterThan(100);
  expect(await darkPixelCount(page, '标准字体 PDF')).toBeGreaterThan(100);

  // The decorative PDF page is hidden from assistive technology, while the
  // informative pages keep their alt descriptions.
  const decorative = await page.locator('.ds-media--pdf img[aria-hidden="true"]').count();
  expect(decorative).toBe(1);
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(9);

  await page.getByRole('button', { name: '设置与主题编辑', exact: true }).click();
  await page.getByRole('tab', { name: '设置', exact: true }).click();
  const settings = page.locator('.dp-settings-panel');
  const preflightSection = settings
    .locator('.dp-drawer-section')
    .filter({ hasText: '不联网的依赖预检' });
  await expect(preflightSection.locator('.dp-status-pill')).toHaveText('可离线使用');
  const pdfList = preflightSection.getByTestId('pdf-preflight-list');
  await expect(pdfList.locator('li')).toHaveCount(6);
  await expect(pdfList.locator('li').filter({ hasText: 'multipage.pdf' })).toContainText(
    '3 页',
  );
  await expect(pdfList).toContainText('仅显示第 1 页');
  await expect(pdfList).not.toContainText('已损坏');

  await settings.locator('.dp-section-toggle').filter({ hasText: '兼容性与渲染提示' }).click();
  const reportCodes = await settings
    .getByTestId('compatibility-report')
    .locator('code')
    .allInnerTexts();
  expect(reportCodes.filter((code) => code.startsWith('MEDIA_PDF'))).toEqual([]);

  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
  expect(hashFixtureFolder(path.join(pdfFixtureRoot, 'layout'))).toEqual(before);
});

test('PDF renders identically in single view, presentation, presenter and build steps', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openPdfFixtureFolder(page, 'layout');
  await expect(page.locator('.dp-grid-card')).toHaveCount(7);
  await waitForPdfImages(page, 9);

  await page.locator('.dp-grid-card').nth(2).dblclick();
  await expect(page.locator('.dp-single-viewport .ds-media--pdf img')).toHaveCount(1);
  const singleImage = page.locator('.dp-single-viewport .ds-media--pdf img');
  await expect
    .poll(() =>
      singleImage.evaluate((image) => {
        const img = image as HTMLImageElement;
        return Math.max(img.naturalWidth, img.naturalHeight);
      }),
    )
    .toBeGreaterThanOrEqual(4096);
  const singleSrc = await singleImage.getAttribute('src');
  const singleStyle = await scaledMediaStyle(
    page,
    '裁切并旋转后的可见页面',
    '.dp-single-viewport .ds-media--image img',
  );
  const singleNatural = await singleImage.evaluate((image) => ({
    width: (image as HTMLImageElement).naturalWidth,
    height: (image as HTMLImageElement).naturalHeight,
  }));

  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(page.locator('.present-counter')).toContainText('3 / 7');
  const presentImage = page.locator('.present-overlay .ds-media--pdf img');
  const presentSrc = await presentImage.getAttribute('src');
  const presentStyle = await scaledMediaStyle(
    page,
    '裁切并旋转后的可见页面',
    '.present-overlay .ds-media--image img',
  );
  const presentNatural = await presentImage.evaluate((image) => ({
    width: (image as HTMLImageElement).naturalWidth,
    height: (image as HTMLImageElement).naturalHeight,
  }));
  expect(presentNatural).toEqual(singleNatural);
  expect(presentStyle).toEqual(singleStyle);
  expect(presentSrc).toBe(singleSrc);

  await page.mouse.move(720, 450);
  await page.waitForTimeout(80);
  const presenterPromise = context.waitForEvent('page');
  await page.locator('.present-control--wide').click();
  const presenter = await presenterPromise;
  await presenter.waitForLoadState();
  const presenterErrors: string[] = [];
  presenter.on('pageerror', (error) => presenterErrors.push(error.message));
  await expect(presenter).toHaveTitle('Decklide 演讲者视图');
  const presenterImage = presenter.locator('.presenter-current .ds-media--pdf img');
  await expect(presenterImage).toHaveCount(1);
  await expect(presenterImage).toHaveAttribute('alt', '裁切并旋转后的可见页面');
  expect(await presenterImage.getAttribute('src')).toBe(singleSrc);
  expect(
    await presenterImage.evaluate((image) => ({
      width: (image as HTMLImageElement).naturalWidth,
      height: (image as HTMLImageElement).naturalHeight,
    })),
  ).toEqual(singleNatural);

  const snapshot = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('deckup.v0.10.0.presentation.v1') ?? 'null'),
  );
  expect(snapshot.assetMedia['crop-rotate.pdf']).toEqual({ width: 240, height: 320 });
  expect(snapshot.assets['crop-rotate.pdf']).toBe(singleSrc);
  expect(snapshot.assetFailures ?? {}).toEqual({});

  await presenter.close();
  await page.keyboard.press('Escape');
  await expect(page.locator('.present-overlay')).toHaveCount(0);
  await page.getByRole('button', { name: '全片网格视图', exact: true }).click();

  await page.locator('.dp-grid-card').nth(6).dblclick();
  await page.locator('.dp-play-button').click();
  await expect(page.locator('.present-overlay')).toBeVisible();
  await expect(page.locator('.present-counter')).toContainText('7 / 7 · 构建 0 / 2');
  const buildImage = page.locator('.present-overlay .ds-media--pdf img');
  await expect(buildImage).toHaveAttribute('alt', '构建步骤里的 PDF');
  const measureBuildSlide = async () =>
    page.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>(
        '.present-overlay .ds-media--pdf img',
      );
      const media = image?.closest('.ds-media');
      return {
        rect: image?.getBoundingClientRect().toJSON() ?? null,
        style: media?.getAttribute('style') ?? null,
        src: image?.getAttribute('src') ?? null,
        naturalWidth: image?.naturalWidth ?? 0,
        naturalHeight: image?.naturalHeight ?? 0,
      };
    });
  const step0 = await measureBuildSlide();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('构建 1 / 2');
  const step1 = await measureBuildSlide();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.present-counter')).toContainText('构建 2 / 2');
  const step2 = await measureBuildSlide();
  expect(step1).toEqual(step0);
  expect(step2).toEqual(step0);

  expect(pageErrors).toEqual([]);
  expect(presenterErrors).toEqual([]);
});
