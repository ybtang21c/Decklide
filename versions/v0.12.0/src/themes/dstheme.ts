import {
  DEFAULT_THEME_FAMILY,
  DEFAULT_THEME_SWATCH,
  getBuiltinTheme,
} from './builtins';
import type { BuiltinThemeEntry } from './builtins';
import { mapDecksetThemeName } from './decksetMapping';
import {
  cloneTheme,
  isSafeThemeColor,
  newThemeId,
  validateThemeObject,
} from './schema';
import type {
  DeckTheme,
  ThemeAlignment,
  ThemeLetterCase,
  ThemeStyles,
  ThemeUnderline,
} from './schema';

/**
 * Versioned, deliberately finite implementation table for FR-18. It maps the
 * Deckset 2.1.1 .dstheme JSON shape that can be inspected locally; unknown
 * fields and structures are reported instead of guessed.
 */
export const DSTHEME_MAPPING_VERSION = 'dstheme-import-2026-12-16.1';
export const DSTHEME_MAX_BYTES = 1024 * 1024;
export const DSTHEME_MAX_NESTING = 12;

export type DsthemeFontReason =
  | 'mapped'
  | 'unknown-family-fallback'
  | 'missing-family-fallback';

export interface DsthemeFontSubstitution {
  styleKey: string;
  role: string;
  source: string;
  target: string;
  reason: DsthemeFontReason;
}

export interface DsthemeLocalFontMatch {
  styleKey: string;
  role: string;
  source: string;
  family: string;
  fallback: string;
  style?: string;
  postscriptName?: string;
}

export interface DsthemeAvailableSystemFont {
  family: string;
  style?: string;
  postscriptName?: string;
}

export interface DsthemeBaseThemeMapping {
  sourceIdentifier: string | null;
  sourceVariant: string | null;
  mappedFamily: string;
  mappedSwatch: number;
  mappedThemeName: string;
  fallbackIdentifier: boolean;
  fallbackVariant: boolean;
}

export interface DsthemeReport {
  fileName: string;
  sourceName: string;
  sourceIdentifier: string | null;
  baseTheme: DsthemeBaseThemeMapping;
  mapped: string[];
  ignored: string[];
  defaults: string[];
  fontSubstitutions: DsthemeFontSubstitution[];
  localFontMatches: DsthemeLocalFontMatch[];
  unsupported: string[];
  warnings: string[];
  errors: string[];
  mappingVersion: string;
  theme?: DeckTheme;
}

interface TextStyleKeyMap {
  color?: string[];
  textScale?: string[];
  alignment?: string[];
  lineHeight?: string[];
  letterCase?: string[];
  font?: string[];
  fontWeight?: string[];
  fontStyle?: string[];
}

interface ConversionContext {
  report: DsthemeReport;
  base: BuiltinThemeEntry;
  theme: DeckTheme;
  sourceStyles: Record<string, Record<string, unknown>>;
  availableSystemFonts: DsthemeAvailableSystemFont[];
}

const KNOWN_STYLE_KEYS = [
  'background',
  'text',
  'textStrong',
  'textEmphasis',
  'header',
  'quote',
  'footer',
  'slideNumber',
  'link',
  'math',
  'list',
] as const;

const REQUIRED_STYLE_KEYS: Array<keyof ThemeStyles> = [
  'background',
  'text',
  'textStrong',
  'textEmphasis',
  'header',
  'quote',
  'quoteAuthor',
  'link',
  'list',
  'math',
  'footer',
  'slideNumber',
];

const TOP_LEVEL_META = new Set(['creationDate', 'importDate', 'type']);

const TEXT_FIELDS = [
  'color',
  'textScale',
  'textAlignment',
  'alignment',
  'lineHeight',
  'letterCase',
  'font',
  'fontWeight',
  'fontStyle',
];

const TEXT_KEY_MAP: TextStyleKeyMap = {
  color: ['color'],
  textScale: ['textScale'],
  alignment: ['alignment', 'textAlignment'],
  lineHeight: ['lineHeight'],
  letterCase: ['letterCase'],
  font: ['font'],
  fontWeight: ['fontWeight'],
  fontStyle: ['fontStyle'],
};

const LINK_KEY_MAP: TextStyleKeyMap = {
  ...TEXT_KEY_MAP,
  color: ['color'],
};

const LIST_KEY_MAP: TextStyleKeyMap = {
  ...TEXT_KEY_MAP,
  color: ['color'],
};

const MATH_KEY_MAP: TextStyleKeyMap = {
  color: ['color'],
  textScale: ['textScale'],
  alignment: ['alignment', 'textAlignment'],
  lineHeight: ['lineHeight'],
};

const QUOTE_KEYS = [
  ...TEXT_FIELDS,
  'quoteColor',
  'quoteTextScale',
  'quoteTextAlignment',
  'quoteLineHeight',
  'quoteLetterCase',
  'quoteFont',
  'quoteFontWeight',
  'quoteFontStyle',
  'quoteAuthorColor',
  'quoteAuthorTextScale',
  'quoteAuthorTextAlignment',
  'quoteAuthorLineHeight',
  'quoteAuthorLetterCase',
  'quoteAuthorFont',
  'quoteAuthorFontWeight',
  'quoteAuthorFontStyle',
];

