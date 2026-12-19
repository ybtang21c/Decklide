import colorNames from 'color-name';
import { load as parseYaml } from 'js-yaml';

export type ThemeAlignment = 'left' | 'center' | 'right';
export type ThemeFontStyle = 'normal' | 'italic';
export type ThemeLetterCase = 'default' | 'upper' | 'title';
export type ThemeUnderline = 'none' | 'single' | 'thick' | 'double';

export interface ThemeBackgroundStyle {
  color: string;
}

export interface ThemeTextStyle {
  font: string;
  fontWeight: number;
  fontStyle: ThemeFontStyle;
  color: string;
  alignment: ThemeAlignment;
  lineHeight: number;
  textScale: number;
  letterCase: ThemeLetterCase;
}

export interface ThemeLinkStyle extends ThemeTextStyle {
  underline: ThemeUnderline;
}

export interface ThemeListStyle extends ThemeTextStyle {
  bulletCharacter: string;
  bulletColor: string;
  bulletIndent: number;
  orderedBulletIndent: number;
}

export interface ThemeMathStyle {
  color: string;
  alignment: ThemeAlignment;
  lineHeight: number;
  textScale: number;
}

export interface ThemeStyles {
  background: ThemeBackgroundStyle;
  text: ThemeTextStyle;
  textStrong: ThemeTextStyle;
  textEmphasis: ThemeTextStyle;
  header: ThemeTextStyle;
  quote: ThemeTextStyle;
  quoteAuthor: ThemeTextStyle;
  link: ThemeLinkStyle;
  list: ThemeListStyle;
  math: ThemeMathStyle;
  footer: ThemeTextStyle;
  slideNumber: ThemeTextStyle;
}

export type ThemeSchemaVersion = 1 | 2;

export interface SystemLocalFontRef {
  source: 'system';
  family: string;
  postscriptName?: string;
  style?: string;
}

export interface LibraryLocalFontRef {
  source: 'library';
  fontId: string;
  family?: string;
  style?: string;
}

export type LocalFontRef = SystemLocalFontRef | LibraryLocalFontRef;

export interface DeckTheme {
  format: 'deckup-theme';
  schemaVersion: ThemeSchemaVersion;
  id: string;
  name: string;
  fonts: Record<string, string>;
  styles: ThemeStyles;
  localFonts?: Record<string, LocalFontRef>;
}

export interface ThemeValidationError {
  path: string;
  message: string;
}

export type ThemeValidationResult =
  | { ok: true; theme: DeckTheme; errors: [] }
  | { ok: false; errors: ThemeValidationError[] };

export const THEME_JSON_MAX_BYTES = 256 * 1024;
export const THEME_JSON_MAX_DEPTH = 32;
export const FONT_MANIFEST_VERSION = '1';

export const FONT_MANIFEST = [
  {
    family: 'Inter Variable',
    label: 'Inter',
    description: '现代无衬线体，适合屏幕与界面',
    generic: 'sans-serif',
  },
  {
    family: 'Source Serif 4 Variable',
    label: 'Source Serif 4',
    description: '温暖的编辑衬线体',
    generic: 'serif',
  },
  {
    family: 'JetBrains Mono',
    label: 'JetBrains Mono',
    description: '清晰等宽体，适合代码',
    generic: 'monospace',
  },
  {
    family: 'Noto Sans SC Variable',
    label: 'Noto Sans SC',
    description: '思源黑体，中文无衬线',
    generic: 'sans-serif',
  },
  {
    family: 'Noto Serif SC Variable',
    label: 'Noto Serif SC',
    description: '思源宋体，中文衬线',
    generic: 'serif',
  },
] as const;

export const FONT_FAMILIES = new Set<string>(
  FONT_MANIFEST.map((font) => font.family),
);

export const REQUIRED_FONT_ROLES = [
  'body',
  'bodyCjk',
  'math',
  'mathCjk',
  'code',
] as const;

export const REQUIRED_STYLE_KEYS = [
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
] as const;

export const TEXT_FIELDS = [
  'font',
  'fontWeight',
  'fontStyle',
  'color',
  'alignment',
  'lineHeight',
  'textScale',
  'letterCase',
] as const;

const NAMED_COLORS = new Set([
  ...Object.keys(colorNames),
  'transparent',
]);

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FONT_ROLE = /^[A-Za-z][A-Za-z0-9]*$/;

