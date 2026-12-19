import type { MarkdownIt as MarkdownItType } from 'markdown-it';
import { isSafeThemeColor } from '../themes/schema';
import { addRenderWarning } from './env';
import type { RenderEnv } from './env';

const ALLOWED_TAGS = new Set(['br', 'sup', 'sub', 'a', 'span']);
const ANCHOR_NAME = /^[A-Za-z][A-Za-z0-9_.:-]*$/;
const SAFE_LENGTH = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%)?$/;
const SAFE_LINE_HEIGHT = /^(?:normal|(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|%)?)$/;
const SAFE_TEXT_TRANSFORM = new Set([
  'none',
  'capitalize',
  'uppercase',
  'lowercase',
]);

interface ParsedAttribute {
  name: string;
  value: string | null;
}

interface TagToken {
  kind: 'tag';
  raw: string;
  name: string;
  closing: boolean;
  selfClosing: boolean;
  invalid: boolean;
  attrs: ParsedAttribute[];
}

interface TextToken {
  kind: 'text' | 'comment';
  raw: string;
}

type HtmlToken = TagToken | TextToken;

function isLetter(char: string | undefined): boolean {
  return Boolean(char && /[A-Za-z]/.test(char));
}

function readTagEnd(input: string, start: number): number {
  let index = start;
  let quote: '"' | "'" | null = null;
  while (index < input.length) {
    const char = input[index];
    if (quote) {
      if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      index += 1;
      continue;
    }
    if (char === '>') return index;
    index += 1;
  }
  return -1;
}

function parseAttributes(raw: string): ParsedAttribute[] {
  const attrs: ParsedAttribute[] = [];
  let index = 0;
  while (index < raw.length) {
    while (index < raw.length && /\s/.test(raw[index])) index += 1;
    while (index < raw.length && raw[index] === '/') index += 1;
    if (index >= raw.length) break;
    const nameStart = index;
    while (
      index < raw.length &&
      !/\s|=/.test(raw[index]) &&
      raw[index] !== '/' &&
      raw[index] !== '>'
    ) {
      index += 1;
    }
    if (index === nameStart) {
      index += 1;
      continue;
    }
    const name = raw.slice(nameStart, index);
    while (index < raw.length && /\s/.test(raw[index])) index += 1;
    let value: string | null = null;
    if (raw[index] === '=') {
      index += 1;
      while (index < raw.length && /\s/.test(raw[index])) index += 1;
      const quote = raw[index];
      if (quote === '"' || quote === "'") {
        index += 1;
        const valueStart = index;
        while (index < raw.length && raw[index] !== quote) index += 1;
        value = raw.slice(valueStart, index);
        if (raw[index] === quote) index += 1;
      } else {
        const valueStart = index;
        while (index < raw.length && !/\s/.test(raw[index])) index += 1;
        value = raw.slice(valueStart, index);
      }
    }
    attrs.push({ name, value });
  }
  return attrs;
}

function tokenizeHtml(input: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let index = 0;
  let textStart = 0;

  const flushText = (end: number): void => {
    if (end > textStart) {
      tokens.push({ kind: 'text', raw: input.slice(textStart, end) });
    }
  };

  while (index < input.length) {
    if (input.startsWith('<!--', index)) {
      flushText(index);
      const end = input.indexOf('-->', index + 4);
      const commentEnd = end === -1 ? input.length : end + 3;
      tokens.push({ kind: 'comment', raw: input.slice(index, commentEnd) });
      index = commentEnd;
      textStart = index;
      continue;
    }

    if (input[index] === '<') {
      const next = input[index + 1];
      const isClosing = next === '/';
      const nameStart = isClosing ? index + 2 : index + 1;
      if (isLetter(input[nameStart])) {
        const end = readTagEnd(input, index);
        if (end !== -1) {
          flushText(index);
          const raw = input.slice(index, end + 1);
          let cursor = nameStart;
          while (cursor < end && /[A-Za-z0-9:_-]/.test(input[cursor])) cursor += 1;
          const name = input.slice(nameStart, cursor).toLowerCase();
          let attrRaw = input.slice(cursor, end);
          const selfClosing = /\/\s*$/.test(attrRaw);
          if (selfClosing) attrRaw = attrRaw.replace(/\/\s*$/, '');
          const attrs = parseAttributes(attrRaw);
          tokens.push({
            kind: 'tag',
            raw,
            name,
            closing: isClosing,
            selfClosing,
            invalid: false,
            attrs,
          });
          index = end + 1;
          textStart = index;
          continue;
        }
      }
    }

    index += 1;
  }

  flushText(input.length);
  return tokens;
}

