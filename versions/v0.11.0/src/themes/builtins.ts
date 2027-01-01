import type {
  DeckTheme,
  ThemeAlignment,
  ThemeFontStyle,
  ThemeLetterCase,
  ThemeLinkStyle,
  ThemeListStyle,
  ThemeMathStyle,
  ThemeStyles,
  ThemeTextStyle,
  ThemeUnderline,
} from './schema';

export interface ThemePalette {
  bg: string;
  text: string;
  heading: string;
  strong: string;
  link: string;
  accent: string;
  muted: string;
  quote: string;
  quoteAuthor: string;
}

interface ThemeFontRoles {
  body: string;
  bodyCjk: string;
  header: string;
  headerCjk: string;
  math: string;
  mathCjk: string;
  link: string;
  quote: string;
  quoteAuthor: string;
  code: string;
}

interface ThemeFamilySpec {
  family: string;
  description: string;
  variants: { label: string; palette: ThemePalette }[];
  fonts: ThemeFontRoles;
  bodyLineHeight: number;
  bodyWeight: number;
  headerWeight: number;
  headerLineHeight: number;
  headerScale: number;
  headerCase: ThemeLetterCase;
  headerAlign?: ThemeAlignment;
  bodyAlign?: ThemeAlignment;
  headerFontStyle?: ThemeFontStyle;
  linkUnderline?: ThemeUnderline;
  bulletCharacter: string;
  bulletIndent: number;
  orderedBulletIndent: number;
  mathScale?: number;
}

const DEFAULT_CODE_FONT = 'JetBrains Mono';