const STYLE_ALLOWED_FIELDS: Record<string, Set<string>> = {
  background: new Set(['color']),
  text: new Set(TEXT_FIELDS),
  textStrong: new Set(TEXT_FIELDS),
  textEmphasis: new Set(TEXT_FIELDS),
  header: new Set(TEXT_FIELDS),
  footer: new Set(TEXT_FIELDS),
  slideNumber: new Set(TEXT_FIELDS),
  link: new Set([...TEXT_FIELDS, 'underlineStyle']),
  list: new Set([
    ...TEXT_FIELDS,
    'bulletCharacter',
    'bulletColor',
    'bulletCharacterColor',
    'bulletIndent',
    'orderedBulletIndent',
  ]),
  math: new Set(['color', 'alignment', 'textAlignment', 'lineHeight', 'textScale']),
  quote: new Set(QUOTE_KEYS),
};

const FONT_FAMILY_BY_SOURCE: Record<string, string> = {
  // sans-serif fallbacks
  futura: 'Inter Variable',
  futuracondensed: 'Inter Variable',
  avenir: 'Inter Variable',
  avenirnext: 'Inter Variable',
  avenirsans: 'Inter Variable',
  helvetica: 'Inter Variable',
  helveticaneue: 'Inter Variable',
  arial: 'Inter Variable',
  gillsans: 'Inter Variable',
  optima: 'Inter Variable',
  sanfrancisco: 'Inter Variable',
  sfpro: 'Inter Variable',
  sfprodisplay: 'Inter Variable',
  sfprotext: 'Inter Variable',
  inter: 'Inter Variable',
  roboto: 'Inter Variable',
  verdana: 'Inter Variable',
  trebuchetms: 'Inter Variable',
  calibri: 'Inter Variable',
  segoeui: 'Inter Variable',
  // serif fallbacks
  baskerville: 'Source Serif 4 Variable',
  georgia: 'Source Serif 4 Variable',
  times: 'Source Serif 4 Variable',
  timesnewroman: 'Source Serif 4 Variable',
  garamond: 'Source Serif 4 Variable',
  palatino: 'Source Serif 4 Variable',
  didot: 'Source Serif 4 Variable',
  minionpro: 'Source Serif 4 Variable',
  charter: 'Source Serif 4 Variable',
  iowanoldstyle: 'Source Serif 4 Variable',
  hoeflertext: 'Source Serif 4 Variable',
  sourcecustomserif: 'Source Serif 4 Variable',
  sourceserif: 'Source Serif 4 Variable',
  applechancery: 'Source Serif 4 Variable',
  snellroundhand: 'Source Serif 4 Variable',
  zapfino: 'Source Serif 4 Variable',
  brushscriptmt: 'Source Serif 4 Variable',
  // CJK fallbacks
  kaitisc: 'Noto Serif SC Variable',
  kaiti: 'Noto Serif SC Variable',
  stkaitisc: 'Noto Serif SC Variable',
  stkaiti: 'Noto Serif SC Variable',
  songtisc: 'Noto Serif SC Variable',
  stsong: 'Noto Serif SC Variable',
  simsun: 'Noto Serif SC Variable',
  notoserif: 'Noto Serif SC Variable',
  notoserifsc: 'Noto Serif SC Variable',
  notoserifcjk: 'Noto Serif SC Variable',
  sourceserifsc: 'Noto Serif SC Variable',
  pingfang: 'Noto Sans SC Variable',
  pingfangsc: 'Noto Sans SC Variable',
  hiraginosansgb: 'Noto Sans SC Variable',
  heiti: 'Noto Sans SC Variable',
  heitisc: 'Noto Sans SC Variable',
  stheiti: 'Noto Sans SC Variable',
  notosans: 'Noto Sans SC Variable',
  notosanssc: 'Noto Sans SC Variable',
  notosanscjk: 'Noto Sans SC Variable',
  microsoftyahei: 'Noto Sans SC Variable',
  simhei: 'Noto Sans SC Variable',
  // monospace
  menlo: 'JetBrains Mono',
  monaco: 'JetBrains Mono',
  courier: 'JetBrains Mono',
  couriernew: 'JetBrains Mono',
  sfmono: 'JetBrains Mono',
  jetbrainsmono: 'JetBrains Mono',
  sourcecodepro: 'JetBrains Mono',
  anonymouspro: 'JetBrains Mono',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOwn(object: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function addUnique(list: string[], value: string): void {
  if (!list.includes(value)) list.push(value);
}

function normalizeFamilyName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s\-_]+/g, '');
}

function deriveFallbackName(fileName: string): string {
  const base = fileName.replace(/\\/g, '/').split('/').pop() ?? '';
  const withoutExtension = base.replace(/\.dstheme$/i, '').replace(/\.[^.]+$/, '');
  const cleaned = withoutExtension.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return cleaned || 'Imported Theme';
}

function sanitizeThemeName(raw: string, fallback: string): { name: string; changed: boolean } {
  let value = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (!value) value = fallback;
  const points = Array.from(value);
  if (points.length > 80) value = points.slice(0, 80).join('').trim();
  if (!value) value = fallback;
  return { name: value, changed: value !== raw };
}

function hasExcessiveDepth(value: unknown, depth = 0): boolean {
  if (depth > DSTHEME_MAX_NESTING) return true;
  if (Array.isArray(value)) return value.some((item) => hasExcessiveDepth(item, depth + 1));
  if (isRecord(value)) {
    return Object.values(value).some((item) => hasExcessiveDepth(item, depth + 1));
  }
  return false;
}