function normalizeStyleDeclaration(
  property: string,
  value: string,
): { safe: boolean; text?: string } {
  const propertyName = property.trim().toLowerCase();
  const normalizedValue = value.trim();
  if (!propertyName || !normalizedValue) return { safe: false };
  if (normalizedValue.includes('!')) return { safe: false };

  switch (propertyName) {
    case 'color':
      if (!isSafeThemeColor(normalizedValue)) return { safe: false };
      return { safe: true, text: `${propertyName}: ${normalizedValue}` };
    case 'line-height':
      if (!SAFE_LINE_HEIGHT.test(normalizedValue)) return { safe: false };
      return { safe: true, text: `${propertyName}: ${normalizedValue}` };
    case 'letter-spacing':
    case 'kern':
      if (!SAFE_LENGTH.test(normalizedValue)) return { safe: false };
      return { safe: true, text: `${propertyName}: ${normalizedValue}` };
    case 'text-transform':
      if (!SAFE_TEXT_TRANSFORM.has(normalizedValue.toLowerCase())) {
        return { safe: false };
      }
      return {
        safe: true,
        text: `${propertyName}: ${normalizedValue.toLowerCase()}`,
      };
    default:
      return { safe: false };
  }
}

function sanitizeStyleValue(value: string): {
  style: string;
  dropped: string[];
} {
  const declarations = value.split(';');
  const safe: string[] = [];
  const dropped: string[] = [];
  for (const declaration of declarations) {
    const trimmed = declaration.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(':');
    if (colon === -1) {
      dropped.push(trimmed);
      continue;
    }
    const result = normalizeStyleDeclaration(
      trimmed.slice(0, colon),
      trimmed.slice(colon + 1),
    );
    if (result.safe && result.text) safe.push(result.text);
    else dropped.push(trimmed);
  }
  return { style: safe.join('; '), dropped };
}

function warning(
  env: RenderEnv | undefined,
  code: string,
  message: string,
  line?: number,
): void {
  addRenderWarning(env, code, message, line);
}

function openAllowedTag(
  env: RenderEnv | undefined,
  name: string,
): void {
  env?.htmlTagStack?.push(name);
}

function closeAllowedTag(
  tag: string,
  env: RenderEnv | undefined,
  line?: number,
): string {
  const stack = env?.htmlTagStack;
  if (!stack || stack[stack.length - 1] !== tag) {
    warning(
      env,
      'HTML_TAG_UNBALANCED',
      `原始 HTML 结束标签 </${tag}> 没有匹配的白名单开标签，已按文本显示。`,
      line,
    );
    return '';
  }
  stack.pop();
  return `</${tag}>`;
}

function renderAllowedTag(
  token: TagToken,
  env: RenderEnv | undefined,
  line?: number,
): string {
  if (!ALLOWED_TAGS.has(token.name)) {
    warning(
      env,
      'HTML_TAG_BLOCKED',
      `原始 HTML 标签 <${token.name}> 不在安全白名单中，已按文本显示。`,
      line,
    );
    return '';
  }

  if (token.name === 'br') {
    if (token.closing) {
      warning(env, 'HTML_TAG_BLOCKED', '原始 HTML 标签 </br> 无效，已按文本显示。', line);
      return '';
    }
    if (token.attrs.length > 0) {
      warning(env, 'HTML_ATTRIBUTE_BLOCKED', '原始 HTML <br> 的属性已移除。', line);
    }
    return '<br>';
  }

  if (token.name === 'sup' || token.name === 'sub') {
    if (token.attrs.length > 0) {
      warning(
        env,
        'HTML_ATTRIBUTE_BLOCKED',
        `原始 HTML <${token.name}> 的属性已移除。`,
        line,
      );
    }
    if (token.selfClosing) {
      warning(
        env,
        'HTML_TAG_BLOCKED',
        `原始 HTML <${token.name}/> 不能自闭合，已按文本显示。`,
        line,
      );
      return '';
    }
    if (token.closing) return closeAllowedTag(token.name, env, line);
    openAllowedTag(env, token.name);
    return `<${token.name}>`;
  }

  if (token.name === 'a') {
    if (token.closing) {
      if (token.attrs.length > 0 || token.selfClosing) {
        warning(env, 'HTML_ATTRIBUTE_BLOCKED', '原始 HTML </a> 的属性已移除。', line);
      }
      return closeAllowedTag('a', env, line);
    }
    const nameAttr = [...token.attrs]
      .reverse()
      .find((attr) => attr.name.toLowerCase() === 'name');
    const dropped = token.attrs.filter((attr) => attr.name.toLowerCase() !== 'name');
    if (dropped.length > 0) {
      warning(
        env,
        'HTML_ATTRIBUTE_BLOCKED',
        `原始 HTML <a> 的非 name 属性已移除：${dropped.map((attr) => attr.name).join(', ')}`,
        line,
      );
    }
    if (!nameAttr || nameAttr.value === null || !ANCHOR_NAME.test(nameAttr.value)) {
      warning(
        env,
        'HTML_ANCHOR_INVALID',
        '原始 HTML 锚点缺少合法 name（格式须为 [A-Za-z][A-Za-z0-9_.:-]*），已忽略该标签。',
        line,
      );
      return '';
    }
    const name = nameAttr.value;
    if (token.selfClosing) {
      return `<a name="${name}" data-ds-anchor="${name}"></a>`;
    }
    openAllowedTag(env, 'a');
    return `<a name="${name}" data-ds-anchor="${name}">`;
  }

  // span: only the restricted Deckset CSS property set may survive.
  if (token.selfClosing) {
    warning(
      env,
      'HTML_TAG_BLOCKED',
      '原始 HTML <span/> 不能自闭合，已按文本显示。',
      line,
    );
    return '';
  }
  if (token.closing) {
    if (token.attrs.length > 0) {
      warning(env, 'HTML_ATTRIBUTE_BLOCKED', '原始 HTML </span> 的属性已移除。', line);
    }
    return closeAllowedTag('span', env, line);
  }
  const dropped = token.attrs.filter((attr) => attr.name.toLowerCase() !== 'style');
  if (dropped.length > 0) {
    warning(
      env,
      'HTML_ATTRIBUTE_BLOCKED',
      `原始 HTML <span> 的非 style 属性已移除：${dropped.map((attr) => attr.name).join(', ')}`,
      line,
    );
  }
  const styleAttr = [...token.attrs]
    .reverse()
    .find((attr) => attr.name.toLowerCase() === 'style');
  const style = styleAttr?.value ? sanitizeStyleValue(styleAttr.value) : null;
  if (style && style.dropped.length > 0) {
    warning(
      env,
      'HTML_STYLE_BLOCKED',
      `原始 HTML <span style> 的不安全或未允许声明已移除：${style.dropped.join('; ')}`,
      line,
    );
  }
  if (!style || !style.style) {
    warning(
      env,
      'HTML_STYLE_BLOCKED',
      '原始 HTML <span> 缺少安全 style；已按文本显示。',
      line,
    );
    return '';
  }
  openAllowedTag(env, 'span');
  return `<span style="${style.style}">`;
}

