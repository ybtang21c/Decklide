import { describe, expect, it } from 'vitest';
import { parseDeck, parseThemeSelection } from './parser';

function slideBodies(source: string): string[] {
  return parseDeck(source).slides.map((slide) => slide.body);
}

describe('metadata and theme selection', () => {
  it('parses YAML frontmatter and global settings', () => {
    const deck = parseDeck(`---
title: Sample deck
theme: Folio, 2
autoscale: true
slidecount: true
aspect-ratio: 16:10
footer: Footer text
---

# Hello

---

# World
`);
    expect(deck.settings.title).toBe('Sample deck');
    expect(deck.settings.themeName).toBe('Folio');
    expect(deck.settings.themeSwatch).toBe(2);
    expect(deck.settings.slideCount).toBe(true);
    expect(deck.settings.aspectRatio).toBe('16:10');
    expect(deck.settings.footer).toBe('Footer text');
    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[0].title).toBe('Hello');
    expect(deck.slides[1].title).toBe('World');
  });

  it('lets old global commands override YAML even when they appear before it', () => {
    const deck = parseDeck(`theme: Monolith, 2
---
theme: Folio, 1
autoscale: true
---
# Slide
`);
    expect(deck.settings.themeName).toBe('Monolith');
    expect(deck.settings.themeSwatch).toBe(2);
    expect(deck.warnings.some((item) => item.code === 'GLOBAL_SETTING_CONFLICT')).toBe(true);
  });

  it('parses old global commands after YAML', () => {
    const deck = parseDeck(`---
theme: Folio, 1
---
footer: Command footer
# Slide
`);
    expect(deck.settings.footer).toBe('Command footer');
    expect(deck.slides[0].body.startsWith('# Slide')).toBe(true);
  });

  it('parses frontmatter not at top of file only when it is in the metadata header', () => {
    const deck = parseDeck(`# Body

---
title: Not header
---
`);
    expect(deck.settings.title).toBeUndefined();
    expect(deck.slides).toHaveLength(1);
    expect(deck.slides[0].body).toContain('title: Not header');
  });

  it('reports malformed YAML and leaves it as body content', () => {
    const deck = parseDeck(`---
title: [unclosed
---
# Body
`);
    expect(deck.settings.title).toBeUndefined();
    expect(deck.warnings.some((item) => item.code === 'YAML_SYNTAX_ERROR')).toBe(true);
    expect(deck.slides[0].body).toContain('title: [unclosed');
  });

  it('does not swallow non-mapping YAML frontmatter', () => {
    const deck = parseDeck(`---
- one
- two
---
# Body
`);
    expect(deck.warnings.some((item) => item.code === 'YAML_NOT_MAPPING')).toBe(true);
    expect(deck.slides[0].body).toContain('- one');
  });

  it('reports invalid global values and falls back to defaults', () => {
    const deck = parseDeck(`---
autoscale: "not-a-bool"
aspect-ratio: 9:1
theme: ""
---
# Body
`);
    expect(deck.settings.autoscale).toBe(true);
    expect(deck.settings.aspectRatio).toBe('16:9');
    expect(deck.warnings.filter((item) => item.code === 'INVALID_GLOBAL_SETTING').length).toBeGreaterThanOrEqual(3);
  });

  it('accepts new and custom aspect ratios from YAML and legacy headers', () => {
    const portrait = parseDeck(`---
aspect-ratio: 3:4
---
# Portrait
`);
    expect(portrait.settings.aspectRatio).toBe('3:4');

    const custom = parseDeck(`aspect-ratio: 21:9
# Cinema
`);
    expect(custom.settings.aspectRatio).toBe('21:9');

    const equivalent = parseDeck(`---
aspect-ratio: 32:18
---
# Equivalent
`);
    expect(equivalent.settings.aspectRatio).toBe('32:18');

    const overridden = parseDeck(`---
aspect-ratio: 3:4
---
aspect-ratio: 21:9
# Override
`);
    expect(overridden.settings.aspectRatio).toBe('21:9');
  });

  it('rejects decimal and out-of-range aspect ratios without changing the source', () => {
    const decimal = parseDeck(`---
aspect-ratio: 16.5:9
---
# Body
`);
    expect(decimal.settings.aspectRatio).toBe('16:9');
    expect(decimal.warnings.some((item) => item.code === 'INVALID_GLOBAL_SETTING')).toBe(true);

    const tooWide = parseDeck(`aspect-ratio: 5:1
# Body
`);
    expect(tooWide.settings.aspectRatio).toBe('16:9');
    expect(tooWide.warnings.length).toBeGreaterThan(0);
  });

  it('keeps a valid YAML ratio when a legacy header value is invalid', () => {
    const deck = parseDeck(`---
aspect-ratio: 3:4
---
aspect-ratio: 5:1
# Body
`);
    expect(deck.settings.aspectRatio).toBe('3:4');
    expect(deck.warnings.some((item) => item.code === 'INVALID_GLOBAL_SETTING')).toBe(true);
  });

  it('parses theme selection with and without swatch', () => {
    expect(parseThemeSelection('Folio')).toEqual({ name: 'Folio', swatch: undefined });
    expect(parseThemeSelection('Folio, 2')).toEqual({ name: 'Folio', swatch: 2 });
    expect(parseThemeSelection('"Folio, 2"')).toEqual({ name: 'Folio, 2', swatch: undefined });
    expect(parseThemeSelection('My Theme')).toEqual({ name: 'My Theme', swatch: undefined });
    expect(parseThemeSelection('')).toBeNull();
  });
});