function deepMergeSource(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const previous = result[key];
    if (isRecord(previous) && isRecord(value)) {
      result[key] = deepMergeSource(previous, value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function mapAlignmentValue(value: unknown): ThemeAlignment | null {
  if (typeof value === 'number') {
    // Deckset's raw numeric alignment follows NSTextAlignment:
    // 0 = left, 1 = right, 2 = center. The reference AEM theme confirms that
    // slideNumber=1 renders right-aligned and quote=2 renders centered.
    if (value === 0) return 'left';
    if (value === 1) return 'right';
    if (value === 2) return 'center';
    return null;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'left') return 'left';
    if (normalized === 'center' || normalized === 'centre') return 'center';
    if (normalized === 'right') return 'right';
  }
  return null;
}

function mapLetterCaseValue(value: unknown): {
  value: ThemeLetterCase | null;
  unsupported?: string;
} {
  if (typeof value === 'number') {
    // The five raw values align with the five automation enum cases exposed
    // by the installed host: default, upper, title, noUpper, reset.
    if (value === 0) return { value: 'default' };
    if (value === 1) return { value: 'upper' };
    if (value === 2) return { value: 'title' };
    if (value === 3) {
      return {
        value: 'default',
        unsupported: 'letterCase=3（noUpper）没有等价的主题字段，已按 default 处理。',
      };
    }
    if (value === 4) return { value: 'default' };
    return { value: null, unsupported: `letterCase=${value} 无法识别，已保留基础主题值。` };
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'default' || normalized === 'none' || normalized === 'reset') {
      return { value: 'default' };
    }
    if (normalized === 'upper' || normalized === 'uppercase') return { value: 'upper' };
    if (normalized === 'title' || normalized === 'capitalize') return { value: 'title' };
    if (normalized === 'noupper') {
      return {
        value: 'default',
        unsupported: 'letterCase=noUpper 没有等价的主题字段，已按 default 处理。',
      };
    }
    return { value: null, unsupported: `letterCase="${value}" 无法识别，已保留基础主题值。` };
  }
  return { value: null, unsupported: 'letterCase 类型无法识别，已保留基础主题值。' };
}

function mapUnderlineValue(value: unknown): {
  value: ThemeUnderline | null;
  unsupported?: string;
} {
  if (typeof value === 'number') {
    if (value === 0) return { value: 'none' };
    if (value === 1) return { value: 'single' };
    if (value === 2) return { value: 'thick' };
    if (value === 3) return { value: 'double' };
    return { value: null, unsupported: `underlineStyle=${value} 无法识别，已保留基础主题值。` };
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'none') return { value: 'none' };
    if (normalized === 'single') return { value: 'single' };
    if (normalized === 'thick') return { value: 'thick' };
    if (normalized === 'double') return { value: 'double' };
    return {
      value: null,
      unsupported: `underlineStyle="${value}" 无法识别，已保留基础主题值。`,
    };
  }
  return { value: null, unsupported: 'underlineStyle 类型无法识别，已保留基础主题值。' };
}

function inferFontWeight(value: string): number | undefined {
  const text = value.toLowerCase();
  if (text.includes('extrabold') || text.includes('ultrabold') || text.includes('extra bold') || text.includes('ultra bold')) return 800;
  if (text.includes('semibold') || text.includes('demibold') || text.includes('semi bold') || text.includes('demi bold')) return 600;
  if (text.includes('extralight') || text.includes('ultralight') || text.includes('extra light') || text.includes('ultra light')) return 200;
  if (text.includes('black')) return 900;
  if (text.includes('heavy')) return 900;
  if (text.includes('bold')) return 700;
  if (text.includes('medium')) return 500;
  if (text.includes('regular') || text.includes('normal') || text.includes('book') || text.includes('roman')) return 400;
  if (text.includes('light')) return 300;
  if (text.includes('thin')) return 100;
  return undefined;
}

function inferFontStyle(value: string): 'normal' | 'italic' {
  const text = value.toLowerCase();
  return text.includes('italic') || text.includes('oblique') ? 'italic' : 'normal';
}

function readFontInfo(value: unknown): {
  family: string | null;
  weight: number | undefined;
  style: 'normal' | 'italic';
  display: string;
} | null {
  if (typeof value === 'string') {
    const family = value.trim();
    if (!family) return null;
    return {
      family,
      weight: undefined,
      style: inferFontStyle(family),
      display: family,
    };
  }
  if (!isRecord(value)) return null;
  const familyName = typeof value.familyName === 'string' ? value.familyName.trim() : '';
  const fullName = typeof value.fullName === 'string' ? value.fullName.trim() : '';
  const memberName = typeof value.memberName === 'string' ? value.memberName.trim() : '';
  const family = familyName || fullName || memberName;
  if (!family) return null;
  const hints = [familyName, fullName, memberName].filter(Boolean).join(' ');
  return {
    family,
    weight: inferFontWeight(hints),
    style: inferFontStyle(hints),
    display: familyName || fullName || memberName,
  };
}

function resolveMappedFamily(name: string): string | undefined {
  const normalized = normalizeFamilyName(name);
  if (FONT_FAMILY_BY_SOURCE[normalized]) return FONT_FAMILY_BY_SOURCE[normalized];
  const stripped = normalized.replace(
    /(regular|medium|bold|italic|oblique|semibold|demibold|extrabold|ultrabold|black|heavy|light|thin|roman|book|normal)$/,
    '',
  );
  return stripped !== normalized ? FONT_FAMILY_BY_SOURCE[stripped] : undefined;
}

function findAvailableSystemFont(
  sourceFamily: string,
  available: readonly DsthemeAvailableSystemFont[],
): DsthemeAvailableSystemFont | undefined {
  const normalized = normalizeFamilyName(sourceFamily);
  const stripped = normalized.replace(
    /(regular|medium|bold|italic|oblique|semibold|demibold|extrabold|ultrabold|black|heavy|light|thin|roman|book|normal)$/,
    '',
  );
  return (
    available.find((font) => normalizeFamilyName(font.family) === normalized) ??
    (stripped !== normalized
      ? available.find((font) => normalizeFamilyName(font.family) === stripped)
      : undefined)
  );
}

