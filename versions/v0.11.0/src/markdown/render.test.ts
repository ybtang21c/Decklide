import { describe, expect, it } from 'vitest';
import { renderInlineMarkdown, renderMarkdown } from './render';
import type { RenderEnv } from './env';

function resolve(src: string): string | undefined {
  if (src === 'img.png') return 'blob:img.png';
  if (src === 'photo.jpg') return 'blob:photo.jpg';
  if (src === 'demo.mp4') return 'blob:demo.mp4';
  return undefined;
}

describe('table column width extension', () => {
  it('uses unequal delimiter dash counts as relative widths and ignores alignment colons', () => {
    const { html } = renderMarkdown(`| A | B | C |
| :--- | ------ | ---------: |
| 1 | 2 | 3 |
`);
    expect(html).toContain('ds-table--weighted');
    expect(html).toContain('<colgroup>');
    expect(html).toContain('<col style="width: 16.666667%">');
    expect(html).toContain('<col style="width: 33.333333%">');
    expect(html).toContain('<col style="width: 50%">');
  });

  it('keeps the automatic layout when all delimiter dash counts are equal', () => {
    const equal = renderMarkdown(`| A | B |
| --- | --- |
| 1 | 2 |
`);
    expect(equal.html).not.toContain('ds-table--weighted');
    expect(equal.html).not.toContain('<colgroup>');
    const aligned = renderMarkdown(`| A | B | C |
| :--- | :---: | ---: |
| 1 | 2 | 3 |
`);
    expect(aligned.html).not.toContain('ds-table--weighted');
    expect(aligned.html).toContain('text-align:center');
  });

  it('detects the delimiter row inside blockquotes while keeping blockquote wrappers', () => {
    const { html } = renderMarkdown(`> | A | B |
> | -- | ----- |
> | 1 | 2 |
`);
    expect(html).toContain('<blockquote>');
    expect(html).toContain('ds-table--weighted');
    expect(html).toContain('<col style="width: 28.571429%">');
    expect(html).toContain('<col style="width: 71.428571%">');
  });
});

describe('markdown renderer foundation', () => {
  it('renders headings, tables, code, and standard formatting', () => {
    const { html } = renderMarkdown(`# Title

| A | B |
|---|---|
| 1 | 2 |

\`\`\`javascript
const value = 1;
\`\`\`

**strong** and *emphasis*
`);
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<table>');
    expect(html).toContain('value = ');
    expect(html).toContain('hljs-keyword');
    expect(html).toContain('<strong>strong</strong>');
  });

  it('removes [fit] markers from headings', () => {
    const { html } = renderMarkdown('# [fit] A fitting title');
    expect(html).toContain('class="ds-fit"');
    expect(html).not.toContain('[fit]');
    expect(html).toContain('A fitting title');
  });

  it('renders task lists as disabled checkboxes without raw-HTML warnings', () => {
    const { html, warnings } = renderMarkdown('- [x] Done\n- [ ] Todo\n');
    expect(html).toContain('task-list-item-checkbox');
    expect(html).toContain('disabled');
    expect(html).toContain('<input class="task-list-item-checkbox"');
    expect(html).not.toContain('&lt;input');
    expect(warnings).toHaveLength(0);
  });
});

describe('math delimiters', () => {
  it('renders a single-dollar inline formula', () => {
    const { html } = renderMarkdown('Inline $x^2$ formula');
    expect(html).toContain('data-ds-math="inline"');
    expect(html).toContain('\\(x^2\\)');
  });

  it('allows an opening dollar followed by a digit', () => {
    const { html } = renderMarkdown('Value $2x+1$ is valid');
    expect(html).toContain('data-ds-math="inline"');
  });

  it('does not treat currency as math', () => {
    const { html } = renderMarkdown('We have $20,000 and $30,000 in budget.');
    expect(html).not.toContain('data-ds-math');
  });

  it('does not parse math inside inline code', () => {
    const { html } = renderMarkdown('Use `$x$` literally');
    expect(html).not.toContain('data-ds-math');
  });

  it('renders standalone $$ as a block and inline $$ as inline', () => {
    const block = renderMarkdown('$$\n\\frac{a}{b}\n$$\n');
    expect(block.html).toContain('data-ds-math="block"');
    expect(block.html).toContain('\\[\\frac{a}{b}\\]');
    const inline = renderMarkdown('text before $$x^2$$ text after');
    expect(inline.html).toContain('data-ds-math="inline"');
    expect(inline.html).toContain('\\(x^2\\)');
  });

  it('does not treat unclosed $$ as block math', () => {
    const { html } = renderMarkdown('$$\nx^2\n\nStill a normal paragraph');
    expect(html).not.toContain('data-ds-math="block"');
  });
});

