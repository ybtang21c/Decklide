import { describe, expect, it } from 'vitest';
import { parseDeck } from '../deck/parser';
import { parseCodeHighlightSpec } from '../deck/codeHighlight';
import type { CodeHighlightSpec } from '../deck/codeHighlight';
import { getSlideBuildStepCount, renderMarkdown } from './render';
import { codeStateIndexAtStep } from '../deck/buildRuntime';

function buildStepAttrs(html: string): number[] {
  return Array.from(html.matchAll(/data-ds-build-step="(\d+)"/g), (match) =>
    Number(match[1]),
  );
}

function resolveAsset(src: string): string | undefined {
  if (src === 'img.png') return 'blob:img.png';
  return undefined;
}

describe('column layout commands', () => {
  it('keeps clean slide text and renders column groups in source order', () => {
    const deck = parseDeck(`# Head

before

[.column]
left **one**

[.column: width(2)]
right two

[.end-columns]
after

[.column]
second group

[.column]
second right
`);
    const slide = deck.slides[0];
    expect(slide.body).not.toContain('DS_LAYOUT');
    expect(slide.body).not.toContain('[.column');
    expect(slide.renderBody).toContain('DS_LAYOUT');
    const { html, warnings } = renderMarkdown(slide.renderBody);
    expect(warnings).toEqual([]);
    expect(html).toContain('class="ds-columns"');
    expect((html.match(/class="ds-column"/g) ?? []).length).toBe(4);
    expect((html.match(/class="ds-column-inner"/g) ?? []).length).toBe(4);
    expect(html).toContain('--ds-column-weight: 2');
    expect(html).toContain('before');
    expect(html).toContain('after');
    expect(html.indexOf('before')).toBeLessThan(html.indexOf('ds-columns'));
    expect(html.indexOf('after')).toBeGreaterThan(html.indexOf('ds-columns'));
  });

  it('marks only the trailing unclosed column group as open to the slide end', () => {
    const deck = parseDeck(`[.column]
first

[.column]
second

[.end-columns]

after

[.column]
third

[.column]
fourth
`);
    const { html } = renderMarkdown(deck.slides[0].renderBody);
    expect(html.match(/data-ds-columns-open="true"/g) ?? []).toHaveLength(1);
    const openAt = html.indexOf('data-ds-columns-open="true"');
    expect(openAt).toBeGreaterThan(html.indexOf('after'));
    expect(html.slice(0, openAt)).not.toContain('data-ds-columns-open');
  });

  it('reports invalid widths and unmatched end-columns while removing command text', () => {
    const deck = parseDeck(`[.column: width(30)]
content

[.end-columns]

[.end-columns]
`);
    const slide = deck.slides[0];
    expect(deck.warnings.some((item) => item.message.includes('宽度超过建议上限'))).toBe(true);
    expect(deck.warnings.some((item) => item.message.includes('不在有效分栏区'))).toBe(true);
    expect(slide.body).not.toContain('end-columns');
    expect(renderMarkdown(slide.renderBody).html).toContain('--ds-column-weight: 20');
  });

  it('leaves column commands inside a blockquote as content', () => {
    const deck = parseDeck(`> [.column]
> nested content
`);
    expect(deck.warnings.some((item) => item.code === 'INVALID_COMMAND')).toBe(false);
    expect(deck.slides[0].renderBody).not.toContain('DS_LAYOUT');
  });
});