describe('slide splitting', () => {
  it('splits on top-level --- with blank lines around', () => {
    const deck = parseDeck(`---
title: Split
---

# One

---

# Two
`);
    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[0].body).not.toContain('---');
    expect(deck.slides[1].title).toBe('Two');
  });

  it('does not split when --- is not separated by blank lines', () => {
    const deck = parseDeck(`---
title: Split
---

# One
---
# Two
`);
    expect(deck.slides).toHaveLength(1);
    expect(deck.slides[0].body).toContain('# Two');
  });

  it('ignores leading and trailing separators', () => {
    const deck = parseDeck(`---
title: Split
---

---

# Only

---
`);
    expect(deck.slides).toHaveLength(1);
    expect(deck.slides[0].body).toContain('# Only');
  });

  it('keeps an empty slide between two separators', () => {
    const deck = parseDeck(`---
title: Split
---

# One

---

---

# Three
`);
    expect(deck.slides.filter((slide) => slide.body.trim() === '')).toHaveLength(1);
  });

  it('does not split on --- inside fenced code', () => {
    const deck = parseDeck(`---
title: Code
---

# One

\`\`\`text
before
---
after
\`\`\`
`);
    expect(deck.slides).toHaveLength(1);
    expect(deck.slides[0].body).toContain('---');
  });

  it('does not split on --- inside HTML comments', () => {
    const deck = parseDeck(`---
title: Comments
---

# One

<!--
hidden
---
still hidden
-->

# One continues
`);
    expect(deck.slides).toHaveLength(1);
    expect(deck.slides[0].body).not.toContain('still hidden');
    expect(deck.slides[0].body).toContain('# One continues');
  });
});

describe('comments, notes and hidden slides', () => {
  it('removes comments, hides comment-only slides and counts visible slides', () => {
    const deck = parseDeck(`---
title: Hidden
---

# Visible one

---

<!--
# Hidden
-->

---

# Visible two
`);
    expect(deck.slides).toHaveLength(3);
    expect(deck.slides[1].hidden).toBe(true);
    expect(deck.visibleCount).toBe(2);
    expect(deck.slides[2].ordinal).toBe(2);
    expect(deck.slides[1].ordinal).toBeNull();
    expect(deck.slides[1].body.trim()).toBe('');
  });

  it('keeps inline code containing comment markers intact', () => {
    const deck = parseDeck(`# Code comment

Use \`<!-- comment -->\` literally.
`);
    expect(deck.slides[0].body).toContain('`<!-- comment -->`');
    expect(deck.slides[0].hidden).toBe(false);
  });

  it('removes inline comments without joining words', () => {
    const deck = parseDeck(`# Inline

before <!-- hidden --> after
`);
    expect(deck.slides[0].body).toContain('before   after');
    expect(deck.slides[0].body).not.toContain('hidden');
  });

  it('extracts speaker notes and leaves the slide visible', () => {
    const deck = parseDeck(`# Notes

^ This is the speaker note.
Second line.

Body.
`);
    expect(deck.slides[0].notes).toBe('This is the speaker note.\nSecond line.');
    expect(deck.slides[0].body).toContain('Body.');
    expect(deck.slides[0].body).not.toContain('speaker note');
    expect(deck.slides[0].hidden).toBe(false);
  });

  it('does not treat ^ inside fenced code as a note', () => {
    const deck = parseDeck(`# Code

\`\`\`
^ not a note
\`\`\`
`);
    expect(deck.slides[0].notes).toBe('');
    expect(deck.slides[0].body).toContain('^ not a note');
  });

  it('does not auto-hide an ordinary blank slide', () => {
    const deck = parseDeck(`---

---
` );
    expect(deck.slides[0].hidden).toBe(false);
  });

  it('reports unclosed comments', () => {
    const deck = parseDeck(`# Slide

<!-- unclosed
more text
`);
    expect(deck.warnings.some((item) => item.code === 'UNCLOSED_COMMENT')).toBe(true);
    expect(deck.slides[0].body).not.toContain('more text');
  });
});

