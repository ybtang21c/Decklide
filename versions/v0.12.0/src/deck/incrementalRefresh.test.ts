import { describe, expect, it } from 'vitest';
import { parseDeck } from './parser';
import { renderMarkdown } from '../markdown/render';
import {
  footnoteSlidePrefix,
  normalizeSlideSceneBody,
} from './slideIdentity';

function slideByTitle(deck: ReturnType<typeof parseDeck>, title: string) {
  const slide = deck.slides.find((item) => item.title === title);
  if (!slide) throw new Error(`Slide not found: ${title}`);
  return slide;
}

describe('stable slide identity', () => {
  it('keeps ids for content-identical pages across insertion and reorder', () => {
    const original = parseDeck(`# A

Alpha

---

# B

Beta

---

# C

Gamma`);

    const edited = parseDeck(`# New

New page

---

# C

Gamma

---

# A

Alpha

---

# B

Beta`);

    expect(slideByTitle(edited, 'A').id).toBe(slideByTitle(original, 'A').id);
    expect(slideByTitle(edited, 'B').id).toBe(slideByTitle(original, 'B').id);
    expect(slideByTitle(edited, 'C').id).toBe(slideByTitle(original, 'C').id);
    expect(slideByTitle(edited, 'New').id).not.toBe(
      slideByTitle(original, 'A').id,
    );
    expect(new Set(edited.slides.map((slide) => slide.id)).size).toBe(
      edited.slides.length,
    );
  });

  it('keeps stable footnote DOM prefixes while other pages move', () => {
    const original = parseDeck(`# Notes

Text[^shared].

---

# Middle

A middle page.

[^shared]: Shared note.`);

    const edited = parseDeck(`# Inserted

New first page.

---

# Notes

Text[^shared].

---

# Middle

A middle page.

[^shared]: Shared note.`);

    const originalNotes = slideByTitle(original, 'Notes');
    const editedNotes = slideByTitle(edited, 'Notes');
    expect(editedNotes.id).toBe(originalNotes.id);
    expect(footnoteSlidePrefix(editedNotes)).toBe(
      footnoteSlidePrefix(originalNotes),
    );
    expect(footnoteSlidePrefix(editedNotes)).not.toContain('dss0');
    expect(editedNotes.usesFootnotes).toBe(true);
    expect(slideByTitle(edited, 'Middle').usesFootnotes).toBe(false);
  });

  it('gives duplicate visible bodies distinct ids', () => {
    const deck = parseDeck(`# Same

Repeated.

---

# Same

Repeated.`);

    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[0].id).not.toBe(deck.slides[1].id);
  });
});

describe('per-slide render dependencies', () => {
  it('marks regular and inline footnotes but not definition-only pages', () => {
    const deck = parseDeck(`# Normal

No note here.

---

# Reference

Text[^a].

---

# Inline

Inline ^[see [the target](#inline-target)].

---

# Definitions

[^a]: Cross-page note.`);

    expect(deck.slides.map((slide) => slide.usesFootnotes)).toEqual([
      false,
      true,
      true,
      false,
    ]);

    const inline = slideByTitle(deck, 'Inline');
    expect(inline.anchorLinkTargets).toContain('inline-target');

    const reference = slideByTitle(deck, 'Reference');
    expect(reference.anchorLinkTargets).toEqual([]);
  });

  it('includes links from referenced footnote definitions only', () => {
    const deck = parseDeck(`# Reference

Read[^used].

---

# Definitions

[^used]: See [used target](#used-target).

[^spare]: See [spare target](#spare-target).`);

    const reference = slideByTitle(deck, 'Reference');
    expect(reference.usesFootnotes).toBe(true);
    expect(reference.anchorLinkTargets).toEqual(['used-target']);
    expect(reference.anchorLinkTargets).not.toContain('spare-target');

    const definitions = slideByTitle(deck, 'Definitions');
    expect(definitions.usesFootnotes).toBe(false);
  });

  it('includes body, footer and footnote link targets', () => {
    const deck = parseDeck(`footer: Footer [to destination](#footer-target)

# Body

Body [link](#body-target). Notes[^a].

---

# Definitions

<a name="body-target"></a>
<a name="footer-target"></a>
<a name="footnote-target"></a>

[^a]: Footnote [link](#footnote-target).`);

    const body = slideByTitle(deck, 'Body');
    expect(body.anchorLinkTargets).toEqual([
      'body-target',
      'footer-target',
      'footnote-target',
    ]);
  });

  it('does not depend on an unrelated anchor', () => {
    const deck = parseDeck(`# Link

[Go](#dest).

---

# Destination

<a name="dest"></a>

<a name="other"></a>`);

    const link = slideByTitle(deck, 'Link');
    expect(link.anchorLinkTargets).toEqual(['dest']);
    expect(link.anchorLinkTargets).not.toContain('other');
  });
});

describe('separator-blank normalization', () => {
  it('strips only leading and trailing blank lines', () => {
    const normalized = normalizeSlideSceneBody('\n# Two\n\nBody\n');
    expect(normalized).toEqual({ text: '# Two\n\nBody', leadingBlankLines: 1 });
    expect(normalizeSlideSceneBody('# Two\n\nBody').text).toBe('# Two\n\nBody');
  });

  it('does not change Markdown output when only separator blank lines differ', () => {
    const samples = [
      '# Two\n\nBody',
      '- one\n- two',
      "```ts\nconst value = 1;\n```",
      '| A | B |\n| --- | --- |\n| 1 | 2 |',
    ];
    for (const sample of samples) {
      const leading = renderMarkdown(`\n${sample}\n`, {}).html;
      expect(leading).toBe(renderMarkdown(sample, {}).html);
    }
  });

  it('anchors warnings at the first content line, not the separator line', () => {
    const source = '# A\n\nAlpha\n\n---\n\n# B\n\nBeta';
    const deck = parseDeck(source);
    const expectedLine = source.split('\n').findIndex((line) => line === '# B');
    expect(deck.slides[1].warningBaseLine).toBe(expectedLine);
  });
});