describe('media rendering', () => {
  it('renders local images with options', () => {
    const env: RenderEnv = { resolveAsset: resolve };
    const { html } = renderMarkdown(
      '![alt("A photo") fill 50% left](img.png)',
      env,
    );
    expect(html).toContain('ds-media--left');
    expect(html).toContain('ds-media--percent');
    expect(html).toContain('alt="A photo"');
    expect(html).toContain('src="blob:img.png"');
    expect(html).toContain('--ds-media-scale: 0.5');
  });

  it('blocks remote images by default and allows them explicitly', () => {
    const blocked = renderMarkdown('![left](https://example.com/a.png)');
    expect(blocked.html).toContain('远程图片已拦截');
    expect(blocked.html).not.toContain('<img');
    const allowed = renderMarkdown('![left](https://example.com/a.png)', {
      remoteImagesAllowed: true,
    });
    expect(allowed.html).toContain('<img');
    expect(allowed.html).toContain('https://example.com/a.png');
  });

  it('renders a missing resource placeholder', () => {
    const { html } = renderMarkdown('![left](missing.png)');
    expect(html).toContain('媒体资源不可用');
    expect(html).not.toContain('<img');
  });

  it('applies Deckset 2.1.1 accessibility defaults and intent precedence', () => {
    const missingInlineAlt = renderMarkdown('![inline](img.png)', {
      resolveAsset: resolve,
    });
    expect(
      missingInlineAlt.warnings.some((item) => item.code === 'MEDIA_ACCESSIBILITY'),
    ).toBe(true);

    const autonomousBackground = renderMarkdown('![left](img.png)', {
      resolveAsset: resolve,
      });
    expect(
      autonomousBackground.warnings.some(
        (item) => item.code === 'MEDIA_ACCESSIBILITY',
      ),
    ).toBe(false);
    expect(autonomousBackground.html).toContain('aria-hidden="true"');

    const informativeWithoutAlt = renderMarkdown('![left informative](img.png)', {
      resolveAsset: resolve,
    });
    expect(
      informativeWithoutAlt.warnings.some(
        (item) => item.code === 'MEDIA_ACCESSIBILITY',
      ),
    ).toBe(true);

    const decorativeWithAlt = renderMarkdown(
      '![decorative alt("ignored description") left](img.png)',
      { resolveAsset: resolve },
    );
    expect(
      decorativeWithAlt.warnings.some(
        (item) => item.code === 'MEDIA_ACCESSIBILITY',
      ),
    ).toBe(true);
    expect(decorativeWithAlt.html).not.toContain('ignored description');

    const lastIntentWins = renderMarkdown(
      '![decorative informative alt("kept description") left](img.png)',
      { resolveAsset: resolve },
    );
    expect(lastIntentWins.html).toContain('alt="kept description"');
    expect(
      lastIntentWins.warnings.some(
        (item) =>
          item.code === 'MEDIA_ACCESSIBILITY' &&
          item.message.includes('decorative 与 alt'),
      ),
    ).toBe(false);
  });

  it('renders local video with controls and a static print fallback', () => {
    const env: RenderEnv = { resolveAsset: resolve };
    const { html, warnings } = renderMarkdown(
      '![inline 50% alt("演示视频")](demo.mp4)',
      env,
    );
    expect(html).toContain('<video');
    expect(html).toContain('controls');
    expect(html).toContain('src="blob:demo.mp4"');
    expect(html).toContain('type="video/mp4"');
    expect(html).toContain('aria-label="演示视频"');
    expect(html).toContain('ds-video-fallback');
    expect(html).toContain('演示视频');
    expect(warnings.some((item) => item.code === 'MEDIA_VIDEO_UNSUPPORTED')).toBe(false);
  });

  it('blocks remote video even when remote images are allowed', () => {
    const { html, warnings } = renderMarkdown(
      '![left alt("远程视频")](https://example.com/demo.mp4)',
      { remoteImagesAllowed: true },
    );
    expect(html).toContain('远程视频暂不支持');
    expect(html).not.toContain('<video');
    expect(warnings.some((item) => item.code === 'MEDIA_REMOTE_VIDEO_UNSUPPORTED')).toBe(true);
  });

  it('warns for unknown media options', () => {
    const { warnings } = renderMarkdown(
      '![alt("x") unknown-option left](img.png)',
      { resolveAsset: resolve },
    );
    expect(warnings.some((item) => item.message.includes('unknown-option'))).toBe(true);
  });

  it('groups adjacent background and inline media paragraphs', () => {
    const background = renderMarkdown(
      '![alt("a")](img.png)\n![alt("b")](img.png)',
      { resolveAsset: resolve },
    );
    expect(background.warnings).toHaveLength(0);
    expect(background.html).toContain('ds-media-group--background');
    expect(background.html).toContain('data-ds-media-group="background"');
    expect(background.html).toContain('--ds-media-group-cols: 2');
    expect(background.html).toContain('alt="a"');
    expect(background.html).toContain('alt="b"');

    const inline = renderMarkdown(
      '![inline alt("a")](img.png)\n![inline alt("b")](img.png)',
      { resolveAsset: resolve },
    );
    expect(inline.warnings).toHaveLength(0);
    expect(inline.html).toContain('ds-media-group--inline');
    expect(inline.html).toContain('data-ds-media-group="inline"');
  });

  it('keeps a left+right pair as a split group instead of a background grid', () => {
    const result = renderMarkdown(
      '![left alt("a")](img.png)\n![right alt("b")](img.png)',
      { resolveAsset: resolve },
    );
    expect(result.html).toContain('ds-media-group--split');
    expect(result.html).not.toContain('ds-media-group--background');
    expect(result.warnings.some((item) => item.code === 'MEDIA_GROUP_UNVERIFIED')).toBe(
      false,
    );
  });

  it('does not group a single image or images mixed with text', () => {
    const single = renderMarkdown('![alt("a")](img.png)', { resolveAsset: resolve });
    expect(single.html).not.toContain('ds-media-group');
    const mixed = renderMarkdown(
      '![inline alt("a")](img.png) text ![inline alt("b")](img.png)',
      { resolveAsset: resolve },
    );
    expect(mixed.html).not.toContain('ds-media-group');
  });
});

