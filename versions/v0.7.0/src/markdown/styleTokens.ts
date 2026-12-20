import { FONT_MANIFEST, FONT_FAMILIES, isSafeThemeColor } from '../themes/schema';

export interface LocalTextStyle {
  center?: boolean;
  font?: string;
  /** Pre-resolved CSS stack for a font registry entry (P1 local/imported). */
  fontStack?: string;
  /** The font key was recognized but unavailable; render with theme fallback. */
  fontFallbackOnly?: boolean;
  color?: string;
  size?: number;
  weight?: number;
}

export interface LocalStyleParseResult {
  style: LocalTextStyle;
  warnings: string[];
  validTokens: number;
}

interface RawToken {
  raw: string;
  key?: string;
  value?: string;
  error?: string;
}

const TEXT_VARIABLE_SUFFIXES = [
  'text',
  'text-strong',
  'text-emphasis',
  'header',
  'quote',
  'quote-author',
  'link',
  'list',
] as const;

function genericFamilyFor(family: string): string {
  return FONT_MANIFEST.find((item) => item.family === family)?.generic ?? 'sans-serif';
}

export function fontFamilyStack(family: string): string {
  const escaped = family.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
  return `"${escaped}", ${genericFamilyFor(family)}`;
}

function parseQuotedValue(
  input: string,
  start: number,
): { value: string; end: number; errors: string[] } {
  const errors: string[] = [];
  let index = start + 1;
  let value = '';
  while (index < input.length) {
    const char = input[index];
    if (char === '"') {
      return { value, end: index + 1, errors };
    }
    if (char === '\\') {
      const next = input[index + 1];
      if (next === undefined) {
        errors.push('引号内的转义符不完整');
        return { value, end: input.length, errors };
      }
      if (next === '"') value += '"';
      else if (next === '\\') value += '\\';
      else if (next === 'n') value += '\n';
      else if (next === 't') value += '\t';
      else {
        errors.push(`不支持的引号内转义：\\${next}`);
        value += next;
      }
      index += 2;
      continue;
    }
    value += char;
    index += 1;
  }
  errors.push('引号未闭合');
  return { value, end: input.length, errors };
}

function tokenizeStyleArgs(input: string): RawToken[] {
  const tokens: RawToken[] = [];
  let index = 0;

  while (index < input.length) {
    while (index < input.length && /\s/.test(input[index])) index += 1;
    if (index >= input.length) break;
    const start = index;
    let key: string | undefined;
    let value: string | undefined;
    let error: string | undefined;

    const equalIndex = input.indexOf('=', index);
    const spaceIndex = (() => {
      for (let cursor = index; cursor < input.length; cursor += 1) {
        if (/\s/.test(input[cursor])) return cursor;
      }
      return input.length;
    })();

    if (equalIndex === -1 || equalIndex > spaceIndex) {
      // Bare token such as "center".
      while (index < input.length && !/\s/.test(input[index])) index += 1;
      tokens.push({ raw: input.slice(start, index) });
      continue;
    }

    key = input.slice(start, equalIndex).trim();
    index = equalIndex + 1;

    if (index >= input.length) {
      error = `样式 ${key} 缺少值`;
      tokens.push({ raw: input.slice(start, index), key, error });
      continue;
    }

    if (input[index] === '"') {
      const quoted = parseQuotedValue(input, index);
      value = quoted.value;
      if (quoted.errors.length > 0) error = quoted.errors[0];
      index = quoted.end;
      if (index < input.length && !/\s/.test(input[index])) {
        error = error ?? '带引号的样式值后必须紧跟空白';
        while (index < input.length && !/\s/.test(input[index])) index += 1;
      }
    } else if (input[index] === "'") {
      error = '样式值必须使用双引号';
      let quoteStart = index;
      index += 1;
      while (index < input.length && input[index] !== "'") index += 1;
      index += 1;
      value = input.slice(quoteStart + 1, Math.max(quoteStart + 1, index - 1));
    } else {
      const valueStart = index;
      while (index < input.length && !/\s/.test(input[index])) index += 1;
      value = input.slice(valueStart, index);
      if (value.includes('"') || value.includes("'")) {
        error = '不带引号的样式值不能包含引号';
      }
      if (!value) error = `样式 ${key} 缺少值`;
    }

    tokens.push({
      raw: input.slice(start, index),
      key,
      value,
      error,
    });
  }

  return tokens;
}