function idFor(index: number): string {
  return `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
}

function baseText(
  font: string,
  color: string,
  options: Partial<ThemeTextStyle> = {},
): ThemeTextStyle {
  return {
    font,
    fontWeight: 400,
    fontStyle: 'normal',
    color,
    alignment: 'left',
    lineHeight: 1.35,
    textScale: 1,
    letterCase: 'default',
    ...options,
  };
}

function linkStyle(
  font: string,
  color: string,
  underline: ThemeUnderline,
  options: Partial<ThemeTextStyle> = {},
): ThemeLinkStyle {
  return {
    ...baseText(font, color, options),
    underline,
  };
}

function listStyle(
  font: string,
  color: string,
  palette: ThemePalette,
  bulletCharacter: string,
  bulletIndent: number,
  orderedBulletIndent: number,
  options: Partial<ThemeTextStyle> = {},
): ThemeListStyle {
  return {
    ...baseText(font, color, options),
    bulletCharacter,
    bulletColor: palette.accent,
    bulletIndent,
    orderedBulletIndent,
  };
}

function buildTheme(
  spec: ThemeFamilySpec,
  variantIndex: number,
  variant: { label: string; palette: ThemePalette },
  globalIndex: number,
): DeckTheme {
  const { palette, fonts } = { ...variant, fonts: spec.fonts };
  const bodyAlign = spec.bodyAlign ?? 'left';
  const headerAlign = spec.headerAlign ?? bodyAlign;
  const headerStyle = baseText('header', palette.heading, {
    fontWeight: spec.headerWeight,
    fontStyle: spec.headerFontStyle ?? 'normal',
    alignment: headerAlign,
    lineHeight: spec.headerLineHeight,
    textScale: spec.headerScale,
    letterCase: spec.headerCase,
  });

  const styles: ThemeStyles = {
    background: { color: palette.bg },
    text: baseText('body', palette.text, {
      fontWeight: spec.bodyWeight,
      alignment: bodyAlign,
      lineHeight: spec.bodyLineHeight,
    }),
    textStrong: baseText('body', palette.strong, {
      fontWeight: 700,
      alignment: bodyAlign,
      lineHeight: spec.bodyLineHeight,
    }),
    textEmphasis: baseText('body', palette.text, {
      fontWeight: spec.bodyWeight,
      fontStyle: 'italic',
      alignment: bodyAlign,
      lineHeight: spec.bodyLineHeight,
    }),
    header: headerStyle,
    quote: baseText('quote', palette.quote, {
      fontWeight: spec.bodyWeight,
      fontStyle: 'italic',
      alignment: 'left',
      lineHeight: 1.35,
    }),
    quoteAuthor: baseText('quoteAuthor', palette.quoteAuthor, {
      fontWeight: spec.bodyWeight,
      alignment: 'left',
      lineHeight: 1.2,
      textScale: 0.72,
    }),
    link: linkStyle('link', palette.link, spec.linkUnderline ?? 'single', {
      fontWeight: spec.bodyWeight,
      alignment: bodyAlign,
      lineHeight: spec.bodyLineHeight,
    }),
    list: listStyle(
      'body',
      palette.text,
      palette,
      spec.bulletCharacter,
      spec.bulletIndent,
      spec.orderedBulletIndent,
      {
        fontWeight: spec.bodyWeight,
        alignment: bodyAlign,
        lineHeight: spec.bodyLineHeight,
      },
    ),
    math: {
      color: palette.text,
      alignment: 'center',
      lineHeight: 1.2,
      textScale: spec.mathScale ?? 1,
    } satisfies ThemeMathStyle,
    footer: baseText('body', palette.muted, {
      fontWeight: spec.bodyWeight,
      alignment: 'left',
      lineHeight: 1.2,
      textScale: 0.5,
    }),
    slideNumber: baseText('body', palette.muted, {
      fontWeight: spec.bodyWeight,
      alignment: 'right',
      lineHeight: 1.2,
      textScale: 0.5,
    }),
  };

  return {
    format: 'deckup-theme',
    schemaVersion: 1,
    id: idFor(globalIndex),
    name: `${spec.family} — ${variant.label}`,
    fonts: {
      body: fonts.body,
      bodyCjk: fonts.bodyCjk,
      header: fonts.header,
      headerCjk: fonts.headerCjk,
      math: fonts.math,
      mathCjk: fonts.mathCjk,
      link: fonts.link,
      quote: fonts.quote,
      quoteAuthor: fonts.quoteAuthor,
      code: fonts.code,
    },
    styles,
  };
}

const families: ThemeFamilySpec[] = [
  {
    family: 'Quarto',
    description: '温暖的编辑式衬线主题，适合讲座、研究与品牌叙事。',
    fonts: {
      body: 'Source Serif 4 Variable',
      bodyCjk: 'Noto Serif SC Variable',
      header: 'Source Serif 4 Variable',
      headerCjk: 'Noto Serif SC Variable',
      math: 'Source Serif 4 Variable',
      mathCjk: 'Noto Serif SC Variable',
      link: 'Source Serif 4 Variable',
      quote: 'Source Serif 4 Variable',
      quoteAuthor: 'Inter Variable',
      code: DEFAULT_CODE_FONT,
    },
    variants: [
      {
        label: 'Ivory',
        palette: {
          bg: '#f7f2e8',
          text: '#2a2218',
          heading: '#1c1711',
          strong: '#17120d',
          link: '#9b4a27',
          accent: '#b05a32',
          muted: '#6f6251',
          quote: '#625344',
          quoteAuthor: '#9b4a27',
        },
      },
      {
        label: 'Dusk',
        palette: {
          bg: '#23211f',
          text: '#f1e9dc',
          heading: '#fff8eb',
          strong: '#fffaf2',
          link: '#f1b16f',
          accent: '#e6a15d',
          muted: '#c5b9a7',
          quote: '#c9bca9',
          quoteAuthor: '#f1b16f',
        },
      },
      {
        label: 'Press',
        palette: {
          bg: '#ecdcc8',
          text: '#2c1e16',
          heading: '#23150f',
          strong: '#18100b',
          link: '#8a3d22',
          accent: '#a54a2a',
          muted: '#6c5749',
          quote: '#5e4b3e',
          quoteAuthor: '#8a3d22',
        },
      },
    ],
    bodyLineHeight: 1.4,
    bodyWeight: 400,
    headerWeight: 600,
    headerLineHeight: 1.08,
    headerScale: 1.02,
    headerCase: 'default',
    bulletCharacter: '•',
    bulletIndent: 32,
    orderedBulletIndent: 40,
  },
  {
    family: 'Monolith',
    description: '深色、精密的技术主题，适合工程、产品与数据内容。',
    fonts: {
      body: 'Inter Variable',
      bodyCjk: 'Noto Sans SC Variable',
      header: 'Inter Variable',
      headerCjk: 'Noto Sans SC Variable',
      math: 'Inter Variable',
      mathCjk: 'Noto Sans SC Variable',
      link: 'Inter Variable',
      quote: 'Inter Variable',
      quoteAuthor: 'Inter Variable',
      code: DEFAULT_CODE_FONT,
    },
    variants: [
      {
        label: 'Obsidian',
        palette: {
          bg: '#111514',
          text: '#e8ebe5',
          heading: '#fbfcf8',
          strong: '#ffffff',
          link: '#9ee6c0',
          accent: '#9ee6c0',
          muted: '#8d9992',
          quote: '#a4b0a9',
          quoteAuthor: '#9ee6c0',
        },
      },
      {
        label: 'Midnight',
        palette: {
          bg: '#0f1420',
          text: '#e4e9f5',
          heading: '#f7f9ff',
          strong: '#ffffff',
          link: '#8db3ff',
          accent: '#7aa7ff',
          muted: '#8e98b3',
          quote: '#a3adc7',
          quoteAuthor: '#8db3ff',
        },
      },
      {
        label: 'Terminal',
        palette: {
          bg: '#0b0f0c',
          text: '#d8edcc',
          heading: '#e9ffd3',
          strong: '#f2ffe7',
          link: '#88e69b',
          accent: '#7ee787',
          muted: '#8fa78b',
          quote: '#a9c3a7',
          quoteAuthor: '#88e69b',
        },
      },
    ],
    bodyLineHeight: 1.36,
    bodyWeight: 400,
    headerWeight: 700,
    headerLineHeight: 1.06,
    headerScale: 0.96,
    headerCase: 'default',
    bulletCharacter: '›',
    bulletIndent: 30,
    orderedBulletIndent: 38,
  },
  {
    family: 'Quiet',
    description: '克制的极简浅色主题，让内容与留白成为焦点。',
    fonts: {
      body: 'Inter Variable',
      bodyCjk: 'Noto Sans SC Variable',
      header: 'Inter Variable',
      headerCjk: 'Noto Sans SC Variable',
      math: 'Source Serif 4 Variable',
      mathCjk: 'Noto Serif SC Variable',
      link: 'Inter Variable',
      quote: 'Inter Variable',
      quoteAuthor: 'Inter Variable',
      code: DEFAULT_CODE_FONT,
    },
    variants: [
      {
        label: 'Paper',
        palette: {
          bg: '#fbfaf7',
          text: '#1f1f1d',
          heading: '#11110f',
          strong: '#000000',
          link: '#745a3b',
          accent: '#8a6f4d',
          muted: '#77746e',
          quote: '#62605b',
          quoteAuthor: '#745a3b',
        },
      },
      {
        label: 'Fog',
        palette: {
          bg: '#eef1f1',
          text: '#222828',
          heading: '#111415',
          strong: '#050808',
          link: '#476c72',
          accent: '#557c83',
          muted: '#737c7f',
          quote: '#5d686b',
          quoteAuthor: '#476c72',
        },
      },
      {
        label: 'Sand',
        palette: {
          bg: '#f3ede1',
          text: '#2a241c',
          heading: '#1a1510',
          strong: '#0f0b07',
          link: '#8c652f',
          accent: '#a27a3d',
          muted: '#7e7261',
          quote: '#695d4d',
          quoteAuthor: '#8c652f',
        },
      },
    ],
    bodyLineHeight: 1.35,
    bodyWeight: 400,
    headerWeight: 600,
    headerLineHeight: 1.1,
    headerScale: 0.9,
    headerCase: 'default',
    bulletCharacter: '·',
    bulletIndent: 34,
    orderedBulletIndent: 42,
  },
  {
    family: 'Kestrel',
    description: '高对比的宣言式主题，适合发布、路演与观点型演讲。',
    fonts: {
      body: 'Inter Variable',
      bodyCjk: 'Noto Sans SC Variable',
      header: 'Inter Variable',
      headerCjk: 'Noto Sans SC Variable',
      math: 'Inter Variable',
      mathCjk: 'Noto Sans SC Variable',
      link: 'Inter Variable',
      quote: 'Inter Variable',
      quoteAuthor: 'Inter Variable',
      code: DEFAULT_CODE_FONT,
    },
    variants: [
      {
        label: 'Cobalt',
        palette: {
          bg: '#0f1c4d',
          text: '#f2f0e7',
          heading: '#ffffff',
          strong: '#ffffff',
          link: '#ffd166',
          accent: '#ffcc33',
          muted: '#b9bfd8',
          quote: '#c7cce1',
          quoteAuthor: '#ffd166',
        },
      },
      {
        label: 'Ember',
        palette: {
          bg: '#2b0e09',
          text: '#fff2e6',
          heading: '#fff9f2',
          strong: '#ffffff',
          link: '#ff9b7a',
          accent: '#ff6b3d',
          muted: '#d8b9ac',
          quote: '#e0c3b7',
          quoteAuthor: '#ff9b7a',
        },
      },
      {
        label: 'Citrus',
        palette: {
          bg: '#f4f0df',
          text: '#151515',
          heading: '#111111',
          strong: '#000000',
          link: '#bb2f1f',
          accent: '#e0442e',
          muted: '#6e685c',
          quote: '#5b554b',
          quoteAuthor: '#bb2f1f',
        },
      },
    ],
    bodyLineHeight: 1.3,
    bodyWeight: 450,
    headerWeight: 800,
    headerLineHeight: 1.02,
    headerScale: 1.14,
    headerCase: 'upper',
    bulletCharacter: '▸',
    bulletIndent: 28,
    orderedBulletIndent: 36,
    linkUnderline: 'single',
  },
  {
    family: 'Studio',
    description: '带编辑感与手工温度的工作室主题，适合设计与创意提案。',
    fonts: {
      body: 'Inter Variable',
      bodyCjk: 'Noto Sans SC Variable',
      header: 'Source Serif 4 Variable',
      headerCjk: 'Noto Serif SC Variable',
      math: 'Source Serif 4 Variable',
      mathCjk: 'Noto Serif SC Variable',
      link: 'Inter Variable',
      quote: 'Source Serif 4 Variable',
      quoteAuthor: 'Inter Variable',
      code: DEFAULT_CODE_FONT,
    },
    variants: [
      {
        label: 'Linen',
        palette: {
          bg: '#f4eadc',
          text: '#322a24',
          heading: '#1d1815',
          strong: '#17120f',
          link: '#a15339',
          accent: '#b05b3f',
          muted: '#7b6c60',
          quote: '#6a5b50',
          quoteAuthor: '#a15339',
        },
      },
      {
        label: 'Clay',
        palette: {
          bg: '#d8b39e',
          text: '#2c1b14',
          heading: '#23120d',
          strong: '#1d0f0a',
          link: '#742b1d',
          accent: '#893a24',
          muted: '#5b4036',
          quote: '#4d352d',
          quoteAuthor: '#742b1d',
        },
      },
      {
        label: 'Moss',
        palette: {
          bg: '#dce4d3',
          text: '#1f291d',
          heading: '#162015',
          strong: '#0f170e',
          link: '#43613a',
          accent: '#516f46',
          muted: '#586655',
          quote: '#4b5948',
          quoteAuthor: '#43613a',
        },
      },
    ],
    bodyLineHeight: 1.38,
    bodyWeight: 400,
    headerWeight: 600,
    headerLineHeight: 1.06,
    headerScale: 1.0,
    headerCase: 'default',
    bulletCharacter: '—',
    bulletIndent: 36,
    orderedBulletIndent: 44,
    linkUnderline: 'thick',
  },
  {
    family: 'Academy',
    description: '稳重的学术主题，适合论文汇报、教学与长期阅读。',
    fonts: {
      body: 'Source Serif 4 Variable',
      bodyCjk: 'Noto Serif SC Variable',
      header: 'Source Serif 4 Variable',
      headerCjk: 'Noto Serif SC Variable',
      math: 'Source Serif 4 Variable',
      mathCjk: 'Noto Serif SC Variable',
      link: 'Source Serif 4 Variable',
      quote: 'Source Serif 4 Variable',
      quoteAuthor: 'Inter Variable',
      code: DEFAULT_CODE_FONT,
    },
    variants: [
      {
        label: 'Oxford',
        palette: {
          bg: '#f6f1e5',
          text: '#202734',
          heading: '#172234',
          strong: '#0f1826',
          link: '#7a2a26',
          accent: '#8a2f2a',
          muted: '#5c6472',
          quote: '#4b5361',
          quoteAuthor: '#7a2a26',
        },
      },
      {
        label: 'Slate',
        palette: {
          bg: '#1b2230',
          text: '#e8e2d5',
          heading: '#f5efe2',
          strong: '#fffaf0',
          link: '#d8b06c',
          accent: '#d2a75a',
          muted: '#aab0bd',
          quote: '#b8bdc8',
          quoteAuthor: '#d8b06c',
        },
      },
      {
        label: 'Parchment',
        palette: {
          bg: '#e8d8b8',
          text: '#2d2419',
          heading: '#22190e',
          strong: '#19120a',
          link: '#5f321b',
          accent: '#6c3b21',
          muted: '#6e5d47',
          quote: '#5b4c3a',
          quoteAuthor: '#5f321b',
        },
      },
    ],
    bodyLineHeight: 1.42,
    bodyWeight: 400,
    headerWeight: 600,
    headerLineHeight: 1.08,
    headerScale: 0.94,
    headerCase: 'default',
    bulletCharacter: '•',
    bulletIndent: 32,
    orderedBulletIndent: 40,
  },
];

export interface BuiltinThemeEntry {
  key: string;
  family: string;
  familyDescription: string;
  swatch: number;
  variantLabel: string;
  theme: DeckTheme;
}

export const BUILTIN_THEMES: BuiltinThemeEntry[] = families.flatMap((spec) =>
  spec.variants.map((variant, variantIndex) => {
    const globalIndex = families
      .slice(0, families.indexOf(spec))
      .reduce((count, item) => count + item.variants.length, 0) + variantIndex;
    return {
      key: `${spec.family.toLowerCase()}:${variantIndex + 1}`,
      family: spec.family,
      familyDescription: spec.description,
      swatch: variantIndex + 1,
      variantLabel: variant.label,
      theme: buildTheme(spec, variantIndex, variant, globalIndex),
    };
  }),
);

export const BUILTIN_FAMILIES = families.map((spec) => ({
  family: spec.family,
  description: spec.description,
  variants: BUILTIN_THEMES.filter((entry) => entry.family === spec.family),
}));

export const DEFAULT_THEME_FAMILY = 'Quarto';
export const DEFAULT_THEME_SWATCH = 1;

export function getBuiltinTheme(
  family: string,
  swatch: number,
): BuiltinThemeEntry | undefined {
  return BUILTIN_THEMES.find(
    (entry) =>
      entry.family.toLowerCase() === family.toLowerCase() &&
      entry.swatch === swatch,
  );
}

export function getBuiltinThemeByLabel(
  label: string,
): BuiltinThemeEntry | undefined {
  return BUILTIN_THEMES.find(
    (entry) => entry.theme.name.toLowerCase() === label.toLowerCase(),
  );
}

export function getDefaultBuiltinTheme(): BuiltinThemeEntry {
  const entry = getBuiltinTheme(DEFAULT_THEME_FAMILY, DEFAULT_THEME_SWATCH);
  if (!entry) throw new Error('Default built-in theme is missing');
  return entry;
}
