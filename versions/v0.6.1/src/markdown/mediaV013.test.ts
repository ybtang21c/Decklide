import { describe, expect, it } from 'vitest';
import { analyzeSlide } from '../deck/analysis';
import { parseDeck } from '../deck/parser';
import type { RenderEnv } from './env';
import { renderInlineMarkdown, renderMarkdown } from './render';

function resolveAsset(src: string): string | undefined {
  return `blob:${src}`;
}

const env: RenderEnv = { resolveAsset };

const sizeEnv: RenderEnv = {
  resolveAsset,
  resolveMediaInfo: (src) => {
    if (src === 'tall.png') return { width: 243.84, height: 405.6 };
    if (src === 'small.png') return { width: 200, height: 150 };
    return undefined;
  },
};

function imageTag(html: string): string {
  return html.match(/<img\b[^>]*>/)?.[0] ?? '';
}


function backgroundMediaSpans(html: string): string[] {
  return html.match(/<span\b[^>]*class="[^"]*\bds-media--background\b[^"]*"[^>]*>/g) ?? [];
}

function mediaSpan(html: string): string {
  return (
    html.match(/<span\b[^>]*class="[^"]*\bds-media\b[^"]*"[^>]*>/)?.[0] ?? ''
  );
}

describe('Deckset 2.1.1 global image commands', () => {
  it('parses background-image and image-corner-radius commands', () => {
    const deck = parseDeck(
      'background-image: bg.png\nimage-corner-radius: 12\n\n# Slide',
    );
    expect(deck.settings.backgroundImage).toBe('bg.png');
    expect(deck.settings.imageCornerRadius).toBe(12);
    expect(deck.warnings).toEqual([]);
  });

  it('parses the same settings from YAML frontmatter', () => {
    const deck = parseDeck(
      '---\nbackground-image: "bg.jpg"\nimage-corner-radius: 14\n---\n\n# Slide',
    );
    expect(deck.settings.backgroundImage).toBe('bg.jpg');
    expect(deck.settings.imageCornerRadius).toBe(14);
    expect(deck.warnings).toEqual([]);
  });

  it('reports invalid global image values and keeps defaults', () => {
    const deck = parseDeck(
      'image-corner-radius: -2\nbackground-image: \n\n# Slide',
    );
    expect(deck.settings.imageCornerRadius).toBeUndefined();
    expect(deck.settings.backgroundImage).toBeUndefined();
    expect(deck.warnings.filter((item) => item.code === 'INVALID_GLOBAL_SETTING')).toHaveLength(
      2,
    );
  });

  it('injects the global background once before the slide body without a build step', () => {
    const deck = parseDeck(
      'background-image: bg.png\n\n# Title\n\nBody text.',
    );
    const slide = deck.slides[0];
    const result = renderMarkdown(slide.renderBody, {
      ...env,
      globalBackgroundImage: deck.settings.backgroundImage,
      builds: 'all',
    });
    const globalSpan = result.html.match(
      /<span\b[^>]*ds-media--global-background[^>]*>/,
    )?.[0];
    expect(globalSpan).toBeTruthy();
    expect(globalSpan).not.toContain('data-ds-build-step');
    expect(result.html.indexOf('ds-media--global-background')).toBeLessThan(
      result.html.indexOf('<h1'),
    );
    expect(imageTag(result.html)).toContain('src="blob:bg.png"');
  });

  it('applies the theme image filter to a global background only when foreground content exists', () => {
    const withText = renderMarkdown('# Title', {
      ...env,
      globalBackgroundImage: 'bg.png',
    });
    const globalSpan = withText.html.match(
      /<span\b[^>]*ds-media--global-background[^>]*>/,
    )?.[0];
    expect(globalSpan).toContain('ds-media--theme-filter');
    expect(globalSpan).toContain('data-ds-theme-filter="auto"');

    const withoutText = renderMarkdown('', {
      ...env,
      globalBackgroundImage: 'bg.png',
    });
    const emptySpan = withoutText.html.match(
      /<span\b[^>]*ds-media--global-background[^>]*>/,
    )?.[0];
    expect(emptySpan).not.toContain('ds-media--theme-filter');
    expect(emptySpan).not.toContain('data-ds-theme-filter');
  });

  it('keeps the global background image decorative and accessible-neutral by default', () => {
    const result = renderMarkdown('# Title', {
      ...env,
      globalBackgroundImage: 'bg.png',
    });
    expect(result.html).toContain('alt=""');
    expect(result.html).toContain('aria-hidden="true"');
    expect(result.warnings.some((item) => item.code === 'MEDIA_ACCESSIBILITY')).toBe(
      false,
    );
  });

  it('does not inject a global background into inline-only fragments', () => {
    const result = renderInlineMarkdown('Inline fragment', {
      ...env,
      globalBackgroundImage: 'bg.png',
    });
    expect(result.html).not.toContain('ds-media--global-background');
  });

  it('reports an unavailable global background through slide analysis', () => {
    const deck = parseDeck('background-image: missing-bg.png\n\n# Title');
    const warnings = analyzeSlide(deck.slides[0], {
      globalBackgroundImage: deck.settings.backgroundImage,
    });
    expect(
      warnings.some(
        (item) =>
          item.code === 'MEDIA_MISSING' &&
          item.message.includes('missing-bg.png'),
      ),
    ).toBe(true);
  });
});