const ALIGNMENTS: ThemeAlignment[] = ['left', 'center', 'right'];
const FONT_STYLES: ThemeFontStyle[] = ['normal', 'italic'];
const LETTER_CASES: ThemeLetterCase[] = ['default', 'upper', 'title'];
const UNDERLINES: ThemeUnderline[] = ['none', 'single', 'thick', 'double'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPercent(value: number): boolean {
  return value >= 0 && value <= 100;
}

function validRgb(value: string): boolean {
  const match = /^rgba?\((.*)\)$/i.exec(value.trim());
  if (!match) return false;
  const parts = match[1].split(',').map((part) => part.trim());
  if (parts.length !== 3 && parts.length !== 4) return false;
  for (let index = 0; index < 3; index += 1) {
    const part = parts[index];
    if (part.endsWith('%')) {
      const number = Number(part.slice(0, -1));
      if (!Number.isFinite(number) || !isPercent(number)) return false;
    } else {
      const number = Number(part);
      if (!Number.isFinite(number) || number < 0 || number > 255) return false;
    }
  }
  if (parts[3] !== undefined) {
    const alpha = parts[3];
    if (alpha.endsWith('%')) {
      const number = Number(alpha.slice(0, -1));
      if (!Number.isFinite(number) || !isPercent(number)) return false;
    } else {
      const number = Number(alpha);
      if (!Number.isFinite(number) || number < 0 || number > 1) return false;
    }
  }
  return true;
}

function validHsl(value: string): boolean {
  const match = /^hsla?\((.*)\)$/i.exec(value.trim());
  if (!match) return false;
  const parts = match[1].split(',').map((part) => part.trim());
  if (parts.length !== 3 && parts.length !== 4) return false;
  const hue = Number(parts[0].replace(/deg$/i, ''));
  if (!Number.isFinite(hue)) return false;
  for (const part of parts.slice(1, 3)) {
    if (!part.endsWith('%')) return false;
    const number = Number(part.slice(0, -1));
    if (!Number.isFinite(number) || !isPercent(number)) return false;
  }
  if (parts[3] !== undefined) {
    const alpha = parts[3];
    if (alpha.endsWith('%')) {
      const number = Number(alpha.slice(0, -1));
      if (!Number.isFinite(number) || !isPercent(number)) return false;
    } else {
      const number = Number(alpha);
      if (!Number.isFinite(number) || number < 0 || number > 1) return false;
    }
  }
  return true;
}

export function isSafeThemeColor(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const color = value.trim();
  if (!color) return false;
  if (HEX_COLOR.test(color)) return true;
  if (NAMED_COLORS.has(color.toLowerCase())) return true;
  return validRgb(color) || validHsl(color);
}

function validString(
  errors: ThemeValidationError[],
  path: string,
  value: unknown,
): value is string {
  if (typeof value !== 'string') {
    errors.push({ path, message: '必须是字符串' });
    return false;
  }
  return true;
}

function exactKeys(
  errors: ThemeValidationError[],
  path: string,
  object: Record<string, unknown>,
  allowed: readonly string[],
  required: readonly string[],
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(object)) {
    if (!allowedSet.has(key)) {
      errors.push({ path: `${path}.${key}`, message: '未知字段' });
    }
  }
  for (const key of required) {
    if (!(key in object)) {
      errors.push({ path: `${path}.${key}`, message: '缺少必需字段' });
    }
  }
}

