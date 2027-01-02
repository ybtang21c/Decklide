import { describe, expect, it } from 'vitest';
import { parseDstheme, DSTHEME_MAX_BYTES } from './dstheme';
import { validateThemeObject } from './schema';

function rgba(red: number, green: number, blue: number, alpha?: number) {
  return alpha === undefined ? { red, green, blue } : { red, green, blue, alpha };
}

function syntheticDstheme(overrides: Record<string, unknown> = {}) {
  return {
    creationDate: 1,
    importDate: 2,
    type: 1,
    name: 'Synthetic Brand',
    identifier: 'TEST-THEME-0001',
    baseTheme: { identifier: 'white', variantIdentifier: 'scheme1' },
    baseCustomizations: {
      background: { color: rgba(0.05, 0.1, 0.15, 0.5), __deckset_model_version: 1 },
      text: {
        color: rgba(0.1, 0.2, 0.3),
        textScale: 1.1,
        textAlignment: 0,
        lineHeight: 1.3,
        font: { familyName: 'Kaiti SC', memberName: 'Bold', fullName: 'STKaitiSC-Bold' },
      },
      textStrong: {
        color: rgba(0.8, 0.1, 0.2),
        textScale: 1,
        textAlignment: 2,
        lineHeight: 1.1,
        font: { familyName: 'Futura', memberName: 'Medium', fullName: 'Futura-Medium' },
      },
      header: {
        color: rgba(0.8, 0.1, 0.2),
        textScale: 1.2,
        textAlignment: 0,
        lineHeight: 1,
        letterCase: 4,
        font: { familyName: 'Futura', memberName: 'Bold', fullName: 'Futura-Bold' },
        mystery: 'ignored',
      },
      link: {
        color: rgba(0.2, 0.3, 0.8),
        textScale: 1,
        lineHeight: 1,
        underlineStyle: 1,
        font: { familyName: 'Baskerville', memberName: 'Regular', fullName: 'Baskerville' },
      },
      list: {
        color: rgba(0.1, 0.1, 0.1),
        alignment: 0,
        bulletCharacter: '→',
        bulletIndent: 20,
        orderedBulletIndent: 30,
        bulletCharacterColor: rgba(0.5, 0.2, 0.1),
      },
      math: {
        color: rgba(0, 0, 0),
        alignment: 2,
        textScale: 0.9,
      },
      quote: {
        quoteColor: rgba(0, 0.328, 0.574),
        quoteTextScale: 0.7,
        quoteTextAlignment: 2,
        quoteLineHeight: 1,
        quoteFont: { familyName: 'Baskerville', memberName: 'Italic', fullName: 'Baskerville-Italic' },
        quoteAuthorColor: rgba(0, 0.328, 0.574),
        quoteAuthorTextScale: 1,
        quoteAuthorTextAlignment: 1,
        quoteAuthorLineHeight: 1,
        quoteAuthorFont: {
          familyName: 'Apple Chancery',
          memberName: 'Chancery',
          fullName: 'Apple-Chancery',
        },
      },
      slideNumber: {
        color: rgba(1, 0.149, 0),
        textAlignment: 1,
        textScale: 1.5,
        lineHeight: 1.5,
      },
      footer: {
        color: rgba(0.3, 0.3, 0.3),
        textAlignment: 0,
        textScale: 0.8,
        lineHeight: 1,
      },
      table: { color: rgba(1, 0, 0) },
      __deckset_model_version: 1,
    },
    customizations: {
      text: {
        color: rgba(0.2, 0.25, 0.3),
      },
    },
    ...overrides,
  };
}