describe('inline groups and background groups', () => {
  it('preserves source-line rows in an inline grid', () => {
    const result = renderMarkdown(
      [
        '![inline fill alt(a)](a.png)![inline fill alt(b)](b.png)',
        '![inline fill alt(c)](c.png)',
      ].join('\n'),
      env,
    );
    expect(result.html).toContain('ds-media-group--inline');
    expect(result.html.match(/class="ds-media-row"/g) ?? []).toHaveLength(2);
    expect(result.html).toContain('--ds-media-row-cols: 2');
    expect(result.html).toContain('--ds-media-row-cols: 1');
    expect(result.warnings.some((item) => item.code === 'MEDIA_GROUP_UNVERIFIED')).toBe(
      false,
    );
  });

  it('divides multiple background images by the source image count', () => {
    const result = renderMarkdown(
      [
        '![decorative](a.png)',
        '![decorative](b.png)',
        '![decorative](c.png)',
        '![decorative](d.png)',
      ].join('\n'),
      env,
    );
    expect(result.html).toContain('ds-media-group--background');
    expect(result.html).toContain('--ds-media-group-cols: 4');
    expect(result.html).not.toContain('--ds-media-group-cols: 2');
    expect(result.warnings.some((item) => item.code === 'MEDIA_ACCESSIBILITY')).toBe(
      false,
    );
  });

  it('keeps the 2.1.1 inline,left legacy combination as inline alignment', () => {
    const result = renderMarkdown(
      '![inline, left alt(Group photo)](a.png)',
      env,
    );
    expect(result.html).toContain('ds-media-group--inline');
    const span = mediaSpan(result.html);
    expect(span).toContain('ds-media--inline');
    expect(span).toContain('ds-media--align-left');
    expect(span).not.toContain('ds-media--left');
  });

  it('groups a standalone inline image but marks in-text inline images as flow media', () => {
    const standalone = renderMarkdown('![inline alt(a)](a.png)', env);
    expect(standalone.html).toContain('ds-media-group--inline');

    const inText = renderMarkdown('Before ![inline alt(a)](a.png) after', env);
    expect(inText.html).not.toContain('ds-media-group--inline');
    expect(mediaSpan(inText.html)).toContain('ds-media--inline-flow');
  });

  it('reports mixed inline/background groups without forcing a background grid', () => {
    const result = renderMarkdown(
      '![inline alt(a)](a.png)\n![alt(b)](b.png)',
      env,
    );
    expect(result.html).not.toContain('ds-media-group--background');
    expect(result.warnings.some((item) => item.code === 'MEDIA_GROUP_UNVERIFIED')).toBe(
      true,
    );
  });
});

