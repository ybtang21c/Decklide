import { expect, test } from 'playwright/test';
import { openPdfFixtureFolder } from './helpers';

test('PDF pages support left/right, fit/fill, media groups and accessible intent options', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await openPdfFixtureFolder(page, 'options');
  await expect(page).toHaveTitle('PDF 图片选项 — Decklide');
  await expect(page.locator('.dp-grid-card')).toHaveCount(6);
  await expect(page.locator('.ds-media--pdf img')).toHaveCount(7);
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
  await expect(page.locator('.ds-media-placeholder')).toHaveCount(0);

  const leftImage = page.locator('.ds-media--pdf img[alt="左侧 PDF"]');
  const rightImage = page.locator('.ds-media--pdf img[alt="右侧 PDF"]');
  const fitImage = page.locator('.ds-media--pdf img[alt="fit PDF"]');
  const fillImage = page.locator('.ds-media--pdf img[alt="fill PDF"]');
  await expect(leftImage.locator('xpath=..')).toHaveClass(/ds-media--left/);
  await expect(rightImage.locator('xpath=..')).toHaveClass(/ds-media--right/);
  await expect(fitImage.locator('xpath=..')).toHaveClass(/ds-media--fit/);
  await expect(fillImage.locator('xpath=..')).toHaveClass(/ds-media--fill/);
  const mediaGroup = page.locator('.ds-media-group--inline');
  await expect(mediaGroup).toHaveCount(1);
  await expect(mediaGroup.locator('.ds-media--pdf img')).toHaveCount(2);
  await expect(mediaGroup.locator('img').first()).toHaveAttribute('alt', '媒体组一');

  const informative = page.locator('.ds-media--pdf img[alt="提示性 PDF"]');
  await expect(informative).toHaveCount(1);
  await expect(informative).not.toHaveAttribute('aria-hidden', 'true');
  await expect(informative.locator('xpath=..')).not.toHaveAttribute('role', 'presentation');

  // left/right slots keep the text columns out of the PDF's scaled box.
  const leftCard = page.locator('.dp-grid-card').nth(0);
  const leftGeometry = await leftCard.evaluate((card) => {
    const media = card.querySelector('.ds-media--left');
    const paragraph = card.querySelector('p');
    return {
      media: media?.getBoundingClientRect().toJSON() ?? null,
      paragraph: paragraph?.getBoundingClientRect().toJSON() ?? null,
    };
  });
  expect(leftGeometry.media).not.toBeNull();
  expect(leftGeometry.paragraph).not.toBeNull();
  expect(leftGeometry.media?.left ?? 0).toBeLessThan(
    leftGeometry.paragraph?.left ?? 0,
  );
  expect(pageErrors).toEqual([]);
});