function validateTextStyle(
  errors: ThemeValidationError[],
  path: string,
  input: unknown,
  fonts: Record<string, unknown>,
  extras: readonly string[] = [],
  requiredExtras: readonly string[] = [],
): void {
  if (!isRecord(input)) {
    errors.push({ path, message: '必须是对象' });
    return;
  }

  exactKeys(
    errors,
    path,
    input,
    [...TEXT_FIELDS, ...extras],
    [...TEXT_FIELDS, ...requiredExtras],
  );

  if (typeof input.font !== 'string') {
    errors.push({ path: `${path}.font`, message: '必须是字体角色名' });
  } else if (!(input.font in fonts)) {
    errors.push({ path: `${path}.font`, message: `字体角色不存在：${input.font}` });
  }
  if (
    typeof input.fontWeight !== 'number' ||
    !Number.isInteger(input.fontWeight) ||
    input.fontWeight < 100 ||
    input.fontWeight > 900
  ) {
    errors.push({ path: `${path}.fontWeight`, message: '必须是 100–900 的整数' });
  }
  if (!FONT_STYLES.includes(input.fontStyle as ThemeFontStyle)) {
    errors.push({ path: `${path}.fontStyle`, message: '必须是 normal 或 italic' });
  }
  if (!isSafeThemeColor(input.color)) {
    errors.push({ path: `${path}.color`, message: '不是受支持的安全颜色' });
  }
  if (!ALIGNMENTS.includes(input.alignment as ThemeAlignment)) {
    errors.push({ path: `${path}.alignment`, message: '必须是 left、center 或 right' });
  }
  if (!clampNumber(input.lineHeight) || input.lineHeight < 0.5 || input.lineHeight > 5) {
    errors.push({ path: `${path}.lineHeight`, message: '必须是 0.5–5 的数值' });
  }
  if (!clampNumber(input.textScale) || input.textScale < 0.25 || input.textScale > 10) {
    errors.push({ path: `${path}.textScale`, message: '必须是 0.25–10 的数值' });
  }
  if (!LETTER_CASES.includes(input.letterCase as ThemeLetterCase)) {
    errors.push({ path: `${path}.letterCase`, message: '必须是 default、upper 或 title' });
  }

  for (const extra of extras) {
    if (!(extra in input)) continue;
    if (extra === 'underline') {
      if (!UNDERLINES.includes(input.underline as ThemeUnderline)) {
        errors.push({ path: `${path}.underline`, message: '必须是 none、single、thick 或 double' });
      }
    } else if (extra === 'bulletCharacter') {
      if (
        typeof input.bulletCharacter !== 'string' ||
        /[\r\n\t]/.test(input.bulletCharacter) ||
        Array.from(input.bulletCharacter).length > 4
      ) {
        errors.push({ path: `${path}.bulletCharacter`, message: '必须是最多 4 个可见/空格字符且不含控制字符' });
      }
    } else if (extra === 'bulletColor') {
      if (!isSafeThemeColor(input.bulletColor)) {
        errors.push({ path: `${path}.bulletColor`, message: '不是受支持的安全颜色' });
      }
    } else if (extra === 'bulletIndent' || extra === 'orderedBulletIndent') {
      if (!clampNumber(input[extra]) || input[extra] < 0 || input[extra] > 200) {
        errors.push({ path: `${path}.${extra}`, message: '必须是 0–200 的数值' });
      }
    }
  }
}