function isCjkManifestFamily(family: string): boolean {
  return family === 'Noto Serif SC Variable' || family === 'Noto Sans SC Variable';
}

function fallbackFamilyForRole(context: ConversionContext, styleKey: string, role: string): string {
  const fromRole = context.theme.fonts[role];
  if (fromRole) return fromRole;
  const style = context.theme.styles[styleKey as keyof ThemeStyles] as unknown as
    | Record<string, unknown>
    | undefined;
  const styleFont = typeof style?.font === 'string' ? style.font : undefined;
  if (styleFont && context.theme.fonts[styleFont]) return context.theme.fonts[styleFont];
  return context.theme.fonts.body;
}

function applyFontKey(
  context: ConversionContext,
  style: Record<string, unknown>,
  styleKey: string,
  role: string,
  sourceKey: string,
  value: unknown,
): void {
  const { report } = context;
  const info = readFontInfo(value);
  if (!info || !info.family) {
    if (value !== undefined) {
      report.warnings.push(
        `${styleKey}.${sourceKey} 未包含可识别的 font.familyName/fullName，已保留基础主题字体。`,
      );
    }
    return;
  }
  const normalized = normalizeFamilyName(info.family);
  const mappedFamily = resolveMappedFamily(info.family);
  const targetFamily = mappedFamily ?? fallbackFamilyForRole(context, styleKey, role);
  const reason: DsthemeFontReason = mappedFamily ? 'mapped' : 'unknown-family-fallback';
  context.theme.fonts[role] = targetFamily;
  style.font = role;

  if (info.weight !== undefined) {
    style.fontWeight = info.weight;
  } else if (style.fontWeight === undefined) {
    style.fontWeight = 400;
  }
  style.fontStyle = info.style;

  if (role === 'body' && isCjkManifestFamily(targetFamily)) {
    context.theme.fonts.bodyCjk = targetFamily;
  }
  if (role === 'header' && isCjkManifestFamily(targetFamily)) {
    context.theme.fonts.headerCjk = targetFamily;
  }

  const localMatch = findAvailableSystemFont(info.family, context.availableSystemFonts);
  if (localMatch) {
    context.theme.localFonts = {
      ...(context.theme.localFonts ?? {}),
      [role]: {
        source: 'system',
        family: localMatch.family,
        ...(localMatch.postscriptName ? { postscriptName: localMatch.postscriptName } : {}),
        ...(localMatch.style ? { style: localMatch.style } : {}),
      },
    };
    context.theme.schemaVersion = 2;
    report.localFontMatches.push({
      styleKey,
      role,
      source: info.display,
      family: localMatch.family,
      fallback: targetFamily,
      ...(localMatch.style ? { style: localMatch.style } : {}),
      ...(localMatch.postscriptName ? { postscriptName: localMatch.postscriptName } : {}),
    });
  } else if (normalizeFamilyName(info.family) !== normalizeFamilyName(targetFamily)) {
    const key = `${styleKey}|${role}|${info.display}|${targetFamily}|${reason}`;
    if (
      !report.fontSubstitutions.some(
        (item) =>
          `${item.styleKey}|${item.role}|${item.source}|${item.target}|${item.reason}` === key,
      )
    ) {
      report.fontSubstitutions.push({
        styleKey,
        role,
        source: info.display,
        target: targetFamily,
        reason,
      });
    }
  }
  addUnique(report.mapped, `${styleKey}.${sourceKey} → styles.${styleKey}.font`);
}

function applyColorKey(
  context: ConversionContext,
  style: Record<string, unknown>,
  styleKey: string,
  sourceKey: string,
  value: unknown,
  targetField = 'color',
): void {
  const { report } = context;
  let color: string | null = null;
  if (typeof value === 'string') {
    if (isSafeThemeColor(value)) {
      color = value.trim();
    } else {
      report.errors.push(`${styleKey}.${sourceKey} 不是受支持的安全颜色。`);
      return;
    }
  } else if (isRecord(value)) {
    const channels = ['red', 'green', 'blue'].map((channel) => value[channel]);
    if (!channels.every((channel) => typeof channel === 'number' && Number.isFinite(channel))) {
      report.errors.push(`${styleKey}.${sourceKey} 的 red/green/blue 必须是数值。`);
      return;
    }
    const alphaRaw = value.alpha;
    if (alphaRaw !== undefined && (typeof alphaRaw !== 'number' || !Number.isFinite(alphaRaw))) {
      report.errors.push(`${styleKey}.${sourceKey}.alpha 必须是数值。`);
      return;
    }
    const normalized = [...(channels as number[]), typeof alphaRaw === 'number' ? alphaRaw : 1];
    if (normalized.some((channel) => channel < 0 || channel > 1)) {
      report.warnings.push(`${styleKey}.${sourceKey} 的颜色通道超出 0–1，已夹到边界。`);
    }
    const bytes = normalized.map((channel) =>
      Math.round(Math.max(0, Math.min(1, channel)) * 255),
    );
    const hex = bytes
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    color = bytes[3] === 255 ? `#${hex.slice(0, 6)}` : `#${hex}`;
  } else {
    report.errors.push(`${styleKey}.${sourceKey} 必须是颜色对象或安全颜色字符串。`);
    return;
  }
  if (!color) return;
  style[targetField] = color;
  addUnique(report.mapped, `${styleKey}.${sourceKey} → styles.${styleKey}.${targetField}`);
}

