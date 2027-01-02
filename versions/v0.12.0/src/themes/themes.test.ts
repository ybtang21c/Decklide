import { describe, expect, it } from 'vitest';
import {
  BUILTIN_FAMILIES,
  BUILTIN_THEMES,
  DEFAULT_THEME_FAMILY,
  DEFAULT_THEME_SWATCH,
  getBuiltinTheme,
  getDefaultBuiltinTheme,
} from './builtins';
import { buildThemeVars, themeTextFallbackStack } from './css';
import {
  localFontFallbackWarnings,
  resolveInlineLocalFontStack,
} from '../fonts/runtime';
import {
  copyBuiltinTheme,
  duplicateTheme,
  isThemeNameAvailable,
  resolveTheme,
} from './custom';
import type { DeckTheme } from './schema';
import { parseThemeJson, validateThemeObject } from './schema';

describe('built-in theme catalogue', () => {
  it('contains six families with three swatches each', () => {
    expect(BUILTIN_FAMILIES).toHaveLength(6);
    expect(BUILTIN_THEMES).toHaveLength(18);
    for (const family of BUILTIN_FAMILIES) {
      expect(family.variants).toHaveLength(3);
      expect(family.variants.map((item) => item.swatch)).toEqual([1, 2, 3]);
    }
  });

  it('keeps names and ids unique', () => {
    const names = BUILTIN_THEMES.map((entry) => entry.theme.name.toLowerCase());
    const ids = BUILTIN_THEMES.map((entry) => entry.theme.id.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('validates every built-in against the theme schema', () => {
    for (const entry of BUILTIN_THEMES) {
      const result = validateThemeObject(entry.theme);
      if (!result.ok) {
        throw new Error(`${entry.theme.name}: ${result.errors[0]?.path} ${result.errors[0]?.message}`);
      }
      expect(result.ok).toBe(true);
    }
  });

  it('has a default theme', () => {
    const entry = getDefaultBuiltinTheme();
    expect(entry.family).toBe(DEFAULT_THEME_FAMILY);
    expect(entry.swatch).toBe(DEFAULT_THEME_SWATCH);
    expect(getBuiltinTheme(DEFAULT_THEME_FAMILY, 1)?.theme.name).toBe(entry.theme.name);
  });
});

describe('theme CSS and resolution', () => {
  it('builds CSS variables for all required theme roles', () => {
    const vars = buildThemeVars(BUILTIN_THEMES[0].theme);
    for (const key of [
      '--ds-bg',
      '--ds-text-font',
      '--ds-text-strong-font',
      '--ds-header-font',
      '--ds-link-decoration',
      '--ds-list-bullet',
      '--ds-math-color',
      '--ds-footer-font',
      '--ds-slide-number-font',
      '--ds-code-font',
      '--ds-theme-image-filter',
      '--ds-theme-image-overlay-color',
      '--ds-theme-image-overlay-opacity',
    ]) {
      expect(vars[key], key).toBeTruthy();
    }
  });

  it('derives the theme image filter from effective foreground/background colours', () => {
    const lightTheme = structuredClone(BUILTIN_THEMES[0].theme) as DeckTheme;
    lightTheme.styles.background.color = '#ffffff';
    lightTheme.styles.text.color = '#000000';
    const lightVars = buildThemeVars(lightTheme);
    expect(lightVars['--ds-theme-image-overlay-color']).toBe('#ffffff');
    expect(lightVars['--ds-theme-image-filter']).toContain('brightness(1.');
    expect(Number(lightVars['--ds-theme-image-overlay-opacity'])).toBeGreaterThan(0.3);

    const darkTheme = structuredClone(lightTheme) as DeckTheme;
    darkTheme.styles.background.color = '#000000';
    darkTheme.styles.text.color = '#ffffff';
    const darkVars = buildThemeVars(darkTheme);
    expect(darkVars['--ds-theme-image-overlay-color']).toBe('#000000');
    expect(darkVars['--ds-theme-image-filter']).toContain('brightness(0.');
    expect(darkVars['--ds-theme-image-filter']).not.toBe(
      lightVars['--ds-theme-image-filter'],
    );
  });

  it('resolves built-in family + swatch and custom names', () => {
    const custom = structuredClone(BUILTIN_THEMES[0].theme) as DeckTheme;
    custom.id = '11111111-1111-4111-8111-111111111111';
    custom.name = 'My Brand Theme';
    expect(resolveTheme('Monolith', 3, []).theme.name).toContain('Terminal');
    expect(resolveTheme('My Brand Theme', undefined, [custom]).kind).toBe('custom');
    const fallback = resolveTheme('Unknown', 2, []);
    expect(fallback.kind).toBe('fallback');
    expect(fallback.warning).toBeTruthy();
  });

  it('warns when a custom theme receives a swatch', () => {
    const custom = structuredClone(BUILTIN_THEMES[0].theme) as DeckTheme;
    custom.name = 'My Brand Theme';
    const resolved = resolveTheme('My Brand Theme', 2, [custom]);
    expect(resolved.kind).toBe('custom');
    expect(resolved.warning).toContain('swatch');
  });

  it('reports Deckset/legacy aliases and falls back safely', () => {
    const alias = resolveTheme('Folio', 2, []);
    expect(alias.kind).toBe('builtin');
    expect(alias.warning).toContain('映射表');
    expect(alias.theme.name).toContain('Quarto');
    expect(alias.theme.name).toContain('Dusk');
    const fallback = resolveTheme('AEM3.1', undefined, []);
    expect(fallback.kind).toBe('fallback');
    expect(fallback.warning).toBeTruthy();
  });
});

describe('custom theme editing helpers', () => {
  it('parses and rejects theme JSON', () => {
    const valid = JSON.stringify(BUILTIN_THEMES[0].theme);
    expect(parseThemeJson(valid).ok).toBe(true);
    const bad = parseThemeJson('{ "format": "deckup-theme"');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors[0].message).toContain('JSON 语法错误');
    }
    const badSchema = parseThemeJson(
      JSON.stringify({ ...BUILTIN_THEMES[0].theme, format: 'other' }),
    );
    expect(badSchema.ok).toBe(false);
  });

  it('rejects duplicate keys, excessive nesting and oversized theme JSON', () => {
    const duplicate = `{"format":"deckup-theme","format":"deckup-theme"}`;
    const duplicateResult = parseThemeJson(duplicate);
    expect(duplicateResult.ok).toBe(false);
    if (!duplicateResult.ok) {
      expect(duplicateResult.errors[0].message).toContain('重复键');
    }
    const deep = JSON.stringify({ format: 'deckup-theme', nested: [[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[[1]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]]] });
    const deepResult = parseThemeJson(deep);
    expect(deepResult.ok).toBe(false);
    if (!deepResult.ok) {
      expect(deepResult.errors[0].message).toContain('嵌套');
    }
    const huge = `${' '.repeat(256 * 1024)} {}`;
    const hugeResult = parseThemeJson(huge);
    expect(hugeResult.ok).toBe(false);
    if (!hugeResult.ok) {
      expect(hugeResult.errors[0].message).toContain('上限');
    }
  });

  it('creates unique names and fresh ids for copies', () => {
    const base = BUILTIN_THEMES[0].theme;
    const copied = duplicateTheme(base, []);
    expect(copied.id).not.toBe(base.id);
    expect(copied.name.toLowerCase()).toContain('copy');
    expect(isThemeNameAvailable(copied.name, [copied])).toBe(false);
    expect(isThemeNameAvailable('My Theme', [])).toBe(true);
    expect(isThemeNameAvailable('Folio', [])).toBe(false);
    expect(isThemeNameAvailable('AEM3.1', [])).toBe(true);
  });

  it('duplicates a built-in entry as a custom theme with a unique name', () => {
    const entry = BUILTIN_THEMES[1];
    const copied = copyBuiltinTheme(entry, []);
    expect(copied.id).not.toBe(entry.theme.id);
    expect(copied.name).not.toBe(entry.theme.name);
    expect(validateThemeObject(copied).ok).toBe(true);
  });
});

describe('schemaVersion 2 local font references', () => {
  const base = (): DeckTheme =>
    structuredClone(BUILTIN_THEMES[0].theme) as DeckTheme;

  it('accepts system and library references while keeping built-in fallbacks', () => {
    const theme = base();
    theme.schemaVersion = 2;
    theme.localFonts = {
      body: { source: 'system', family: 'Avenir Next', style: 'Regular' },
      header: { source: 'library', fontId: 'font-123', family: 'Brand Sans' },
    };
    const result = validateThemeObject(theme);
    expect(result.ok).toBe(true);
  });

  it('rejects v1 with localFonts, unknown roles, paths, and malformed references', () => {
    const v1 = base();
    (v1 as unknown as { localFonts: unknown }).localFonts = {
      body: { source: 'system', family: 'Avenir Next' },
    };
    expect(validateThemeObject(v1).ok).toBe(false);

    const unknownRole = base();
    unknownRole.schemaVersion = 2;
    unknownRole.localFonts = {
      missingRole: { source: 'system', family: 'Avenir Next' },
    };
    expect(validateThemeObject(unknownRole).ok).toBe(false);

    const path = base();
    path.schemaVersion = 2;
    path.localFonts = {
      body: { source: 'system', family: '/Library/Fonts/Arial' },
    };
    expect(validateThemeObject(path).ok).toBe(false);

    const badLibrary = base();
    badLibrary.schemaVersion = 2;
    badLibrary.localFonts = {
      body: { source: 'library', fontId: '../font.woff2' },
    };
    expect(validateThemeObject(badLibrary).ok).toBe(false);

    const bytes = base();
    bytes.schemaVersion = 2;
    bytes.localFonts = {
      body: {
        source: 'library',
        fontId: 'font-123',
        family: 'Brand',
        data: 'not allowed',
      } as never,
    };
    expect(validateThemeObject(bytes).ok).toBe(false);
  });
});

describe('local font runtime CSS and fallback warnings', () => {
  const runtime = {
    ready: true,
    systemFonts: [{ family: 'Avenir Next', style: 'Regular' }],
    importedFonts: [
      {
        id: 'font-123',
        family: 'Brand Sans',
        style: 'Regular',
        fileName: 'BrandSans.woff2',
        importedAt: 1,
      },
    ],
    loadedImportedFontIds: ['font-123'],
    errors: [],
  };

  it('prefers an available local family and retains the built-in fallback', () => {
    const theme = structuredClone(BUILTIN_THEMES[0].theme) as DeckTheme;
    theme.schemaVersion = 2;
    theme.localFonts = {
      body: { source: 'system', family: 'Avenir Next' },
      header: { source: 'library', fontId: 'font-123', family: 'Brand Sans' },
    };
    const vars = buildThemeVars(theme, runtime);
    expect(vars['--ds-text-font']).toContain('"Avenir Next"');
    expect(vars['--ds-header-font']).toContain('"DeckUpLibrary_font-123"');
    expect(vars['--ds-text-font']).toContain(theme.fonts.body);
  });

  it('resolves block/inline font names against the same local registry', () => {
    const theme = BUILTIN_THEMES[0].theme;
    const fallback = themeTextFallbackStack(theme, runtime);
    const systemStack = resolveInlineLocalFontStack('Avenir Next', runtime, fallback);
    expect(systemStack).toContain('"Avenir Next"');
    expect(systemStack).toContain(theme.fonts.body);
    const importedStack = resolveInlineLocalFontStack('Brand Sans', runtime, fallback);
    expect(importedStack).toContain('"DeckUpLibrary_font-123"');
    expect(
      resolveInlineLocalFontStack('Unavailable Family', runtime, fallback),
    ).toBeUndefined();
  });

  it('warns with the role and fallback when a reference is unavailable', () => {
    const theme = structuredClone(BUILTIN_THEMES[0].theme) as DeckTheme;
    theme.schemaVersion = 2;
    theme.localFonts = {
      body: { source: 'system', family: 'Missing Local Font' },
      math: { source: 'library', fontId: 'removed-font', family: 'Removed' },
    };
    const vars = buildThemeVars(theme, runtime);
    expect(vars['--ds-text-font']).not.toContain('Missing Local Font');
    const warnings = localFontFallbackWarnings(theme, runtime);
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain('body');
    expect(warnings[0]).toContain('Missing Local Font');
    expect(warnings[1]).toContain('math');
    expect(warnings[1]).toContain('Removed');
  });
});