export function validateThemeObject(input: unknown): ThemeValidationResult {
  const errors: ThemeValidationError[] = [];
  if (!isRecord(input)) {
    return { ok: false, errors: [{ path: '$', message: '主题必须是 JSON 对象' }] };
  }

  exactKeys(
    errors,
    'theme',
    input,
    ['format', 'schemaVersion', 'id', 'name', 'fonts', 'styles', 'localFonts'],
    ['format', 'schemaVersion', 'id', 'name', 'fonts', 'styles'],
  );

  if (input.format !== 'deckup-theme') {
    errors.push({ path: 'format', message: '必须为 "deckup-theme"' });
  }
  if (input.schemaVersion !== 1 && input.schemaVersion !== 2) {
    errors.push({ path: 'schemaVersion', message: '当前只支持版本 1 或 2' });
  }
  if (validString(errors, 'id', input.id) && !UUID.test(input.id)) {
    errors.push({ path: 'id', message: '必须是 UUID 字符串' });
  }
  if (validString(errors, 'name', input.name)) {
    const name = input.name.trim();
    if (name.length < 1 || name.length > 80 || /[\u0000-\u001f\u007f]/.test(input.name)) {
      errors.push({ path: 'name', message: '长度必须为 1–80 个字符且不能包含控制字符' });
    }
  }

  let fonts: Record<string, unknown> = {};
  if (!isRecord(input.fonts)) {
    errors.push({ path: 'fonts', message: '必须是字体角色表' });
  } else {
    fonts = input.fonts;
    for (const [role, family] of Object.entries(fonts)) {
      if (!FONT_ROLE.test(role)) {
        errors.push({ path: `fonts.${role}`, message: '字体角色名格式无效' });
      }
      if (typeof family !== 'string' || !FONT_FAMILIES.has(family)) {
        errors.push({
          path: `fonts.${role}`,
          message: `字体未在内置字体清单中：${String(family)}`,
        });
      }
    }
    for (const role of REQUIRED_FONT_ROLES) {
      if (!(role in fonts)) {
        errors.push({ path: `fonts.${role}`, message: '缺少必需的字体角色' });
      }
    }
  }

  if ('localFonts' in input && input.localFonts !== undefined) {
    if (input.schemaVersion !== 2) {
      errors.push({
        path: 'localFonts',
        message: 'localFonts 只能在 schemaVersion 2 中使用',
      });
    }
    if (!isRecord(input.localFonts)) {
      errors.push({ path: 'localFonts', message: '必须是字体角色到本地字体引用的映射' });
    } else {
      for (const [role, value] of Object.entries(input.localFonts)) {
        if (!(role in fonts)) {
          errors.push({ path: `localFonts.${role}`, message: `字体角色不存在：${role}` });
        }
        if (!isRecord(value)) {
          errors.push({ path: `localFonts.${role}`, message: '必须是本地字体引用对象' });
          continue;
        }
        const source = value.source;
        if (source !== 'system' && source !== 'library') {
          errors.push({
            path: `localFonts.${role}.source`,
            message: '必须是 "system" 或 "library"',
          });
          continue;
        }
        if (source === 'system') {
          exactKeys(
            errors,
            `localFonts.${role}`,
            value,
            ['source', 'family', 'postscriptName', 'style'],
            ['source', 'family'],
          );
          if (
            typeof value.family !== 'string' ||
            !value.family.trim() ||
            /[\\/\u0000-\u001f\u007f]/.test(value.family)
          ) {
            errors.push({
              path: `localFonts.${role}.family`,
              message: '必须是非空字体家族名，且不能包含路径分隔符或控制字符',
            });
          }
          for (const key of ['postscriptName', 'style'] as const) {
            if (
              value[key] !== undefined &&
              (typeof value[key] !== 'string' ||
                !value[key].trim() ||
                /[\\/\u0000-\u001f\u007f]/.test(value[key]))
            ) {
              errors.push({
                path: `localFonts.${role}.${key}`,
                message: '必须是非空字符串，且不能包含路径分隔符或控制字符',
              });
            }
          }
        } else {
          exactKeys(
            errors,
            `localFonts.${role}`,
            value,
            ['source', 'fontId', 'family', 'style'],
            ['source', 'fontId'],
          );
          if (
            typeof value.fontId !== 'string' ||
            !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value.fontId)
          ) {
            errors.push({
              path: `localFonts.${role}.fontId`,
              message: '必须是应用本地字体库标识（不含路径）',
            });
          }
          for (const key of ['family', 'style'] as const) {
            if (
              value[key] !== undefined &&
              (typeof value[key] !== 'string' ||
                !value[key].trim() ||
                /[\\/\u0000-\u001f\u007f]/.test(value[key]))
            ) {
              errors.push({
                path: `localFonts.${role}.${key}`,
                message: '必须是非空字符串，且不能包含路径分隔符或控制字符',
              });
            }
          }
        }
      }
    }
  }

  if (!isRecord(input.styles)) {
    errors.push({ path: 'styles', message: '必须是样式集合' });
  } else {
    const styles = input.styles;
    exactKeys(
      errors,
      'styles',
      styles,
      REQUIRED_STYLE_KEYS,
      REQUIRED_STYLE_KEYS,
    );

    if ('background' in styles) {
      const background = styles.background;
      if (!isRecord(background)) {
        errors.push({ path: 'styles.background', message: '必须是对象' });
      } else {
        exactKeys(errors, 'styles.background', background, ['color'], ['color']);
        if (!isSafeThemeColor(background.color)) {
          errors.push({ path: 'styles.background.color', message: '不是受支持的安全颜色' });
        }
      }
    }

    for (const styleKey of [
      'text',
      'textStrong',
      'textEmphasis',
      'header',
      'quote',
      'quoteAuthor',
      'footer',
      'slideNumber',
    ] as const) {
      if (styleKey in styles) {
        validateTextStyle(errors, `styles.${styleKey}`, styles[styleKey], fonts);
      }
    }
    if ('link' in styles) {
      validateTextStyle(errors, 'styles.link', styles.link, fonts, ['underline'], ['underline']);
    }
    if ('list' in styles) {
      validateTextStyle(
        errors,
        'styles.list',
        styles.list,
        fonts,
        ['bulletCharacter', 'bulletColor', 'bulletIndent', 'orderedBulletIndent'],
        ['bulletCharacter', 'bulletColor', 'bulletIndent', 'orderedBulletIndent'],
      );
    }
    if ('math' in styles) {
      const math = styles.math;
      if (!isRecord(math)) {
        errors.push({ path: 'styles.math', message: '必须是对象' });
      } else {
        exactKeys(
          errors,
          'styles.math',
          math,
          ['color', 'alignment', 'lineHeight', 'textScale'],
          ['color', 'alignment', 'lineHeight', 'textScale'],
        );
        if (!isSafeThemeColor(math.color)) {
          errors.push({ path: 'styles.math.color', message: '不是受支持的安全颜色' });
        }
        if (!ALIGNMENTS.includes(math.alignment as ThemeAlignment)) {
          errors.push({ path: 'styles.math.alignment', message: '必须是 left、center 或 right' });
        }
        if (!clampNumber(math.lineHeight) || math.lineHeight < 0.5 || math.lineHeight > 5) {
          errors.push({ path: 'styles.math.lineHeight', message: '必须是 0.5–5 的数值' });
        }
        if (!clampNumber(math.textScale) || math.textScale < 0.25 || math.textScale > 10) {
          errors.push({ path: 'styles.math.textScale', message: '必须是 0.25–10 的数值' });
        }
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, theme: input as unknown as DeckTheme, errors: [] };
}

function exceedsThemeJsonDepth(
  value: unknown,
  maxDepth = THEME_JSON_MAX_DEPTH,
  depth = 0,
): boolean {
  if (depth > maxDepth) return true;
  if (Array.isArray(value)) {
    return value.some((item) => exceedsThemeJsonDepth(item, maxDepth, depth + 1));
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((item) =>
      exceedsThemeJsonDepth(item, maxDepth, depth + 1),
    );
  }
  return false;
}

export function parseThemeJson(
  source: string,
): { ok: true; theme: DeckTheme } | { ok: false; errors: ThemeValidationError[] } {
  if (new TextEncoder().encode(source).length > THEME_JSON_MAX_BYTES) {
    return {
      ok: false,
      errors: [
        {
          path: '$',
          message: `主题 JSON 超过 ${THEME_JSON_MAX_BYTES / 1024} KiB 上限。`,
        },
      ],
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errors: [{ path: '$', message: `JSON 语法错误：${message}` }],
    };
  }
  try {
    parseYaml(source);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/duplicated mapping key/i.test(message)) {
      return {
        ok: false,
        errors: [{ path: '$', message: `主题 JSON 含重复键：${message.split('\n')[0]}` }],
      };
    }
    // JSON.parse already accepted the syntax; only duplicate keys are fatal
    // here. Other YAML-specific diagnostics do not apply to strict JSON.
  }
  if (exceedsThemeJsonDepth(parsed)) {
    return {
      ok: false,
      errors: [{ path: '$', message: '主题 JSON 的嵌套层级过深。' }],
    };
  }
  return validateThemeObject(parsed);
}

