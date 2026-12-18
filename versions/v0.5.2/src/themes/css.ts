import { FONT_MANIFEST } from './schema';
import type {
  DeckTheme,
  ThemeAlignment,
  ThemeLetterCase,
  ThemeLinkStyle,
  ThemeListStyle,
  ThemeTextStyle,
} from './schema';
import { resolveLocalFontCssFamily } from '../fonts/runtime';
import type { FontRuntimeSnapshot } from '../fonts/runtime';

const GENERIC_BY_FAMILY = new Map<string, string>(
  FONT_MANIFEST.map((font) => [font.family, font.generic]),
);

const LETTER_CASE: Record<ThemeLetterCase, string> = {
  default: 'none',
  upper: 'uppercase',
  title: 'capitalize',
};

export type ThemeCssVariables = Record<string, string>;

function quoteFamily(family: string): string {
  return `"${family.replaceAll('"', '\\"')}"`;
}

function genericForFamily(family: string | undefined): string {
  if (!family) return 'sans-serif';
  return GENERIC_BY_FAMILY.get(family) ?? 'sans-serif';
}

function fontStack(
  theme: DeckTheme,
  role: string,
  cjkRole: string,
  runtime?: FontRuntimeSnapshot,
): string {
  const primary = theme.fonts[role] ?? theme.fonts.body;
  const cjk = theme.fonts[cjkRole] ?? theme.fonts.bodyCjk;
  const localPrimary = resolveLocalFontCssFamily(
    theme.localFonts?.[role],
    runtime,
  );
  const localCjk =
    cjkRole === role
      ? null
      : resolveLocalFontCssFamily(theme.localFonts?.[cjkRole], runtime);
  const generic = genericForFamily(primary);
  const families: string[] = [];
  for (const family of [localPrimary, primary, localCjk, cjk]) {
    if (family && !families.includes(family)) families.push(family);
  }
  if (families.length === 0) return generic;
  return `${families.map(quoteFamily).join(', ')}, ${generic}`;
}

function addTextStyleVars(
  vars: ThemeCssVariables,
  theme: DeckTheme,
  prefix: string,
  style: ThemeTextStyle,
  cjkRole = 'bodyCjk',
  runtime?: FontRuntimeSnapshot,
): void {
  vars[`--ds-${prefix}-font`] = fontStack(theme, style.font, cjkRole, runtime);
  vars[`--ds-${prefix}-weight`] = String(style.fontWeight);
  vars[`--ds-${prefix}-style`] = style.fontStyle;
  vars[`--ds-${prefix}-color`] = style.color;
  vars[`--ds-${prefix}-align`] = style.alignment;
  vars[`--ds-${prefix}-line-height`] = String(style.lineHeight);
  vars[`--ds-${prefix}-scale`] = String(style.textScale);
  vars[`--ds-${prefix}-letter-case`] = LETTER_CASE[style.letterCase];
}

/** Theme text stack used as the inline font fallback (P1 shared registry). */
export function themeTextFallbackStack(
  theme: DeckTheme,
  runtime?: FontRuntimeSnapshot,
): string {
  return fontStack(theme, theme.styles.text.font, 'bodyCjk', runtime);
}

export function buildThemeVars(
  theme: DeckTheme,
  runtime?: FontRuntimeSnapshot,
): ThemeCssVariables {
  const vars: ThemeCssVariables = {};
  const { styles } = theme;

  vars['--ds-bg'] = styles.background.color;
  addTextStyleVars(vars, theme, 'text', styles.text, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'text-strong', styles.textStrong, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'text-emphasis', styles.textEmphasis, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'header', styles.header, 'headerCjk', runtime);
  addTextStyleVars(vars, theme, 'quote', styles.quote, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'quote-author', styles.quoteAuthor, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'link', styles.link, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'list', styles.list, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'footer', styles.footer, 'bodyCjk', runtime);
  addTextStyleVars(vars, theme, 'slide-number', styles.slideNumber, 'bodyCjk', runtime);

  const link = styles.link as ThemeLinkStyle;
  vars['--ds-link-decoration'] = link.underline === 'none' ? 'none' : 'underline';
  vars['--ds-link-decoration-style'] = link.underline === 'double' ? 'double' : 'solid';
  vars['--ds-link-decoration-thickness'] =
    link.underline === 'thick'
      ? '3px'
      : link.underline === 'none'
        ? 'auto'
        : '1px';

  const list = styles.list as ThemeListStyle;
  vars['--ds-list-bullet'] = JSON.stringify(
    list.bulletCharacter === ' ' ? ' ' : list.bulletCharacter,
  );
  vars['--ds-list-bullet-color'] = list.bulletColor;
  vars['--ds-list-indent'] = `${list.bulletIndent}px`;
  vars['--ds-list-ordered-indent'] = `${list.orderedBulletIndent}px`;

  vars['--ds-math-color'] = styles.math.color;
  vars['--ds-math-align'] = styles.math.alignment;
  vars['--ds-math-line-height'] = String(styles.math.lineHeight);
  vars['--ds-math-scale'] = String(styles.math.textScale);

  vars['--ds-math-font'] = fontStack(theme, 'math', 'mathCjk', runtime);
  vars['--ds-code-font'] = fontStack(theme, 'code', 'bodyCjk', runtime);

  return vars;
}

export function letterCaseToCss(value: ThemeLetterCase): string {
  return LETTER_CASE[value];
}

export function alignmentToCss(value: ThemeAlignment): string {
  return value;
}
