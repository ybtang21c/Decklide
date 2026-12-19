import colorNames from 'color-name';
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

type RgbaColor = { r: number; g: number; b: number; a: number };

const NAMED_RGB = colorNames as unknown as Record<string, [number, number, number]>;

function parseAlphaPart(part: string): number | undefined {
  const value = part.trim();
  if (value.endsWith('%')) {
    const numeric = Number(value.slice(0, -1));
    if (!Number.isFinite(numeric)) return undefined;
    return Math.min(1, Math.max(0, numeric / 100));
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return undefined;
  return Math.min(1, Math.max(0, numeric));
}

function parseRgbPart(part: string): number | undefined {
  const value = part.trim();
  if (value.endsWith('%')) {
    const numeric = Number(value.slice(0, -1));
    if (!Number.isFinite(numeric)) return undefined;
    return (Math.min(100, Math.max(0, numeric)) / 100) * 255;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return undefined;
  return Math.min(255, Math.max(0, numeric));
}

function parseCssColor(input: string): RgbaColor | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

  if (value.startsWith('#')) {
    const hex = value.slice(1);
    if (![3, 4, 6, 8].includes(hex.length)) return null;
    const expanded =
      hex.length <= 4
        ? hex
            .split('')
            .map((part) => `${part}${part}`)
            .join('')
        : hex;
    const r = Number.parseInt(expanded.slice(0, 2), 16);
    const g = Number.parseInt(expanded.slice(2, 4), 16);
    const b = Number.parseInt(expanded.slice(4, 6), 16);
    const a =
      expanded.length === 8
        ? Number.parseInt(expanded.slice(6, 8), 16) / 255
        : 1;
    if ([r, g, b, a].some((part) => !Number.isFinite(part))) return null;
    return { r, g, b, a };
  }

  const named = NAMED_RGB[value];
  if (named) return { r: named[0], g: named[1], b: named[2], a: 1 };

  const rgbMatch = /^rgba?\((.*)\)$/.exec(value);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(',').map((part) => part.trim());
    if (parts.length !== 3 && parts.length !== 4) return null;
    const r = parseRgbPart(parts[0]);
    const g = parseRgbPart(parts[1]);
    const b = parseRgbPart(parts[2]);
    const a = parts.length === 4 ? parseAlphaPart(parts[3]) : 1;
    if (r === undefined || g === undefined || b === undefined || a === undefined) {
      return null;
    }
    return { r, g, b, a };
  }

  const hslMatch = /^hsla?\((.*)\)$/.exec(value);
  if (hslMatch) {
    const parts = hslMatch[1].split(',').map((part) => part.trim());
    if (parts.length !== 3 && parts.length !== 4) return null;
    const hue = Number(parts[0].replace(/deg$/, ''));
    const saturation = Number(parts[1].replace(/%$/, ''));
    const lightness = Number(parts[2].replace(/%$/, ''));
    const a = parts.length === 4 ? parseAlphaPart(parts[3]) : 1;
    if (
      !Number.isFinite(hue) ||
      !Number.isFinite(saturation) ||
      !Number.isFinite(lightness) ||
      a === undefined
    ) {
      return null;
    }
    const h = ((hue % 360) + 360) % 360;
    const s = Math.min(1, Math.max(0, saturation / 100));
    const l = Math.min(1, Math.max(0, lightness / 100));
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    const [r1, g1, b1] =
      h < 60
        ? [c, x, 0]
        : h < 120
          ? [x, c, 0]
          : h < 180
            ? [0, c, x]
            : h < 240
              ? [0, x, c]
              : h < 300
                ? [x, 0, c]
                : [c, 0, x];
    return {
      r: Math.round((r1 + m) * 255),
      g: Math.round((g1 + m) * 255),
      b: Math.round((b1 + m) * 255),
      a,
    };
  }

  return null;
}

function relativeLuminance(color: RgbaColor): number {
  const channel = (value: number): number => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel(color.r) +
    0.7152 * channel(color.g) +
    0.0722 * channel(color.b)
  );
}

/**
 * Browser approximation of Deckset's per-theme image filter. Deckset derives
 * this from the effective theme (the app's resolved theme, including any
 * Deckset baseTheme mapping). We keep the same inputs: theme background and
 * text colors. The tint is a theme-background wash; the brightness direction
 * follows the foreground/background contrast. No extra theme JSON field is
 * needed.
 */
function themeImageFilterVars(theme: DeckTheme): ThemeCssVariables {
  const background = parseCssColor(theme.styles.background.color);
  const foreground = parseCssColor(theme.styles.text.color);
  const backgroundLum = background ? relativeLuminance(background) : 0.5;
  const foregroundLum = foreground
    ? relativeLuminance(foreground)
    : backgroundLum > 0.5
      ? 0
      : 1;
  const contrast = Math.abs(foregroundLum - backgroundLum);
  const foregroundIsLighter = foregroundLum >= backgroundLum;
  const brightness = Math.min(
    1.14,
    Math.max(0.86, 1 + (foregroundIsLighter ? -1 : 1) * (0.06 + contrast * 0.08)),
  );
  const overlayOpacity = Math.min(0.5, Math.max(0.3, 0.32 + contrast * 0.14));

  return {
    '--ds-theme-image-filter': `saturate(0.86) brightness(${brightness.toFixed(3)})`,
    '--ds-theme-image-overlay-color': theme.styles.background.color,
    '--ds-theme-image-overlay-opacity': overlayOpacity.toFixed(3),
  };
}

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

  Object.assign(vars, themeImageFilterVars(theme));

  return vars;
}

export function letterCaseToCss(value: ThemeLetterCase): string {
  return LETTER_CASE[value];
}

export function alignmentToCss(value: ThemeAlignment): string {
  return value;
}