describe('style containers and inline fragments', () => {
  it('renders a block style container with center and typography', () => {
    const { html, warnings } = renderMarkdown(`::: center font="Inter Variable" color="#C0392B" size="1.2" weight="700"
# Centered

Content
:::
`);
    expect(html).toContain('class="ds-style-block ds-style-center"');
    expect(html).toContain('font-family: &quot;Inter Variable&quot;');
    expect(html).toContain('font-size: 1.2em');
    expect(html).toContain('<h1>Centered</h1>');
    expect(warnings).toHaveLength(0);
  });

  it('resolves local block and inline font tokens through the shared registry', () => {
    const stack = '"DeckUpLibrary_font-id", "Inter Variable", sans-serif';
    const resolveFontStack = (family: string) =>
      family === 'Brand Sans' ? stack : undefined;
    const block = renderMarkdown(`::: center font="Brand Sans"
# Centered

Content
:::
`, { resolveFontStack });
    expect(block.warnings).toHaveLength(0);
    expect(block.html).toContain(
      'font-family: &quot;DeckUpLibrary_font-id&quot;, &quot;Inter Variable&quot;, sans-serif',
    );
    const inline = renderMarkdown('[Brand text]{font="Brand Sans"}', {
      resolveFontStack,
    });
    expect(inline.warnings).toHaveLength(0);
    expect(inline.html).toContain(
      'font-family: &quot;DeckUpLibrary_font-id&quot;, &quot;Inter Variable&quot;, sans-serif',
    );
  });

  it('warns and falls back when an inline local font is unavailable', () => {
    const { html, warnings } = renderMarkdown('[Brand text]{font="Brand Sans"}', {
      resolveFontStack: () => undefined,
    });
    expect(html).not.toContain('font-family:');
    expect(html).not.toContain('{font=');
    expect(html).toContain('Brand text');
    expect(warnings.some((item) => item.message.includes('字体不可用'))).toBe(true);

    const block = renderMarkdown(`::: center font="Brand Sans"
# Fallback block
:::`, { resolveFontStack: () => undefined });
    expect(block.html).not.toContain('{');
    expect(block.html).toContain('ds-style-center');
    expect(block.html).toContain('Fallback block');
    expect(block.warnings.some((item) => item.message.includes('字体不可用'))).toBe(true);
  });

  it('does not apply an unclosed style container', () => {
    const { html, warnings } = renderMarkdown(`::: center
# Not applied
`);
    expect(html).not.toContain('ds-style-block');
    expect(html).toContain('::: center');
    expect(warnings.some((item) => item.code === 'STYLE_CONTAINER_UNCLOSED')).toBe(true);
  });

  it('reports an orphan closing line', () => {
    const { html, warnings } = renderMarkdown(':::\n# Text\n');
    expect(html).toContain(':::');
    expect(warnings.some((item) => item.code === 'STYLE_CONTAINER_ORPHAN_CLOSE')).toBe(true);
  });

  it('renders inline style fragments including nested inline Markdown', () => {
    const { html } = renderMarkdown(
      'Normal [**strong** fragment]{color="#ff0000" size="1.1" weight="700"} after.',
    );
    expect(html).toContain('<span style=');
    expect(html).toContain('<strong>strong</strong>');
    expect(html).toContain('color: #ff0000');
    expect(html).toContain('font-size: 1.1em');
  });

  it('does not apply an inline fragment with only invalid keys', () => {
    const { html, warnings } = renderMarkdown('[text]{unknown=value}');
    expect(html).not.toContain('ds-style-inline-open');
    expect(html).toContain('[text]{unknown=value}');
    expect(warnings.some((item) => item.message.includes('unknown'))).toBe(true);
  });

  it('does not recognize inline fragments across newlines', () => {
    const { html } = renderMarkdown('[line]\n{color=#ff0000}');
    expect(html).not.toContain('<span style');
  });
});