function applyNumberKey(
  context: ConversionContext,
  style: Record<string, unknown>,
  styleKey: string,
  sourceKey: string,
  targetField: string,
  value: unknown,
  min: number,
  max: number,
): void {
  const { report } = context;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    report.errors.push(`${styleKey}.${sourceKey} 必须是数值。`);
    return;
  }
  if (value < min || value > max) {
    report.warnings.push(
      `${styleKey}.${sourceKey}=${value} 超出 ${min}–${max}，已夹到边界。`,
    );
  }
  style[targetField] = Math.max(min, Math.min(max, value));
  addUnique(report.mapped, `${styleKey}.${sourceKey} → styles.${styleKey}.${targetField}`);
}

function applyAlignmentKey(
  context: ConversionContext,
  style: Record<string, unknown>,
  styleKey: string,
  sourceKey: string,
  value: unknown,
): void {
  const { report } = context;
  const mapped = mapAlignmentValue(value);
  if (!mapped) {
    if (typeof value !== 'number' && typeof value !== 'string') {
      report.errors.push(`${styleKey}.${sourceKey} 必须是 left/center/right 或数值对齐。`);
    } else {
      report.unsupported.push(
        `${styleKey}.${sourceKey}=${String(value)} 无法识别，已保留基础主题对齐。`,
      );
    }
    return;
  }
  style.alignment = mapped;
  addUnique(report.mapped, `${styleKey}.${sourceKey} → styles.${styleKey}.alignment`);
}

function applyLetterCaseKey(
  context: ConversionContext,
  style: Record<string, unknown>,
  styleKey: string,
  sourceKey: string,
  value: unknown,
): void {
  const { report } = context;
  const mapped = mapLetterCaseValue(value);
  if (mapped.unsupported) report.unsupported.push(`${styleKey}.${sourceKey}: ${mapped.unsupported}`);
  if (!mapped.value) {
    if (typeof value !== 'number' && typeof value !== 'string') {
      report.errors.push(`${styleKey}.${sourceKey} 必须是数值或字符串 letterCase。`);
    }
    return;
  }
  style.letterCase = mapped.value;
  addUnique(report.mapped, `${styleKey}.${sourceKey} → styles.${styleKey}.letterCase`);
}

function applyExplicitWeight(
  context: ConversionContext,
  style: Record<string, unknown>,
  styleKey: string,
  sourceKey: string,
  value: unknown,
): void {
  const { report } = context;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    report.errors.push(`${styleKey}.${sourceKey} 必须是数值。`);
    return;
  }
  if (value < 100 || value > 900) {
    report.warnings.push(`${styleKey}.${sourceKey}=${value} 超出 100–900，已夹到边界。`);
  }
  style.fontWeight = Math.max(100, Math.min(900, Math.round(value)));
  addUnique(report.mapped, `${styleKey}.${sourceKey} → styles.${styleKey}.fontWeight`);
}

function applyExplicitFontStyle(
  context: ConversionContext,
  style: Record<string, unknown>,
  styleKey: string,
  sourceKey: string,
  value: unknown,
): void {
  const { report } = context;
  if (typeof value !== 'string') {
    report.errors.push(`${styleKey}.${sourceKey} 必须是 normal 或 italic。`);
    return;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized !== 'normal' && normalized !== 'italic' && normalized !== 'regular' && normalized !== 'roman') {
    report.unsupported.push(
      `${styleKey}.${sourceKey}="${value}" 无法识别，已保留基础主题字型。`,
    );
    return;
  }
  const fontStyle = normalized === 'italic' ? 'italic' : 'normal';
  style.fontStyle = fontStyle;
  addUnique(report.mapped, `${styleKey}.${sourceKey} → styles.${styleKey}.fontStyle`);
}

function applyTextMapping(
  context: ConversionContext,
  styleKey: keyof ThemeStyles,
  keys: TextStyleKeyMap,
  role: string | null,
): void {
  const { report } = context;
  const source =
    context.sourceStyles[styleKey] ??
    (styleKey === 'quoteAuthor' ? context.sourceStyles.quote : undefined);
  if (!source) return;
  const style = context.theme.styles[styleKey] as unknown as Record<string, unknown>;

  for (const key of keys.color ?? []) {
    if (!hasOwn(source, key)) continue;
    applyColorKey(context, style, styleKey, key, source[key]);
  }
  for (const key of keys.textScale ?? []) {
    if (!hasOwn(source, key)) continue;
    applyNumberKey(context, style, styleKey, key, 'textScale', source[key], 0.25, 10);
  }
  for (const key of keys.alignment ?? []) {
    if (!hasOwn(source, key)) continue;
    applyAlignmentKey(context, style, styleKey, key, source[key]);
  }
  for (const key of keys.lineHeight ?? []) {
    if (!hasOwn(source, key)) continue;
    applyNumberKey(context, style, styleKey, key, 'lineHeight', source[key], 0.5, 5);
  }
  for (const key of keys.letterCase ?? []) {
    if (!hasOwn(source, key)) continue;
    applyLetterCaseKey(context, style, styleKey, key, source[key]);
  }
  if (role) {
    for (const key of keys.font ?? []) {
      if (!hasOwn(source, key)) continue;
      applyFontKey(context, style, styleKey, role, key, source[key]);
    }
  }
  for (const key of keys.fontWeight ?? []) {
    if (!hasOwn(source, key)) continue;
    applyExplicitWeight(context, style, styleKey, key, source[key]);
  }
  for (const key of keys.fontStyle ?? []) {
    if (!hasOwn(source, key)) continue;
    applyExplicitFontStyle(context, style, styleKey, key, source[key]);
  }
}

