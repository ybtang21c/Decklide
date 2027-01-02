import { describe, expect, it } from 'vitest';
import { parseDeck } from '../deck/parser';
import type { Deck, Slide } from '../deck/types';
import type { FontRuntimeSnapshot } from '../fonts/runtime';
import type { RenderEnv } from '../markdown/env';
import { getBuiltinTheme } from '../themes/builtins';
import type { DeckTheme } from '../themes/schema';
import { buildSlideSceneKey, shiftWarningLines } from './slideSceneKey';

const quartoEntry = getBuiltinTheme('Quarto', 1);
if (!quartoEntry) throw new Error('Quarto theme is unavailable');
const quartoTheme: DeckTheme = quartoEntry.theme;
const themeEntry = getBuiltinTheme('Kestrel', 1);
if (!themeEntry) throw new Error('Kestrel theme is unavailable');
const theme: DeckTheme = themeEntry.theme;
const fontRuntime: FontRuntimeSnapshot = {
  ready: true,
  systemFonts: [],
  importedFonts: [],
  loadedImportedFontIds: [],
  errors: [],
};
const renderEnv: RenderEnv = {};

function slideByTitle(deck: Deck, title: string): Slide {
  const slide = deck.slides.find((item) => item.title === title);
  if (!slide) throw new Error(`Slide not found: ${title}`);
  return slide;
}

function keyFor(deck: Deck, slide: Slide): string {
  return buildSlideSceneKey({
    deck,
    slide,
    theme,
    renderEnv,
    fontRuntime,
    footerText:
      slide.settings.footer === null
        ? undefined
        : slide.settings.footer ?? deck.settings.footer,
    autoscale: slide.settings.autoscale ?? deck.settings.autoscale,
    minAutoscale: 0.55,
    baseWidth: 1280,
    baseHeight: 720,
  });
}

