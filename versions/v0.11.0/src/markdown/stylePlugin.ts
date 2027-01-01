import type {
  MarkdownIt as MarkdownItType,
  StateBlock,
  StateInline,
} from 'markdown-it';
import { addRenderWarning } from './env';
import type { RenderEnv } from './env';
import {
  blockStyleAttribute,
  hasSupportedLocalStyle,
  inlineStyleAttribute,
  parseLocalStyleTokens,
} from './styleTokens';

interface FenceState {
  char: '`' | '~';
  length: number;
}

function lineContent(state: StateBlock, line: number): string {
  return state.src.slice(
    state.bMarks[line] + state.tShift[line],
    state.eMarks[line],
  );
}

function detectFence(line: string): FenceState | null {
  const match = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match) return null;
  const marker = match[2];
  if (marker[0] === '`' && match[3].includes('`')) return null;
  return { char: marker[0] as '`' | '~', length: marker.length };
}

function isFenceClose(line: string, fence: FenceState): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith(fence.char)) return false;
  let run = 0;
  while (run < trimmed.length && trimmed[run] === fence.char) run += 1;
  return run >= fence.length && trimmed.slice(run).trim() === '';
}

function opensDisplayMath(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('$$')) return false;
  if (trimmed === '$$') return true;
  return !trimmed.slice(2).includes('$$');
}

function findClosingBracket(
  src: string,
  start: number,
  max: number,
): number {
  let depth = 0;
  let index = start + 1;
  while (index < max) {
    const char = src[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '`') {
      let run = 0;
      while (src[index + run] === '`') run += 1;
      let cursor = index + run;
      while (cursor < max) {
        if (src[cursor] === '`') {
          let closeRun = 0;
          while (src[cursor + closeRun] === '`') closeRun += 1;
          if (closeRun === run) {
            cursor += closeRun;
            break;
          }
          cursor += closeRun;
          continue;
        }
        cursor += 1;
      }
      index = cursor;
      continue;
    }
    if (char === '[') depth += 1;
    else if (char === ']') {
      if (depth === 0) return index;
      depth -= 1;
    }
    index += 1;
  }
  return -1;
}