function recordUnknownFields(
  report: DsthemeReport,
  styleKey: string,
  source: Record<string, unknown>,
): void {
  const allowed = STYLE_ALLOWED_FIELDS[styleKey];
  for (const key of Object.keys(source)) {
    if (key === '__deckset_model_version') {
      addUnique(report.ignored, `${styleKey}.__deckset_model_version（模型元信息）`);
    } else if (allowed && !allowed.has(key)) {
      addUnique(report.ignored, `${styleKey}.${key}（未知字段）`);
    }
  }
}

function baseMappingFor(
  sourceIdentifier: string | null,
  sourceVariant: string | null,
): {
  mapping: DsthemeBaseThemeMapping;
  entry: BuiltinThemeEntry;
  unsupported: string[];
} {
  const unsupported: string[] = [];
  const mapped = sourceIdentifier ? mapDecksetThemeName(sourceIdentifier) : null;
  let fallbackIdentifier = false;
  let family = mapped?.family ?? DEFAULT_THEME_FAMILY;
  if (!mapped) {
    fallbackIdentifier = true;
    if (sourceIdentifier) {
      unsupported.push(
        `baseTheme.identifier="${sourceIdentifier}" 未在映射表中，使用默认主题 ${DEFAULT_THEME_FAMILY}。`,
      );
    } else {
      unsupported.push('缺少可识别的 baseTheme.identifier，使用默认主题。');
    }
  }
  let swatch = DEFAULT_THEME_SWATCH;
  let fallbackVariant = false;
  if (sourceVariant) {
    const match = /^(?:scheme)?\s*([1-9]\d*)$/i.exec(sourceVariant.trim());
    const candidate = match ? Number(match[1]) : NaN;
    if (candidate >= 1 && candidate <= 3) {
      swatch = candidate;
    } else {
      fallbackVariant = true;
      unsupported.push(
        `baseTheme.variantIdentifier="${sourceVariant}" 没有对应的内置配色，使用默认变体。`,
      );
    }
  } else {
    fallbackVariant = true;
  }
  if (fallbackIdentifier) {
    family = DEFAULT_THEME_FAMILY;
    swatch = DEFAULT_THEME_SWATCH;
  }
  const entry =
    getBuiltinTheme(family, swatch) ??
    getBuiltinTheme(DEFAULT_THEME_FAMILY, DEFAULT_THEME_SWATCH);
  if (!entry) throw new Error('Default built-in theme is missing');
  return {
    entry,
    unsupported,
    mapping: {
      sourceIdentifier,
      sourceVariant,
      mappedFamily: fallbackIdentifier ? DEFAULT_THEME_FAMILY : family,
      mappedSwatch: fallbackIdentifier ? DEFAULT_THEME_SWATCH : swatch,
      mappedThemeName: entry.theme.name,
      fallbackIdentifier,
      fallbackVariant,
    },
  };
}

function errorOnlyReport(
  fileName: string,
  message: string,
): DsthemeReport {
  const fallback = deriveFallbackName(fileName);
  const { mapping } = baseMappingFor(null, null);
  return {
    fileName,
    sourceName: fallback,
    sourceIdentifier: null,
    baseTheme: mapping,
    mapped: [],
    ignored: [],
    defaults: [],
    fontSubstitutions: [],
    localFontMatches: [],
    unsupported: [],
    warnings: [],
    errors: [message],
    mappingVersion: DSTHEME_MAPPING_VERSION,
  };
}

export function createDsthemeFailureReport(
  fileName: string,
  message: string,
): DsthemeReport {
  return errorOnlyReport(fileName, message);
}

/**
 * Parse the finite Deckset 2.1.1 JSON shape and return a conversion report.
 * Nothing is written to the theme library here; callers must display the
 * report and explicitly confirm before saving the returned theme.
 */