describe('link safety', () => {
  it('adds target and rel to external links', () => {
    const { html } = renderMarkdown('[Example](https://example.com)');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="https://example.com"');
  });

  it('allows internal anchor links', () => {
    const { html } = renderMarkdown('[Jump](#section)');
    expect(html).toContain('href="#section"');
  });

  it('removes unsupported protocols and reports them', () => {
    const { html, warnings } = renderMarkdown('[File](ftp://example.com/file)');
    expect(html).not.toContain('href="ftp://example.com/file"');
    expect(html).toContain('ds-link-blocked');
    expect(warnings.some((item) => item.code === 'LINK_PROTOCOL_BLOCKED')).toBe(true);
  });
});

describe('safe raw HTML whitelist', () => {
  it('allows line breaks, super/subscript, named anchors and restricted span styles', () => {
    const { html, warnings } = renderMarkdown(
      'line<br>next H<sup>2</sup>O x<sub>i</sub>\n\n' +
        '<a name="section-one"></a>\n\n' +
        '<a name="section-two"/>\n\n' +
        '<span style="color: #c00; line-height: 1.2; letter-spacing: 0.1em; kern: 0.02em; text-transform: uppercase">red</span>',
    );
    expect(warnings).toHaveLength(0);
    expect(html).toContain('line<br>next');
    expect(html).toContain('H<sup>2</sup>O');
    expect(html).toContain('x<sub>i</sub>');
    expect(html).toContain('<a name="section-one" data-ds-anchor="section-one"></a>');
    expect(html).toContain('<a name="section-two" data-ds-anchor="section-two"></a>');
    expect(html).toContain(
      '<span style="color: #c00; line-height: 1.2; letter-spacing: 0.1em; kern: 0.02em; text-transform: uppercase">red</span>',
    );
  });

  it('escapes scripts, iframes and unknown tags instead of emitting raw HTML', () => {
    const script = renderMarkdown('<script>alert(1)</script>');
    expect(script.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(script.html).not.toContain('<script>');
    expect(script.warnings.some((item) => item.code === 'HTML_TAG_BLOCKED')).toBe(true);

    const iframe = renderMarkdown('<iframe src="https://example.com"></iframe>');
    expect(iframe.html).not.toContain('<iframe');
    expect(iframe.html).toContain('&lt;iframe');

    const div = renderMarkdown('<div onclick="x">block</div>');
    expect(div.html).not.toContain('<div');
    expect(div.html).toContain('&lt;div');
  });

  it('drops event handlers and unsafe CSS declarations', () => {
    const result = renderMarkdown(
      '<span style="color: red; position: fixed; background: url(javascript:alert(1))" onclick="alert(1)">red</span>',
    );
    expect(result.html).toContain('<span style="color: red">red</span>');
    expect(result.html).not.toContain('onclick');
    expect(result.html).not.toContain('position');
    expect(result.html).not.toContain('url(');
    expect(result.warnings.some((item) => item.code === 'HTML_ATTRIBUTE_BLOCKED')).toBe(true);
    expect(result.warnings.some((item) => item.code === 'HTML_STYLE_BLOCKED')).toBe(true);
  });

  it('rejects invalid anchor names and removes comments', () => {
    const invalid = renderMarkdown('<a name="1bad" href="javascript:alert(1)">x</a>');
    expect(invalid.html).not.toContain('data-ds-anchor');
    expect(invalid.html).not.toContain('href="javascript:');
    expect(invalid.warnings.some((item) => item.code === 'HTML_ANCHOR_INVALID')).toBe(true);

    const comment = renderMarkdown('<!-- hidden -->\n\nVisible');
    expect(comment.html).not.toContain('hidden');
    expect(comment.html).toContain('Visible');
    expect(comment.warnings.some((item) => item.code === 'HTML_COMMENT_REMOVED')).toBe(true);
  });

  it('still blocks user-authored input markup while allowing generated task checkboxes', () => {
    const result = renderMarkdown('<input type="checkbox" checked>');
    expect(result.html).toContain('&lt;input');
    expect(result.warnings.some((item) => item.code === 'HTML_TAG_BLOCKED')).toBe(true);
  });

  it('escapes stray closing tags and spans without a safe style', () => {
    const stray = renderMarkdown('<span style="color:red">x</span></span>');
    expect(stray.html).toContain('<span style="color: red">x</span>');
    expect(stray.html).toContain('&lt;/span&gt;');
    expect(stray.warnings.some((item) => item.code === 'HTML_TAG_UNBALANCED')).toBe(true);

    const noStyle = renderMarkdown('<span>no style</span>');
    expect(noStyle.html).toContain('&lt;span&gt;no style&lt;/span&gt;');
    expect(noStyle.warnings.some((item) => item.code === 'HTML_STYLE_BLOCKED')).toBe(true);

    const unclosed = renderMarkdown('<span style="color:red">open');
    expect(unclosed.warnings.some((item) => item.code === 'HTML_TAG_UNCLOSED')).toBe(true);
  });

  it('does not treat raw HTML inside code as markup', () => {
    const result = renderMarkdown('`<span style="color:red">x</span>`');
    expect(result.html).toContain('&lt;span');
    expect(result.html).not.toContain('<span style=');
    expect(result.warnings).toHaveLength(0);
  });
});

describe('inline fragments helper', () => {
  it('renders inline markdown only', () => {
    const { html } = renderInlineMarkdown('**inline**');
    expect(html).toBe('<strong>inline</strong>');
  });
});