function findClosingBrace(src: string, openBrace: number, max: number): number {
  let depth = 1;
  let quote: '"' | "'" | null = null;
  let index = openBrace + 1;
  while (index < max) {
    const char = src[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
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
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
    index += 1;
  }
  return -1;
}

function envFromState(state: StateBlock | StateInline): RenderEnv | undefined {
  return state.env as RenderEnv | undefined;
}

function addWarningsFromStyle(
  env: RenderEnv | undefined,
  warnings: string[],
  line?: number,
): void {
  for (const message of warnings) {
    addRenderWarning(env, 'STYLE_TOKEN', message, line);
  }
}

function styleContainerRule(
  state: StateBlock,
  startLine: number,
  endLine: number,
  silent: boolean,
): boolean {
  if (state.parentType !== 'root') return false;
  if (state.tShift[startLine] !== 0) return false;

  const line = lineContent(state, startLine);
  if (!line.startsWith(':::') || line[3] === ':') return false;
  const afterMarker = line.slice(3);
  const env = envFromState(state);
  const params = afterMarker.trim();
  if (!params) {
    if (!silent) {
      addRenderWarning(
        env,
        'STYLE_CONTAINER_ORPHAN_CLOSE',
        '发现没有对应开行的样式容器关闭行 :::。',
        startLine + 1,
      );
    }
    return false;
  }

  if (!/^\s/.test(afterMarker)) {
    if (!silent) {
      addRenderWarning(
        env,
        'STYLE_CONTAINER_INVALID_OPEN',
        '样式容器开行必须在 ::: 后以空白连接样式 token。',
        startLine + 1,
      );
    }
    return false;
  }

  const parsed = parseLocalStyleTokens(params, {
    allowCenter: true,
    resolveFontStack: env?.resolveFontStack,
  });
  if (parsed.validTokens === 0 || !hasSupportedLocalStyle(parsed.style)) {
    if (!silent) {
      addWarningsFromStyle(env, parsed.warnings, startLine + 1);
      if (parsed.warnings.length === 0) {
        addRenderWarning(
          env,
          'STYLE_CONTAINER_INVALID_OPEN',
          '样式容器开行没有可应用的样式 token。',
          startLine + 1,
        );
      }
    }
    return false;
  }

  let closingLine = -1;
  let fence: FenceState | null = null;
  let mathOpen = false;
  for (let lineIndex = startLine + 1; lineIndex < endLine; lineIndex += 1) {
    const current = lineContent(state, lineIndex);
    const indent = state.sCount[lineIndex] - state.blkIndent;
    if (fence) {
      if (isFenceClose(current, fence)) fence = null;
      continue;
    }
    if (mathOpen) {
      if (current.includes('$$')) mathOpen = false;
      continue;
    }
    if (indent >= 4) continue;
    const opening = detectFence(current);
    if (opening) {
      fence = opening;
      continue;
    }
    if (opensDisplayMath(current)) {
      mathOpen = true;
      continue;
    }
    if (current.trim() === ':::') {
      closingLine = lineIndex;
      break;
    }
  }

  if (closingLine === -1) {
    if (!silent) {
      addWarningsFromStyle(env, parsed.warnings, startLine + 1);
      addRenderWarning(
        env,
        'STYLE_CONTAINER_UNCLOSED',
        '样式容器没有关闭的 :::；未应用样式，内容按普通 Markdown 渲染。',
        startLine + 1,
      );
    }
    return false;
  }

  if (silent) return true;

  addWarningsFromStyle(env, parsed.warnings, startLine + 1);

  const oldParentType = state.parentType;
  const oldLineMax = state.lineMax;
  state.parentType = 'container';
  state.lineMax = closingLine;

  const openToken = state.push('ds_style_open', 'div', 1);
  openToken.block = true;
  openToken.map = [startLine, closingLine];
  openToken.info = params;
  openToken.meta = { center: parsed.style.center === true };
  openToken.attrSet(
    'class',
    parsed.style.center ? 'ds-style-block ds-style-center' : 'ds-style-block',
  );
  const styleAttribute = blockStyleAttribute(parsed.style);
  if (styleAttribute) openToken.attrSet('style', styleAttribute);

  state.md.block.tokenize(state, startLine + 1, closingLine);

  const closeToken = state.push('ds_style_close', 'div', -1);
  closeToken.block = true;
  closeToken.map = [startLine, closingLine];

  state.parentType = oldParentType;
  state.lineMax = oldLineMax;
  state.line = closingLine + 1;
  return true;
}

function styleInlineRule(
  state: StateInline,
  silent: boolean,
): boolean {
  if (state.src[state.pos] !== '[') return false;
  const closingBracket = findClosingBracket(state.src, state.pos, state.posMax);
  if (closingBracket === -1) return false;
  if (closingBracket === state.pos + 1) return false;
  if (state.src[closingBracket + 1] !== '{') return false;
  const openBrace = closingBracket + 1;
  const closingBrace = findClosingBrace(state.src, openBrace, state.posMax);
  const env = envFromState(state);

  if (closingBrace === -1) {
    if (!silent) {
      addRenderWarning(
        env,
        'STYLE_FRAGMENT_UNCLOSED',
        '行内样式片段的 { 没有闭合；按普通文本保留。',
      );
    }
    return false;
  }

  const fullEnd = closingBrace + 1;
  if (state.src.slice(state.pos, fullEnd).includes('\n')) {
    if (!silent) {
      addRenderWarning(
        env,
        'STYLE_FRAGMENT_MULTILINE',
        '行内样式片段不能跨行；按普通文本保留。',
      );
    }
    return false;
  }

  const styleSource = state.src.slice(openBrace + 1, closingBrace);
  const parsed = parseLocalStyleTokens(styleSource, {
    allowCenter: false,
    resolveFontStack: env?.resolveFontStack,
  });
  if (parsed.validTokens === 0 || !hasSupportedLocalStyle(parsed.style)) {
    if (!silent) addWarningsFromStyle(env, parsed.warnings);
    return false;
  }
  if (parsed.warnings.length > 0 && !silent) {
    addWarningsFromStyle(env, parsed.warnings);
  }
  if (silent) return true;

  const style = inlineStyleAttribute(parsed.style);
  const openToken = state.push('ds_style_inline_open', 'span', 1);
  if (style) openToken.attrSet('style', style);
  openToken.meta = { style: parsed.style };

  const oldPos = state.pos;
  const oldPosMax = state.posMax;
  state.pos = oldPos + 1;
  state.posMax = closingBracket;
  state.md.inline.tokenize(state);
  state.pos = oldPos;
  state.posMax = oldPosMax;

  state.push('ds_style_inline_close', 'span', -1);
  state.pos = fullEnd;
  return true;
}

export function styleContainers(md: MarkdownItType): void {
  md.block.ruler.before('fence', 'ds_style_container', styleContainerRule, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
  md.inline.ruler.after('backticks', 'ds_style_inline', styleInlineRule);
}