describe('code highlighter builds', () => {
  it('plans later highlight states as steps and ships final active lines', () => {
    const deck = parseDeck(`[.code-highlight: none]
[.code-highlight: 2]
[.code-highlight: 2-3]

\`\`\`python
a = 1
b = 2
c = 3
\`\`\`
`);
    const slide = deck.slides[0];
    expect(deck.warnings).toEqual([]);
    expect(getSlideBuildStepCount(slide.renderBody, false, false)).toBe(2);

    const result = renderMarkdown(slide.renderBody);
    expect(result.buildSteps).toBe(2);
    expect(result.html).toContain('ds-code--focused');
    expect(result.html).toContain('data-ds-code-specs');
    expect(result.html).toContain('data-ds-code-extra-steps="[1,2]"');
    expect(buildStepAttrs(result.html)).toEqual([]);
    expect((result.html.match(/ds-code-line--active/g) ?? []).length).toBe(2);
    expect(result.warnings).toEqual([]);

    const specs: CodeHighlightSpec[] = [
      { mode: 'none', ranges: [] },
      { mode: 'lines', ranges: [{ start: 2, end: 2 }] },
      { mode: 'lines', ranges: [{ start: 2, end: 3 }] },
    ];
    expect(codeStateIndexAtStep(specs, [1, 2], 0)).toBe(0);
    expect(codeStateIndexAtStep(specs, [1, 2], 1)).toBe(1);
    expect(codeStateIndexAtStep(specs, [1, 2], 2)).toBe(2);
    expect(codeStateIndexAtStep(specs, [1, 2], 'final')).toBe(2);
  });

  it('interleaves every list-item build with code highlight steps by source order', () => {
    const deck = parseDeck(`[.build-lists: all]

- one
- two

[.code-highlight: none]
[.code-highlight: 2]

\`\`\`python
a = 1
b = 2
\`\`\`

- three
`);
    const slide = deck.slides[0];
    expect(getSlideBuildStepCount(slide.renderBody, false, 'all')).toBe(4);
    const result = renderMarkdown(slide.renderBody, { buildLists: 'all' });
    expect(result.buildSteps).toBe(4);
    expect(buildStepAttrs(result.html)).toEqual([1, 2, 4]);
    expect(result.html.match(/<li data-ds-build-step=/g)?.length).toBe(3);
    expect(result.html).toContain('data-ds-code-extra-steps="[3]"');
    expect(result.html).not.toContain('ds-build-hidden');
    expect((result.html.match(/ds-code-line--active/g) ?? []).length).toBe(1);
  });

  it('reports highlight ranges that exceed the code block', () => {
    const deck = parseDeck(`[.code-highlight: 99]

\`\`\`text
only one line
\`\`\`
`);
    const slide = deck.slides[0];
    const result = renderMarkdown(slide.renderBody);
    expect(getSlideBuildStepCount(slide.renderBody, false, false)).toBe(0);
    expect(result.warnings.some((item) => item.code === 'CODE_HIGHLIGHT')).toBe(true);
    expect(result.html).not.toContain('ds-code--focused');
  });

  it('reports highlight commands that are not adjacent to a fence', () => {
    const deck = parseDeck(`[.code-highlight: 2]

A paragraph between the command and the fence.

\`\`\`text
one
two
\`\`\`
`);
    const slide = deck.slides[0];
    const result = renderMarkdown(slide.renderBody);
    expect(result.warnings.some((item) => item.message.includes('紧邻目标围栏'))).toBe(true);
    expect(getSlideBuildStepCount(slide.renderBody, false, false)).toBe(0);
  });

  it('parses none, all and ranges', () => {
    expect(parseCodeHighlightSpec('none').spec?.mode).toBe('none');
    expect(parseCodeHighlightSpec('all').spec?.mode).toBe('all');
    expect(parseCodeHighlightSpec('2, 6-8').spec).toEqual({
      mode: 'lines',
      ranges: [
        { start: 2, end: 2 },
        { start: 6, end: 8 },
      ],
    });
    expect(parseCodeHighlightSpec('0').spec).toBeUndefined();
    expect(parseCodeHighlightSpec('8-2').error).toBeTruthy();
    expect(parseCodeHighlightSpec('none, 2').error).toBeTruthy();
  });
});