export function parseDstheme(
  text: string,
  options: {
    fileName?: string;
    availableSystemFonts?: DsthemeAvailableSystemFont[];
  } = {},
): DsthemeReport {
  const fileName = options.fileName ?? 'theme.dstheme';
  if (new TextEncoder().encode(text).length > DSTHEME_MAX_BYTES) {
    return createDsthemeFailureReport(
      fileName,
      `文件超过 ${Math.round(DSTHEME_MAX_BYTES / 1024)} KiB 的 .dstheme 导入上限。`,
    );
  }
  const jsonText = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    return createDsthemeFailureReport(
      fileName,
      `.dstheme 不是合法 JSON：${error instanceof Error ? error.message : '解析失败'}`,
    );
  }
  if (!isRecord(parsed)) {
    return createDsthemeFailureReport(fileName, '.dstheme 顶层必须是一个 JSON 对象。');
  }
  if (hasExcessiveDepth(parsed)) {
    return createDsthemeFailureReport(fileName, '.dstheme 的嵌套层级过深。');
  }
  if (
    !('baseTheme' in parsed) &&
    !('baseCustomizations' in parsed) &&
    !('customizations' in parsed)
  ) {
    return createDsthemeFailureReport(
      fileName,
      '.dstheme 缺少可识别的 baseTheme/baseCustomizations/customizations 结构。',
    );
  }

  const fallbackName = deriveFallbackName(fileName);
  const sourceNameRaw = typeof parsed.name === 'string' ? parsed.name : fallbackName;
  const report: DsthemeReport = {
    fileName,
    sourceName: sourceNameRaw,
    sourceIdentifier:
      typeof parsed.identifier === 'string' && parsed.identifier.trim()
        ? parsed.identifier.trim()
        : null,
    baseTheme: baseMappingFor(null, null).mapping,
    mapped: [],
    ignored: [],
    defaults: [],
    fontSubstitutions: [],
    localFontMatches: [],
    unsupported: [],
    warnings: [],
    errors: [],
    mappingVersion: DSTHEME_MAPPING_VERSION,
  };

  if ('name' in parsed && typeof parsed.name !== 'string') {
    report.errors.push('name 必须是字符串。');
  }
  if ('identifier' in parsed && parsed.identifier !== undefined && typeof parsed.identifier !== 'string') {
    report.warnings.push('identifier 不是字符串，已忽略溯源 ID。');
  }
  if ('baseTheme' in parsed && parsed.baseTheme !== undefined && !isRecord(parsed.baseTheme)) {
    report.errors.push('baseTheme 必须是对象。');
  }
  const baseThemeObject = isRecord(parsed.baseTheme) ? parsed.baseTheme : null;
  if (baseThemeObject) {
    for (const key of Object.keys(baseThemeObject)) {
      if (key !== 'identifier' && key !== 'variantIdentifier') {
        addUnique(report.ignored, `baseTheme.${key}（未知字段）`);
      }
    }
    if (
      baseThemeObject.identifier !== undefined &&
      typeof baseThemeObject.identifier !== 'string'
    ) {
      report.warnings.push('baseTheme.identifier 不是字符串，已按未知基础主题处理。');
    }
    if (
      baseThemeObject.variantIdentifier !== undefined &&
      typeof baseThemeObject.variantIdentifier !== 'string'
    ) {
      report.warnings.push('baseTheme.variantIdentifier 不是字符串，已按未知变体处理。');
    }
  }
  const sourceBaseIdentifier =
    baseThemeObject && typeof baseThemeObject.identifier === 'string'
      ? baseThemeObject.identifier.trim()
      : null;
  const sourceBaseVariant =
    baseThemeObject && typeof baseThemeObject.variantIdentifier === 'string'
      ? baseThemeObject.variantIdentifier.trim()
      : null;
  const baseResult = baseMappingFor(sourceBaseIdentifier, sourceBaseVariant);
  report.baseTheme = baseResult.mapping;
  for (const item of baseResult.unsupported) addUnique(report.unsupported, item);

  for (const key of Object.keys(parsed)) {
    if (
      key === 'name' ||
      key === 'identifier' ||
      key === 'baseTheme' ||
      key === 'baseCustomizations' ||
      key === 'customizations'
    ) {
      continue;
    }
    if (TOP_LEVEL_META.has(key)) {
      addUnique(report.ignored, `${key}（元信息）`);
    } else {
      addUnique(report.ignored, `${key}（未知顶层字段）`);
    }
  }

  const containers: Array<{ label: string; value: unknown }> = [
    { label: 'baseCustomizations', value: parsed.baseCustomizations },
    { label: 'customizations', value: parsed.customizations },
  ];
  const sourceStyles: Record<string, Record<string, unknown>> = {};
  for (const container of containers) {
    if (container.value === undefined) continue;
    if (!isRecord(container.value)) {
      report.errors.push(`${container.label} 必须是对象。`);
      continue;
    }
    for (const [key, value] of Object.entries(container.value)) {
      if (key === '__deckset_model_version') {
        addUnique(report.ignored, `${container.label}.${key}（模型元信息）`);
        continue;
      }
      if (!(KNOWN_STYLE_KEYS as readonly string[]).includes(key)) {
        addUnique(report.ignored, `${container.label}.${key}（未知样式类别）`);
        continue;
      }
      if (!isRecord(value)) {
        report.errors.push(`${container.label}.${key} 必须是样式对象。`);
        continue;
      }
      const existing = sourceStyles[key] ?? {};
      sourceStyles[key] = deepMergeSource(existing, value);
    }
  }

  for (const [styleKey, source] of Object.entries(sourceStyles)) {
    recordUnknownFields(report, styleKey, source);
  }

  if (report.errors.length > 0) {
    report.defaults.push(
      `转换未完成；未使用的字段会回退到基础主题“${report.baseTheme.mappedThemeName}”。`,
    );
    return report;
  }

  const theme = cloneTheme(baseResult.entry.theme);
  theme.id = newThemeId();
  const sanitized = sanitizeThemeName(sourceNameRaw, fallbackName);
  theme.name = sanitized.name;
  if (sanitized.changed) {
    report.warnings.push(
      '主题名称含控制字符、为空或超过 80 个字符，已清理/截断；可在导入前修改。',
    );
  }
  if (typeof parsed.name !== 'string' || !parsed.name.trim()) {
    report.warnings.push('未提供可用的主题名称，使用文件名作为默认名称。');
  }

  const context: ConversionContext = {
    report,
    base: baseResult.entry,
    theme,
    sourceStyles,
    availableSystemFonts: options.availableSystemFonts ?? [],
  };

  if (sourceStyles.background) {
    applyTextMapping(context, 'background', { color: ['color'] }, null);
  }
  if (sourceStyles.text) {
    applyTextMapping(context, 'text', TEXT_KEY_MAP, 'body');
  }
  if (sourceStyles.textStrong) {
    applyTextMapping(context, 'textStrong', TEXT_KEY_MAP, 'textStrong');
  }
  if (sourceStyles.textEmphasis) {
    applyTextMapping(context, 'textEmphasis', TEXT_KEY_MAP, 'textEmphasis');
  }
  if (sourceStyles.header) {
    applyTextMapping(context, 'header', TEXT_KEY_MAP, 'header');
  }
  if (sourceStyles.footer) {
    applyTextMapping(context, 'footer', TEXT_KEY_MAP, 'footer');
  }
  if (sourceStyles.slideNumber) {
    applyTextMapping(context, 'slideNumber', TEXT_KEY_MAP, 'slideNumber');
  }
  if (sourceStyles.link) {
    applyTextMapping(context, 'link', LINK_KEY_MAP, 'link');
    const source = sourceStyles.link;
    if (hasOwn(source, 'underlineStyle')) {
      const mapped = mapUnderlineValue(source.underlineStyle);
      if (mapped.unsupported) {
        report.unsupported.push(`link.underlineStyle: ${mapped.unsupported}`);
      }
      if (mapped.value) {
        (theme.styles.link as unknown as Record<string, unknown>).underline = mapped.value;
        addUnique(report.mapped, 'link.underlineStyle → styles.link.underline');
      } else if (typeof source.underlineStyle !== 'number' && typeof source.underlineStyle !== 'string') {
        report.errors.push('link.underlineStyle 必须是数值或字符串。');
      }
    }
  }
  if (sourceStyles.math) {
    applyTextMapping(context, 'math', MATH_KEY_MAP, null);
  }
  if (sourceStyles.quote) {
    applyTextMapping(context, 'quote', {
      ...TEXT_KEY_MAP,
      color: ['color', 'quoteColor'],
      textScale: ['textScale', 'quoteTextScale'],
      alignment: ['alignment', 'textAlignment', 'quoteTextAlignment'],
      lineHeight: ['lineHeight', 'quoteLineHeight'],
      letterCase: ['letterCase', 'quoteLetterCase'],
      font: ['font', 'quoteFont'],
      fontWeight: ['fontWeight', 'quoteFontWeight'],
      fontStyle: ['fontStyle', 'quoteFontStyle'],
    }, 'quote');
    applyTextMapping(context, 'quoteAuthor', {
      color: ['quoteAuthorColor'],
      textScale: ['quoteAuthorTextScale'],
      alignment: ['quoteAuthorTextAlignment'],
      lineHeight: ['quoteAuthorLineHeight'],
      letterCase: ['quoteAuthorLetterCase'],
      font: ['quoteAuthorFont'],
      fontWeight: ['quoteAuthorFontWeight'],
      fontStyle: ['quoteAuthorFontStyle'],
    }, 'quoteAuthor');
  }
  if (sourceStyles.list) {
    applyTextMapping(context, 'list', LIST_KEY_MAP, 'list');
    const source = sourceStyles.list;
    const style = theme.styles.list as unknown as Record<string, unknown>;
    if (hasOwn(source, 'bulletCharacter')) {
      const value = source.bulletCharacter;
      if (typeof value !== 'string') {
        report.errors.push('list.bulletCharacter 必须是字符串。');
      } else if (
        /[\r\n\t]/.test(value) ||
        Array.from(value).length > 4
      ) {
        report.unsupported.push(
          'list.bulletCharacter 超过 4 个字符或包含控制字符，已保留基础主题的列表符号。',
        );
      } else {
        style.bulletCharacter = value;
        addUnique(report.mapped, 'list.bulletCharacter → styles.list.bulletCharacter');
      }
    }
    for (const bulletKey of ['bulletCharacterColor', 'bulletColor']) {
      if (!hasOwn(source, bulletKey)) continue;
      applyColorKey(context, style, 'list', bulletKey, source[bulletKey], 'bulletColor');
    }
    if (hasOwn(style, 'color') && !hasOwn(source, 'bulletCharacterColor') && !hasOwn(source, 'bulletColor')) {
      style.bulletColor = style.color;
      report.defaults.push('list.bulletColor 继承 list.color；如未提供则使用基础主题值。');
    }
    if (hasOwn(source, 'bulletIndent')) {
      applyNumberKey(context, style, 'list', 'bulletIndent', 'bulletIndent', source.bulletIndent, 0, 200);
    }
    if (hasOwn(source, 'orderedBulletIndent')) {
      applyNumberKey(
        context,
        style,
        'list',
        'orderedBulletIndent',
        'orderedBulletIndent',
        source.orderedBulletIndent,
        0,
        200,
      );
    }
  }

  for (const styleKey of REQUIRED_STYLE_KEYS) {
    if (styleKey === 'quoteAuthor') {
      if (!sourceStyles.quote || !hasQuoteAuthorFields(sourceStyles.quote)) {
        report.defaults.push('styles.quoteAuthor 使用基础主题值补齐。');
      }
      continue;
    }
    if (!sourceStyles[styleKey]) {
      report.defaults.push(`styles.${styleKey} 使用基础主题值补齐。`);
    }
  }
  report.defaults.push(
    `未在 .dstheme 中提供的字段和字体角色使用基础主题“${baseResult.entry.theme.name}”的对应值补齐。`,
  );

  if (report.errors.length === 0) {
    const validation = validateThemeObject(theme);
    if (!validation.ok) {
      for (const error of validation.errors.slice(0, 8)) {
        report.errors.push(`转换结果未通过主题校验：${error.path} ${error.message}`);
      }
    } else {
      report.theme = validation.theme;
    }
  }

  return report;
}

function hasQuoteAuthorFields(source: Record<string, unknown>): boolean {
  return Object.keys(source).some((key) => key.startsWith('quoteAuthor'));
}
