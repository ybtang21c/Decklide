import { describe, expect, it } from 'vitest';
import { parseDeck } from './parser';
import { getSlideBuildStepCount, renderMarkdown } from '../markdown/render';

function footnoteEnv(deck: ReturnType<typeof parseDeck>, slideIndex: number) {
  return {
    footnoteDefinitions: deck.footnoteDefinitions,
    footnoteNumbers: deck.footnoteNumbers,
    footnoteSlideId: `dss${slideIndex}`,
  };
}

describe('cross-slide footnotes', () => {
  it('removes definitions, resolves cross-slide references and numbers by first document reference', () => {
    const deck = parseDeck(`# One

Alpha[^b] and[^a].

---

# Two

Beta[^a] again[^b].

[^a]: Note A

[^b]: Note B with continuation
    second line
`);
    expect(deck.footnoteNumbers).toEqual({ b: 1, a: 2 });
    expect(deck.footnoteDefinitions).toContain('[^a]: Note A');
    expect(deck.footnoteDefinitions).toContain('[^b]: Note B with continuation');
    expect(deck.slides[0].body).not.toContain('[^a]:');
    expect(deck.slides[0].renderBody).not.toContain('[^a]:');

    const first = renderMarkdown(deck.slides[0].renderBody, footnoteEnv(deck, 0));
    expect(first.html).toContain('href="#fndss0-n1"');
    expect(first.html).toContain('href="#fndss0-n2"');
    expect(first.html).toContain('Note B with continuation');
    expect(first.html).toContain('Note A');
    expect(first.html).toContain('id="fndss0-n1"');
    expect(first.html).toContain('id="fndss0-n2"');

    const second = renderMarkdown(deck.slides[1].renderBody, footnoteEnv(deck, 1));
    // The second page references A then B, but its footnote list is ordered
    // by the document-wide number (B = 1, A = 2).
    expect(second.html.indexOf('Note B with continuation')).toBeLessThan(
      second.html.indexOf('Note A'),
    );
    expect(second.html).not.toContain('id="fndss0-n1"');
    expect(second.html).toContain('id="fndss1-n1"');
    expect(second.html).toContain('id="fndss1-n2"');
  });

  it('marks generated footnote list items with document-wide numbers', () => {
    const deck = parseDeck(`# One

A[^first].

---

# Two

B[^second].

---

# Three

Only B[^second].

[^first]: First note

[^second]: Second note
`);
    const third = renderMarkdown(deck.slides[2].renderBody, footnoteEnv(deck, 2));
    expect(third.html).toContain('value="2"');
    expect(third.html).toContain('[2]');
  });

  it('reports duplicate and unresolved labels while ignoring protected content', () => {
    const deck = parseDeck(`# One

Ref[^a] and[^missing].

[^a]: first
[^a]: second

\`\`\`
[^code]
[^a]: not a definition
\`\`\`

\`[^inline]\`

$[^math]$
`);
    expect(deck.footnoteNumbers).toEqual({ a: 1 });
    expect(deck.warnings.some((item) => item.code === 'FOOTNOTE_DUPLICATE_LABEL')).toBe(true);
    expect(deck.warnings.some((item) => item.code === 'FOOTNOTE_REFERENCE_UNRESOLVED')).toBe(true);
    expect(deck.footnoteDefinitions).not.toContain('not a definition');
    const html = renderMarkdown(deck.slides[0].renderBody, footnoteEnv(deck, 0)).html;
    expect(html).toContain('[^missing]');
  });

  it('keeps footnote definition content out of the build sequence', () => {
    const deck = parseDeck(`builds: all

# Slide

Text[^a] here.

[^a]: footnote content

More text.
`);
    const slide = deck.slides[0];
    expect(getSlideBuildStepCount(slide.renderBody, 'all', false)).toBe(2);
    const result = renderMarkdown(slide.renderBody, {
      builds: 'all',
      ...footnoteEnv(deck, 0),
    });
    expect(result.buildSteps).toBe(2);
    expect(result.html).not.toContain('data-ds-build-step="2">footnote');
  });
});

describe('document anchors and internal links', () => {
  it('keeps anchor-only raw HTML out of the build sequence', () => {
    const deck = parseDeck(`builds: all

# Slide

<a name="one"></a>

<a name="two"/>

Visible paragraph.
`);
    const slide = deck.slides[0];
    expect(getSlideBuildStepCount(slide.renderBody, 'all', false)).toBe(1);
    const result = renderMarkdown(slide.renderBody, {
      builds: 'all',
      ...footnoteEnv(deck, 0),
      anchorTargets: deck.anchorTargets,
    });
    expect(result.buildSteps).toBe(1);
    expect(result.html).toContain('data-ds-anchor="one"');
    expect(result.html).toContain('data-ds-anchor="two"');
  });

  it('indexes unique anchors and marks resolved links for navigation', () => {
    const deck = parseDeck(`# One

<a name="target"></a>

Jump [there](#target).

---

# Two

<a name="target-two"/>

[There](#target)
`);
    expect(deck.anchorTargets).toEqual({ target: 0, 'target-two': 1 });
    const html = renderMarkdown(deck.slides[0].renderBody, {
      anchorTargets: deck.anchorTargets,
    }).html;
    expect(html).toContain('data-ds-anchor="target"');
    expect(html).toContain('data-ds-anchor-target="0"');
    expect(html).toContain('data-ds-anchor-id="target"');
  });

  it('reports duplicate and unresolved targets and ignores code/math content', () => {
    const deck = parseDeck(`# One

<a name="dup"></a>

[bad](#missing) [dup](#dup)

<a name="dup"></a>

\`\`\`
<a name="code-anchor"></a>
[code](#dup)
\`\`\`

$[math](#dup)$
`);
    expect(deck.anchorTargets).toEqual({});
    expect(deck.warnings.some((item) => item.code === 'ANCHOR_DUPLICATE_NAME')).toBe(true);
    expect(deck.warnings.some((item) => item.code === 'ANCHOR_LINK_UNRESOLVED')).toBe(true);
    expect(deck.warnings.some((item) => item.code === 'ANCHOR_LINK_AMBIGUOUS')).toBe(true);
    const html = renderMarkdown(deck.slides[0].renderBody, {
      anchorTargets: deck.anchorTargets,
    }).html;
    expect(html).toContain('ds-link-blocked');
    expect(html).not.toContain('data-ds-anchor-target');
  });
});