describe('generalized builds and list grouping', () => {
  it('builds content blocks, whole tables and nested list items while preserving direct item content', () => {
    const deck = parseDeck(`[.builds: all]

# Main title

Intro paragraph.

- parent
  item paragraph

  \`\`\`js
  const inItem = 1;
  \`\`\`

  - child
    child paragraph

| A | B |
|---|---|
| 1 | 2 |

Tail paragraph.
`);
    const slide = deck.slides[0];
    expect(deck.warnings).toEqual([]);
    expect(getSlideBuildStepCount(slide.renderBody, 'all', false)).toBe(5);
    const result = renderMarkdown(slide.renderBody, { builds: 'all' });
    expect(result.buildSteps).toBe(5);
    expect(buildStepAttrs(result.html)).toEqual([1, 2, 3, 4, 5]);
    expect(result.html).not.toMatch(/<h1[^>]*data-ds-build-step/);
    expect(result.html).toContain('<li data-ds-build-step="2">');
    expect(result.html).toContain('<li data-ds-build-step="3">');
    expect(result.html).toContain('<table data-ds-build-step="4">');
    expect(result.html.match(/data-ds-build-step=/g)?.length).toBe(5);
  });

  it('gives standalone media nodes their own steps but groups inline media with their paragraph', () => {
    const deck = parseDeck(`[.builds: all]

Before ![inline](img.png) text.

![inline](img.png)

![inline](img.png)
![inline](img.png)

After.
`);
    const slide = deck.slides[0];
    expect(getSlideBuildStepCount(slide.renderBody, 'all', false)).toBe(5);
    const result = renderMarkdown(slide.renderBody, {
      builds: 'all',
      resolveAsset,
    });
    expect(result.buildSteps).toBe(5);
    expect(buildStepAttrs(result.html)).toEqual([1, 2, 3, 4, 5]);
    expect(result.html.match(/class="ds-media ds-media--/g)?.length).toBe(4);
    expect(result.html).toContain('ds-media-group--inline');
    expect(result.html).toContain('Before');
    expect(result.html).toContain('After.');
  });

  it('gives builds precedence over build-lists and skips the main title', () => {
    const deck = parseDeck(`[.builds: all]
[.build-lists: all]

# Title

Paragraph.

- item
`);
    const slide = deck.slides[0];
    expect(getSlideBuildStepCount(slide.renderBody, 'all', 'all')).toBe(2);
    const result = renderMarkdown(slide.renderBody, {
      builds: 'all',
      buildLists: 'all',
    });
    expect(buildStepAttrs(result.html)).toEqual([1, 2]);
    expect(result.html.match(/data-ds-build-step=/g)?.length).toBe(2);
    expect(result.html).toContain('<li data-ds-build-step="2">');
  });

  it('builds every nested list item in build-lists mode while leaving outside blocks static', () => {
    const deck = parseDeck(`[.build-lists: all]

Outside paragraph.

- parent

  - child

- second
`);
    const slide = deck.slides[0];
    expect(getSlideBuildStepCount(slide.renderBody, false, 'all')).toBe(3);
    const result = renderMarkdown(slide.renderBody, {
      builds: false,
      buildLists: 'all',
    });
    expect(buildStepAttrs(result.html)).toEqual([1, 2, 3]);
    expect(result.html).toContain('<li data-ds-build-step="1">');
    expect(result.html).toContain('<li data-ds-build-step="2">');
    expect(result.html).toContain('<li data-ds-build-step="3">');
    expect(result.html).toContain('<p>Outside paragraph.</p>');
  });

  it('keeps the first content unit visible initially for notFirst', () => {
    const deck = parseDeck(`[.builds: notFirst]

# Title

First paragraph.

Second paragraph.
`);
    const slide = deck.slides[0];
    expect(getSlideBuildStepCount(slide.renderBody, 'notFirst', false)).toBe(1);
    const result = renderMarkdown(slide.renderBody, { builds: 'notFirst' });
    expect(buildStepAttrs(result.html)).toEqual([0, 1]);
    expect(result.html).toContain('First paragraph.');
    expect(result.html).toContain('Second paragraph.');
  });
});

describe('media option separators', () => {
  it('accepts top-level commas and whitespace as equivalent separators', () => {
    const comma = renderMarkdown('![inline,100%](img.png)', {
      resolveAsset,
      remoteImagesAllowed: false,
    });
    const spaces = renderMarkdown('![inline 100%](img.png)', {
      resolveAsset,
      remoteImagesAllowed: false,
    });
    expect(comma.html).toContain('ds-media--inline');
    expect(comma.html).toContain('ds-media--percent');
    expect(comma.html).toContain('--ds-media-scale: 1');
    expect(spaces.html).toContain('--ds-media-scale: 1');
    expect(comma.warnings.some((item) => item.code === 'MEDIA_ACCESSIBILITY')).toBe(true);
  });

  it('keeps commas inside parentheses as part of a token', () => {
    const result = renderMarkdown(
      '![left, 50%, alt(Chart, left panel)](img.png)',
      { resolveAsset, remoteImagesAllowed: false },
    );
    expect(result.html).toContain('ds-media--left');
    expect(result.html).toContain('--ds-media-scale: 0.5');
    expect(result.html).toContain('alt="Chart, left panel"');
    expect(result.warnings.some((item) => item.message.includes('alt('))).toBe(false);
  });
});


describe('source list numbering', () => {
  it('preserves source numbers for the next ordered list and then returns to default', () => {
    const deck = parseDeck(`[.use-source-list-numbering]

5. five
7. seven
9. nine

After the numbered list.

1. normal one
1. normal two
`);
    const slide = deck.slides[0];
    expect(deck.warnings).toEqual([]);
    expect(slide.body).not.toContain('DS_LAYOUT');
    const { html } = renderMarkdown(slide.renderBody);
    expect(html).toContain('<ol start="5">');
    expect(html).toContain('<li value="5">');
    expect(html).toContain('<li value="7">');
    expect(html).toContain('<li value="9">');
    // The following list is not affected by the command.
    expect(html).toContain('<li>normal one</li>');
    expect((html.match(/<li value=/g) ?? []).length).toBe(3);
  });

  it('rejects an unexpected value and leaves regular lists alone', () => {
    const deck = parseDeck(`[.use-source-list-numbering: yes]

1. one
3. three
`);
    expect(deck.warnings.some((item) => item.message.includes('不接受值'))).toBe(true);
    const { html } = renderMarkdown(deck.slides[0].renderBody);
    expect(html).not.toContain('<li value=');
  });
});