describe('slide commands', () => {
  it('applies footer, background, slide numbers and autoscale', () => {
    const deck = parseDeck(`---
title: Commands
---

[.background-color: #112233]
[.footer: Local footer]
[.slidenumbers: true]
[.autoscale: false]
[.header: #ffffff, alignment(center), text-scale(1.2)]
[.text: alignment(left), #eeeeee]

# Heading

Body
`);
    const slide = deck.slides[0];
    expect(slide.settings.background).toBe('#112233');
    expect(slide.settings.footer).toBe('Local footer');
    expect(slide.settings.slideNumbers).toBe(true);
    expect(slide.settings.autoscale).toBe(false);
    expect(slide.settings.header).toEqual({
      color: '#ffffff',
      alignment: 'center',
      textScale: 1.2,
    });
    expect(slide.settings.text?.color).toBe('#eeeeee');
    expect(slide.settings.text?.alignment).toBe('left');
  });

  it('lets the last footer/hide-footer command win', () => {
    const deck = parseDeck(`# First

[.footer: One]
[.hide-footer]
`);
    expect(deck.slides[0].settings.footer).toBeNull();
    const deck2 = parseDeck(`# Second

[.hide-footer]
[.footer: Two]
`);
    expect(deck2.slides[0].settings.footer).toBe('Two');
  });

  it('removes unknown commands and reports them', () => {
    const deck = parseDeck(`# Commands

[.made-up: value]
`);
    expect(deck.slides[0].body).not.toContain('made-up');
    expect(deck.warnings.some((item) => item.code === 'UNKNOWN_COMMAND')).toBe(true);
  });

  it('does not parse commands inside fenced code', () => {
    const deck = parseDeck(`# Code

\`\`\`
[.made-up: value]
\`\`\`
`);
    expect(deck.slides[0].body).toContain('[.made-up: value]');
    expect(deck.warnings.some((item) => item.code === 'UNKNOWN_COMMAND')).toBe(false);
  });

  it('does not parse commands with leading whitespace as top-level commands', () => {
    const deck = parseDeck(`# Code

  [.made-up: value]
`);
    expect(deck.slides[0].body).toContain('[.made-up: value]');
    expect(deck.warnings.some((item) => item.code === 'UNKNOWN_COMMAND')).toBe(false);
  });

  it('warns for style fields that are recognized but not applied', () => {
    const deck = parseDeck(`# Style

[.header: line-height(1.2), My Custom Font]
`);
    const messages = deck.warnings
      .filter((item) => item.code === 'UNSUPPORTED_STYLE_FIELD')
      .map((item) => item.message);
    expect(messages.some((message) => message.includes('line-height'))).toBe(true);
    expect(messages.some((message) => message.includes('字体覆盖'))).toBe(true);
  });
});

describe('generalized builds settings', () => {
  it('parses global YAML builds values and page overrides', () => {
    const fromYaml = parseDeck(`---
builds: true
---
# One
`);
    expect(fromYaml.settings.builds).toBe('all');

    const fromCommand = parseDeck(`builds: notFirst
---
title: ignored header position
---
# One`);
    expect(fromCommand.settings.builds).toBe('notFirst');

    const perSlide = parseDeck(`builds: all

# One

[.builds: false]

Content.

---

[.builds: notFirst]

- first
- second
`);
    expect(perSlide.settings.builds).toBe('all');
    expect(perSlide.slides[0].settings.builds).toBe(false);
    expect(perSlide.slides[1].settings.builds).toBe('notFirst');
    expect(perSlide.warnings.some((item) => item.code === 'INVALID_COMMAND')).toBe(false);
  });

  it('reports invalid builds values without consuming slide content', () => {
    const deck = parseDeck(`builds: sometimes

# Slide
`);
    expect(deck.settings.builds).toBe(false);
    expect(deck.warnings.some((item) => item.code === 'INVALID_GLOBAL_SETTING')).toBe(true);
    expect(deck.slides[0].body).toContain('# Slide');

    const page = parseDeck(`[.builds: maybe]
# Page
`);
    expect(page.slides[0].settings.builds).toBeUndefined();
    expect(page.warnings.some((item) => item.code === 'INVALID_COMMAND')).toBe(true);
  });
});