describe('image filters, theme filter, alpha and corner radius', () => {
  it('renders explicit filter chains in a deterministic order', () => {
    const result = renderMarkdown(
      '![left vivid saturation(0.5) blur(0.25) contrast(1.2) alt(photo)](a.png)',
      env,
    );
    expect(imageTag(result.html)).toContain(
      'style="filter: contrast(1.1) contrast(1.2) saturate(0.5) blur(3px)"',
    );
    expect(result.html).not.toContain('data-ds-theme-filter="auto"');
  });

  it('lets explicit saturation override bn and vivid saturation', () => {
    const bn = renderMarkdown('![inline bn saturation(1.2) alt(a)](a.png)', env);
    expect(imageTag(bn.html)).toContain('style="filter: saturate(1.2)"');
    expect(bn.html).not.toContain('grayscale(1)');

    const vivid = renderMarkdown('![inline vivid saturation(0.5) alt(a)](a.png)', env);
    expect(imageTag(vivid.html)).toContain('style="filter: contrast(1.1) saturate(0.5)"');
    expect(vivid.html).not.toContain('saturate(1.3)');
  });

  it('clamps filter and alpha ranges and reports diagnostics', () => {
    const result = renderMarkdown(
      '![inline saturation(3) alpha(2) alt(a)](a.png)',
      env,
    );
    expect(imageTag(result.html)).toContain('filter: saturate(2)');
    expect(mediaSpan(result.html)).toContain('--ds-media-alpha: 1');
    expect(result.warnings.filter((item) => item.code === 'MEDIA_FILTER')).toHaveLength(2);
  });

  it('applies alpha and corner radius through image-only CSS variables', () => {
    const result = renderMarkdown(
      '![inline alpha(0.6) corner-radius(16) alt(photo)](a.png)',
      env,
    );
    const span = mediaSpan(result.html);
    expect(span).toContain('--ds-media-alpha: 0.6');
    expect(span).toContain('--ds-media-corner-radius: 16px');
  });

  it('adds vignette as an overlay without adding it to the CSS filter chain', () => {
    const result = renderMarkdown(
      '![left sepia(0.7) vignette(0.5) alt(photo)](a.png)',
      env,
    );
    expect(imageTag(result.html)).toContain('style="filter: sepia(0.7)"');
    expect(mediaSpan(result.html)).toContain('ds-media--vignette');
    expect(mediaSpan(result.html)).toContain('--ds-vignette-color: rgb(0 0 0)');
  });

  it('applies the theme filter to text-over-background images and supports filtered/original', () => {
    const auto = renderMarkdown(
      '![decorative](bg.png)\n\n# Heading\n\nBody',
      env,
    );
    expect(mediaSpan(auto.html)).toContain('ds-media--theme-filter');
    expect(mediaSpan(auto.html)).toContain('data-ds-theme-filter="auto"');

    const noText = renderMarkdown('![decorative](bg.png)', env);
    expect(mediaSpan(noText.html)).not.toContain('ds-media--theme-filter');

    const forced = renderMarkdown('![left filtered alt(bg)](bg.png)', env);
    expect(mediaSpan(forced.html)).toContain('data-ds-theme-filter="filtered"');
    expect(mediaSpan(forced.html)).toContain('ds-media--theme-filter');

    const original = renderMarkdown(
      '![original decorative](bg.png)\n\n# Heading',
      env,
    );
    expect(mediaSpan(original.html)).toContain('data-ds-theme-filter="off"');
    expect(mediaSpan(original.html)).not.toContain('ds-media--theme-filter');
  });

  it('does not apply an automatic theme filter to left/right split images', () => {
    const result = renderMarkdown(
      '![left alt(photo)](a.png)\n\n# Heading',
      env,
    );
    expect(result.html).not.toContain('ds-media--theme-filter');
    expect(result.html).not.toContain('data-ds-theme-filter="auto"');
  });

  it('auto-filters a column background only when its own column contains text', () => {
    const otherColumnText = renderMarkdown(
      parseDeck(
        '[.column]\n\nLeft column text.\n\n[.column]\n\n![](bg.png)\n',
      ).slides[0].renderBody,
      env,
    );
    const withoutSameColumnText = backgroundMediaSpans(otherColumnText.html);
    expect(withoutSameColumnText).toHaveLength(1);
    expect(withoutSameColumnText[0]).not.toContain('ds-media--theme-filter');
    expect(withoutSameColumnText[0]).not.toContain('data-ds-theme-filter');

    const sameColumnText = renderMarkdown(
      parseDeck(
        '[.column]\n\nLeft column text.\n\n[.column]\n\n![](bg.png)\n\nCaption in the image column.\n',
      ).slides[0].renderBody,
      env,
    );
    const withSameColumnText = backgroundMediaSpans(sameColumnText.html);
    expect(withSameColumnText).toHaveLength(1);
    expect(withSameColumnText[0]).toContain('ds-media--theme-filter');
    expect(withSameColumnText[0]).toContain('data-ds-theme-filter="auto"');
  });

  it('replaces the theme filter when explicit image filters are present', () => {
    const result = renderMarkdown(
      '![decorative bn](bg.png)\n\n# Heading',
      env,
    );
    expect(mediaSpan(result.html)).toContain('data-ds-theme-filter="explicit"');
    expect(mediaSpan(result.html)).not.toContain('ds-media--theme-filter');
    expect(imageTag(result.html)).toContain('style="filter: grayscale(1)"');
  });
});