export function parseLocalStyleTokens(
  input: string,
  options: {
    allowCenter: boolean;
    resolveFontStack?: (family: string) => string | undefined;
  },
): LocalStyleParseResult {
  const style: LocalTextStyle = {};
  const warnings: string[] = [];
  let validTokens = 0;
  const tokens = tokenizeStyleArgs(input);

  for (const token of tokens) {
    if (token.error) {
      warnings.push(token.error);
    }
    if (token.key === undefined) {
      if (token.raw === 'center') {
        if (options.allowCenter) {
          style.center = true;
          validTokens += 1;
        } else {
          warnings.push('center 只可用于块级样式容器');
        }
      } else {
        warnings.push(`未知样式 token：${token.raw}`);
      }
      continue;
    }

    if (token.error) continue;

    const key = token.key;
    const value = token.value ?? '';

    switch (key) {
      case 'center':
        warnings.push('center 不接受值，且只可用于块级样式容器');
        break;
      case 'font':
        if (!value) {
          warnings.push('font 不能为空');
        } else {
          const resolvedStack = FONT_FAMILIES.has(value)
            ? fontFamilyStack(value)
            : options.resolveFontStack?.(value);
          if (!resolvedStack) {
            warnings.push(`字体不可用：${value}（已忽略并回退到主题正文）`);
            // The font key itself is valid Decklide local-style syntax. Consume
            // the fragment so the readable content remains and inherits the
            // theme font, rather than exposing raw style syntax in the slide.
            style.fontFallbackOnly = true;
            validTokens += 1;
          } else {
            style.font = value;
            style.fontStack = resolvedStack;
            validTokens += 1;
          }
        }
        break;
      case 'color':
        if (!value || !isSafeThemeColor(value)) {
          warnings.push(`color 不是受支持的安全颜色：${value || '(空)'}`);
        } else {
          style.color = value.trim();
          validTokens += 1;
        }
        break;
      case 'size': {
        const number = Number(value);
        if (!Number.isFinite(number) || number < 0.5 || number > 2.5) {
          warnings.push(`size 必须是 0.5–2.5 的数值：${value || '(空)'}`);
        } else {
          style.size = number;
          validTokens += 1;
        }
        break;
      }
      case 'weight': {
        if (value === 'normal') {
          style.weight = 400;
          validTokens += 1;
        } else if (value === 'bold') {
          style.weight = 700;
          validTokens += 1;
        } else {
          const number = Number(value);
          if (!Number.isInteger(number) || number < 100 || number > 900) {
            warnings.push(`weight 必须是 100–900 的整数或 normal/bold：${value || '(空)'}`);
          } else {
            style.weight = number;
            validTokens += 1;
          }
        }
        break;
      }
      default:
        warnings.push(`未知样式键：${key}`);
    }
  }

  return { style, warnings, validTokens };
}

const VARIABLE_NAMES = TEXT_VARIABLE_SUFFIXES.map((suffix) => `--ds-${suffix}`);

export function inlineStyleAttribute(style: LocalTextStyle): string {
  // Inline fragments also set the same CSS variables so nested inline markup
  // (strong/em/code in emphasis) inherits the requested family and colour.
  return blockStyleAttribute(style);
}

export function blockStyleAttribute(style: LocalTextStyle): string {
  const declarations: string[] = [];
  if (style.font) {
    const stack = style.fontStack ?? fontFamilyStack(style.font);
    declarations.push(`font-family: ${stack}`);
    declarations.push(`--ds-math-font: ${stack}`);
    for (const name of VARIABLE_NAMES) declarations.push(`${name}-font: ${stack}`);
  }
  if (style.color) {
    declarations.push(`color: ${style.color}`);
    declarations.push(`--ds-math-color: ${style.color}`);
    for (const name of VARIABLE_NAMES) declarations.push(`${name}-color: ${style.color}`);
  }
  if (style.size !== undefined) declarations.push(`font-size: ${style.size}em`);
  if (style.weight !== undefined) {
    declarations.push(`font-weight: ${style.weight}`);
    for (const name of VARIABLE_NAMES) declarations.push(`${name}-weight: ${style.weight}`);
  }
  if (style.center) {
    declarations.push('text-align: center');
    declarations.push('--ds-math-align: center');
    for (const name of VARIABLE_NAMES) declarations.push(`${name}-align: center`);
  }
  return declarations.join('; ');
}

export function hasSupportedLocalStyle(style: LocalTextStyle): boolean {
  return (
    style.center === true ||
    style.font !== undefined ||
    style.fontFallbackOnly === true ||
    style.color !== undefined ||
    style.size !== undefined ||
    style.weight !== undefined
  );
}