describe('buildSlideSceneKey', () => {
  it('is stable across a full reparse of unchanged source', () => {
    const source = `# One

Alpha

---

# Two

Beta`;
    const first = parseDeck(source);
    const second = parseDeck(source);

    expect(keyFor(first, first.slides[0])).toBe(
      keyFor(second, second.slides[0]),
    );
    expect(keyFor(first, first.slides[1])).toBe(
      keyFor(second, second.slides[1]),
    );
  });

  it('ignores source line offsets, slide ordinals, page number settings and title changes', () => {
    const original = parseDeck(`# One

Alpha

---

# Two

Body`);

    const edited = parseDeck(`title: Changed document title
slidenumbers: true
slidecount: true

# Inserted

New first page.

---

# One

Alpha

---

# Two

Body`);

    const originalTwo = slideByTitle(original, 'Two');
    const editedTwo = slideByTitle(edited, 'Two');
    expect(editedTwo.startLine).not.toBe(originalTwo.startLine);
    expect(editedTwo.ordinal).not.toBe(originalTwo.ordinal);
    expect(editedTwo.id).toBe(originalTwo.id);
    expect(keyFor(edited, editedTwo)).toBe(keyFor(original, originalTwo));

    const pageLabelDeck = parseDeck(`[.slidenumbers: true]

# Page

Body`);
    const styledDeck = parseDeck(`[.text: text-scale(1.2)]

# Page

Body`);
    const plainDeck = parseDeck(`# Page

Body`);
    expect(slideByTitle(pageLabelDeck, 'Page').settings.slideNumbers).toBe(true);
    expect(slideByTitle(styledDeck, 'Page').settings.text?.textScale).toBe(1.2);
    expect(keyFor(pageLabelDeck, slideByTitle(pageLabelDeck, 'Page'))).toBe(
      keyFor(plainDeck, slideByTitle(plainDeck, 'Page')),
    );
    expect(keyFor(styledDeck, slideByTitle(styledDeck, 'Page'))).not.toBe(
      keyFor(plainDeck, slideByTitle(plainDeck, 'Page')),
    );
  });

  it('keeps a link page key stable when its anchor target moves', () => {
    const original = parseDeck(`# Link

[Go](#dest).

---

# Destination

<a name="dest"></a>`);
    const reordered = parseDeck(`# Destination

<a name="dest"></a>

---

# Link

[Go](#dest).`);

    const originalLink = slideByTitle(original, 'Link');
    const reorderedLink = slideByTitle(reordered, 'Link');
    expect(original.anchorTargets.dest).not.toBe(reordered.anchorTargets.dest);
    expect(keyFor(reordered, reorderedLink)).toBe(
      keyFor(original, originalLink),
    );
  });

  it('changes a link page key when its anchor target becomes invalid', () => {
    const valid = parseDeck(`# Link

[Go](#dest).

---

# Destination

<a name="dest"></a>`);
    const invalid = parseDeck(`# Link

[Go](#dest).

---

# Destination

No anchor now.`);

    expect(keyFor(invalid, slideByTitle(invalid, 'Link'))).not.toBe(
      keyFor(valid, slideByTitle(valid, 'Link')),
    );
  });

  it('invalidates footnote pages but not normal pages when footnote definitions change', () => {
    const original = parseDeck(`# Normal

Plain text.

---

# Notes

A note[^a].

---

# Definitions

[^a]: Footnote text.`);
    const edited = parseDeck(`# Normal

Plain text.

---

# Notes

A note[^a].

---

# Definitions

[^a]: Footnote text changed.`);

    expect(keyFor(edited, slideByTitle(edited, 'Normal'))).toBe(
      keyFor(original, slideByTitle(original, 'Normal')),
    );
    expect(keyFor(edited, slideByTitle(edited, 'Notes'))).not.toBe(
      keyFor(original, slideByTitle(original, 'Notes')),
    );
    expect(keyFor(edited, slideByTitle(edited, 'Definitions'))).toBe(
      keyFor(original, slideByTitle(original, 'Definitions')),
    );
  });

  it('ignores unrelated anchor-registry changes for a footnote page', () => {
    const original = parseDeck(`# Notes

A note[^a].

---

# Definitions

<a name="dest"></a>

[^a]: Link [target](#dest).

---

# Extra

Nothing.`);
    const edited = parseDeck(`# Notes

A note[^a].

---

# Definitions

<a name="dest"></a>
<a name="unrelated"></a>

[^a]: Link [target](#dest).

---

# Extra

Nothing.`);

    const notes = slideByTitle(original, 'Notes');
    const editedNotes = slideByTitle(edited, 'Notes');
    expect(editedNotes.anchorLinkTargets).toEqual(['dest']);
    expect(keyFor(edited, editedNotes)).toBe(keyFor(original, notes));
  });

  it('invalidates on theme, resolver, font, footer, autoscale and dimensions changes', () => {
    const deck = parseDeck(`# Page

Body.`);
    const slide = slideByTitle(deck, 'Page');
    const base = {
      deck,
      slide,
      theme,
      renderEnv,
      fontRuntime,
      footerText: undefined,
      autoscale: true,
      minAutoscale: 0.55,
      baseWidth: 1280,
      baseHeight: 720,
    };
    const baseKey = buildSlideSceneKey(base);
    const variants = [
      { theme: quartoTheme },
      { renderEnv: {} },
      { fontRuntime: { ...fontRuntime } },
      { footerText: 'A footer' },
      { autoscale: false },
      { minAutoscale: 0.5 },
      { baseWidth: 1024 },
      { baseHeight: 768 },
    ];
    for (const variant of variants) {
      expect(buildSlideSceneKey({ ...base, ...variant })).not.toBe(baseKey);
    }
  });

  it('invalidates when its own visible inputs change', () => {
    const original = parseDeck(`# Page

Body with [link](#dest).

---

# Target

<a name="dest"></a>`);
    const edited = parseDeck(`# Page

Body with a changed paragraph and [link](#dest).

---

# Target

<a name="dest"></a>`);

    expect(keyFor(edited, slideByTitle(edited, 'Page'))).not.toBe(
      keyFor(original, slideByTitle(original, 'Page')),
    );
  });
});

describe('shiftWarningLines', () => {
  it('shifts only warnings with a line and leaves undefined lines alone', () => {
    const warnings = [
      { code: 'A', message: 'no line' },
      { code: 'B', message: 'with line', line: 10 },
    ];
    expect(shiftWarningLines(warnings, 5)).toEqual([
      { code: 'A', message: 'no line' },
      { code: 'B', message: 'with line', line: 15 },
    ]);
    expect(shiftWarningLines(warnings, 0)).toBe(warnings);
  });
});