describe('Deckset percentage sizing semantics', () => {
  it('scales an explicit percentage from intrinsic logical size, not slide width', () => {
    const result = renderMarkdown(
      '![right,160% alt(右侧测试图)](tall.png)',
      sizeEnv,
    );
    const span = mediaSpan(result.html);
    const img = imageTag(result.html);
    expect(span).toContain('ds-media--right');
    expect(span).toContain('ds-media--percent-sized');
    expect(span).not.toContain('ds-media--percent-fallback');
    expect(span).toContain('--ds-media-scale: 1.6');
    expect(span).toContain('--ds-media-scaled-width: 390.144px');
    expect(span).toContain('--ds-media-scaled-height: 648.96px');
    expect(img).toContain('width: 390.144px');
    expect(img).toContain('height: 648.96px');
    expect(img).toContain('flex: 0 0 auto');
    expect(img).toContain('object-fit: contain');
    expect(img).not.toContain('transform: scale');
    expect(result.html).not.toContain('--ds-media-width');
  });

  it('falls back to native pixel size at 72 DPI when metadata is unavailable', () => {
    const result = renderMarkdown(
      '![right,160% alt(右侧测试图)](unknown.png)',
      env,
    );
    const span = mediaSpan(result.html);
    const img = imageTag(result.html);
    expect(span).toContain('ds-media--percent-fallback');
    expect(span).not.toContain('ds-media--percent-sized');
    expect(span).toContain('--ds-media-scale: 1.6');
    expect(span).not.toContain('--ds-media-scaled-width');
    expect(img).toContain('transform: scale(1.6)');
    expect(img).toContain('width: auto');
  });

  it('uses the same intrinsic base for standalone inline percentages', () => {
    const result = renderMarkdown('![inline 50% alt(一半大小)](small.png)', sizeEnv);
    expect(result.html).toContain('ds-media-group--inline');
    const span = mediaSpan(result.html);
    expect(span).toContain('ds-media--inline');
    expect(span).toContain('ds-media--percent-sized');
    expect(span).toContain('--ds-media-scaled-width: 100px');
    expect(span).toContain('--ds-media-scaled-height: 75px');
    expect(imageTag(result.html)).toContain('width: 100px');
  });

  it('keeps percentages inside a line of text at text-line-height fitting', () => {
    const result = renderMarkdown(
      'Before ![inline 50% alt(行内图)](small.png) after',
      sizeEnv,
    );
    const span = mediaSpan(result.html);
    expect(span).toContain('ds-media--inline-flow');
    expect(span).toContain('ds-media--percent');
    expect(imageTag(result.html)).not.toContain('width:');
    expect(imageTag(result.html)).not.toContain('transform: scale');
  });

  it('keeps a background percentage centered and sized by the image itself', () => {
    const result = renderMarkdown('![50% alt(背景图)](tall.png)', sizeEnv);
    const span = mediaSpan(result.html);
    expect(span).toContain('ds-media--background');
    expect(span).toContain('ds-media--percent-sized');
    expect(span).toContain('--ds-media-scaled-width: 121.92px');
    expect(span).toContain('--ds-media-scaled-height: 202.8px');
    expect(imageTag(result.html)).toContain('width: 121.92px');
  });
});