/**
 * True when a raw HTML fragment would render only empty named anchors (plus
 * comments/whitespace). Anchor definitions are metadata, so they must not
 * become build units or visible content in their own right.
 */
export function rawHtmlIsAnchorOnly(fragment: string): boolean {
  let depth = 0;
  let sawAnchor = false;
  for (const token of tokenizeHtml(fragment)) {
    if (token.kind !== 'tag') {
      if (token.kind === 'text' && token.raw.trim() !== '') return false;
      continue;
    }
    if (token.name !== 'a') return false;
    if (token.closing) {
      if (depth <= 0) return false;
      depth -= 1;
      sawAnchor = true;
      continue;
    }
    const nameAttr = [...token.attrs]
      .reverse()
      .find((attr) => attr.name.toLowerCase() === 'name');
    if (!nameAttr?.value || !ANCHOR_NAME.test(nameAttr.value)) return false;
    sawAnchor = true;
    if (!token.selfClosing) depth += 1;
  }
  return sawAnchor && depth === 0;
}

/**
 * Return anchor names that the whitelist would actually render. This is used
 * for document-wide anchor indexing; invalid names/attributes are ignored.
 */
export function collectRawHtmlAnchorNames(fragment: string): string[] {
  const names: string[] = [];
  for (const token of tokenizeHtml(fragment)) {
    if (token.kind !== 'tag' || token.name !== 'a' || token.closing) continue;
    const nameAttr = [...token.attrs]
      .reverse()
      .find((attr) => attr.name.toLowerCase() === 'name');
    if (nameAttr?.value && ANCHOR_NAME.test(nameAttr.value)) {
      names.push(nameAttr.value);
    }
  }
  return names;
}

function escapeText(md: MarkdownItType, value: string): string {
  return md.utils.escapeHtml(value);
}

export function sanitizeRawHtmlFragment(
  md: MarkdownItType,
  fragment: string,
  env: RenderEnv | undefined,
  line?: number,
): string {
  const tokens = tokenizeHtml(fragment);
  let output = '';
  for (const token of tokens) {
    if (token.kind !== 'tag') {
      if (token.kind === 'comment') {
        warning(env, 'HTML_COMMENT_REMOVED', '原始 HTML 注释已移除。', line);
      } else {
        output += escapeText(md, token.raw);
      }
      continue;
    }
    const rendered = renderAllowedTag(token, env, line);
    output += rendered || escapeText(md, token.raw);
  }
  return output;
}

export function rawHtmlPlugin(md: MarkdownItType): void {
  const renderBlock = (
    tokens: { content: string; map?: [number, number] | null }[],
    index: number,
    env: RenderEnv | undefined,
  ): string => {
    const token = tokens[index];
    const line = token.map ? token.map[0] + 1 : undefined;
    return sanitizeRawHtmlFragment(md, token.content, env, line);
  };

  md.renderer.rules.html_block = (tokens, index, _options, env) =>
    renderBlock(tokens, index, env as RenderEnv | undefined);
  md.renderer.rules.html_inline = (tokens, index, _options, env) =>
    renderBlock(tokens, index, env as RenderEnv | undefined);
}