describe('.dstheme finite import', () => {
  it('maps documented fields, merges customizations, reports fonts and unknowns', () => {
    const report = parseDstheme(JSON.stringify(syntheticDstheme()), {
      fileName: 'synthetic.dstheme',
    });
    expect(report.errors).toEqual([]);
    expect(report.theme).toBeTruthy();
    expect(report.theme?.id).not.toBe('TEST-THEME-0001');
    expect(report.theme?.name).toBe('Synthetic Brand');
    expect(validateThemeObject(report.theme).ok).toBe(true);
    expect(report.baseTheme).toMatchObject({
      sourceIdentifier: 'white',
      sourceVariant: 'scheme1',
      mappedFamily: 'Quiet',
      mappedSwatch: 1,
      fallbackIdentifier: false,
      fallbackVariant: false,
    });

    const theme = report.theme!;
    expect(theme.styles.background.color).toBe('#0D1A2680');
    // customizations merged last and overrode baseCustomizations.text.color
    expect(theme.styles.text.color).toBe('#33404D');
    expect(theme.styles.text.fontWeight).toBe(700);
    expect(theme.styles.text.fontStyle).toBe('normal');
    expect(theme.styles.header.color).toBe('#CC1A33');
    expect(theme.styles.header.letterCase).toBe('default');
    expect(theme.styles.slideNumber.alignment).toBe('right');
    expect(theme.styles.quote.alignment).toBe('center');
    expect(theme.styles.quoteAuthor.alignment).toBe('right');
    expect(theme.styles.link.underline).toBe('single');
    expect(theme.styles.list.bulletCharacter).toBe('→');
    expect(theme.styles.list.bulletIndent).toBe(20);
    expect(theme.styles.list.orderedBulletIndent).toBe(30);
    expect(theme.styles.list.bulletColor).toBeTruthy();
    expect(theme.fonts.body).toBe('Noto Serif SC Variable');
    expect(theme.fonts.bodyCjk).toBe('Noto Serif SC Variable');
    expect(theme.fonts.header).toBe('Inter Variable');
    expect(theme.fonts.quote).toBe('Source Serif 4 Variable');
    expect(report.fontSubstitutions.length).toBeGreaterThan(0);
    expect(report.mapped.some((item) => item.startsWith('header.color'))).toBe(true);
    expect(report.ignored.some((item) => item.includes('table'))).toBe(true);
    expect(report.ignored.some((item) => item.includes('mystery'))).toBe(true);
    expect(report.ignored.some((item) => item.includes('creationDate'))).toBe(true);
    expect(report.defaults.length).toBeGreaterThan(0);
  });

  it('reports an unknown base theme and unknown variant instead of guessing', () => {
    const report = parseDstheme(
      JSON.stringify(
        syntheticDstheme({
          baseTheme: { identifier: 'not-a-deckset-theme', variantIdentifier: 'scheme4' },
        }),
      ),
      { fileName: 'unknown-base.dstheme' },
    );
    expect(report.errors).toEqual([]);
    expect(report.baseTheme.fallbackIdentifier).toBe(true);
    expect(report.baseTheme.fallbackVariant).toBe(true);
    expect(report.baseTheme.mappedFamily).toBe('Quarto');
    expect(report.unsupported.some((item) => item.includes('not-a-deckset-theme'))).toBe(true);
    expect(report.unsupported.some((item) => item.includes('scheme4'))).toBe(true);
    expect(report.theme).toBeTruthy();
  });

  it('falls back from unrecognized enums and unknown fonts and reports them', () => {
    const base = syntheticDstheme();
    const input = base as ReturnType<typeof syntheticDstheme> & {
      baseCustomizations: Record<string, Record<string, unknown>>;
    };
    input.baseCustomizations.header.letterCase = 99;
    input.baseCustomizations.header.textAlignment = 9;
    input.baseCustomizations.header.font = {
      familyName: 'Mystery Sans',
      memberName: 'Regular',
      fullName: 'MysterySans-Regular',
    };
    const report = parseDstheme(JSON.stringify(input), { fileName: 'unknown-enums.dstheme' });
    expect(report.theme).toBeTruthy();
    expect(report.unsupported.some((item) => item.includes('letterCase=99'))).toBe(true);
    expect(report.unsupported.some((item) => item.includes('textAlignment=9'))).toBe(true);
    expect(report.fontSubstitutions.some((item) => item.reason === 'unknown-family-fallback')).toBe(true);
  });

  it('returns readable errors for invalid files and oversized payloads', () => {
    expect(parseDstheme('{', { fileName: 'bad.dstheme' }).errors[0]).toContain('不是合法 JSON');
    expect(parseDstheme('[]', { fileName: 'array.dstheme' }).errors[0]).toContain('JSON 对象');
    const broken = syntheticDstheme({ baseCustomizations: [] });
    const brokenReport = parseDstheme(JSON.stringify(broken), { fileName: 'broken.dstheme' });
    expect(brokenReport.theme).toBeUndefined();
    expect(brokenReport.errors.some((item) => item.includes('baseCustomizations'))).toBe(true);

    const huge = `{"name":"huge","padding":"${'x'.repeat(DSTHEME_MAX_BYTES + 1)}"}`;
    const hugeReport = parseDstheme(huge, { fileName: 'huge.dstheme' });
    expect(hugeReport.errors[0]).toContain('上限');
    expect(hugeReport.theme).toBeUndefined();
  });

  it('matches authorized system fonts for P1 .dstheme imports and keeps builtin fallbacks', () => {
    const report = parseDstheme(JSON.stringify(syntheticDstheme()), {
      fileName: 'local-fonts.dstheme',
      availableSystemFonts: [
        {
          family: 'Kaiti SC',
          style: 'Regular',
          postscriptName: 'KaitiSC-Regular',
        },
      ],
    });
    expect(report.errors).toEqual([]);
    expect(report.localFontMatches.some((item) => item.role === 'body' && item.family === 'Kaiti SC')).toBe(true);
    expect(report.theme?.schemaVersion).toBe(2);
    expect(report.theme?.localFonts?.body).toMatchObject({
      source: 'system',
      family: 'Kaiti SC',
    });
    expect(report.theme?.fonts.body).toBeTruthy();
    expect(validateThemeObject(report.theme!).ok).toBe(true);
    expect(report.fontSubstitutions.some((item) => item.role === 'body')).toBe(false);
  });

  it('preserves the base theme variant when the variant is known', () => {
    const report = parseDstheme(
      JSON.stringify(
        syntheticDstheme({
          baseTheme: { identifier: 'next', variantIdentifier: 'scheme3' },
        }),
      ),
      { fileName: 'variant.dstheme' },
    );
    expect(report.baseTheme.mappedFamily).toBe('Quarto');
    expect(report.baseTheme.mappedSwatch).toBe(3);
    expect(report.baseTheme.mappedThemeName).toContain('Press');
  });
});