export function describeThemeJsonError(
  source: string,
  error: ThemeValidationError,
): ThemeValidationError {
  // JSON.parse messages contain a position for syntax errors; for semantic errors
  // we can still locate the path as a readable breadcrumb for the editor.
  if (error.path === '$' && /position (\d+)/i.test(error.message)) {
    const position = Number(/position (\d+)/i.exec(error.message)?.[1] ?? 0);
    const before = source.slice(0, position);
    const line = before.split('\n').length;
    const column = position - before.lastIndexOf('\n');
    return {
      path: error.path,
      message: `${error.message}（第 ${line} 行，第 ${column} 列）`,
    };
  }
  return error;
}

export function createThemeCopyName(
  baseName: string,
  existingNames: Iterable<string>,
): string {
  const existing = new Set(Array.from(existingNames, (name) => name.trim().toLowerCase()));
  const base = baseName.trim() || 'Untitled theme';
  let candidate = `${base} copy`;
  let index = 2;
  while (existing.has(candidate.toLowerCase())) {
    candidate = `${base} copy ${index}`;
    index += 1;
  }
  return candidate.slice(0, 80);
}

export function newThemeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Only relevant in a non-crypto test environment; production browsers all
  // provide randomUUID over secure contexts.
  return '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2).padEnd(12, '0').slice(0, 12);
}

export function cloneTheme(theme: DeckTheme): DeckTheme {
  return JSON.parse(JSON.stringify(theme)) as DeckTheme;
}
