import type {
  MarkdownIt as MarkdownItType,
  StateBlock,
  StateInline,
} from 'markdown-it';
import { renderTokenAttributes } from './attrs';

function isEscaped(src: string, pos: number): boolean {
  let backslashes = 0;
  for (let index = pos - 1; index >= 0 && src[index] === '\\'; index -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function findUnescapedDoubleDollar(
  src: string,
  start: number,
  max: number,
): number {
  let index = src.indexOf('$$', start);
  while (index !== -1 && index < max) {
    if (!isEscaped(src, index)) return index;
    index = src.indexOf('$$', index + 2);
  }
  return -1;
}

function mathInlineRule(state: StateInline, silent: boolean): boolean {
  if (state.src[state.pos] !== '$') return false;

  const start = state.pos;
  const max = state.posMax;
  const isDouble = state.src[start + 1] === '$';
  const markerLength = isDouble ? 2 : 1;
  const contentStart = start + markerLength;

  if (contentStart >= max) return false;

  if (!isDouble) {
    const first = state.src[contentStart];
    if (!first || /\s/.test(first)) return false;
  }

  let closing = -1;
  if (isDouble) {
    closing = findUnescapedDoubleDollar(state.src, contentStart, max);
    if (closing === -1) return false;
  } else {
    for (let index = contentStart; index < max; index += 1) {
      if (state.src[index] !== '$') continue;
      if (isEscaped(state.src, index)) continue;
      const previous = state.src[index - 1];
      const next = state.src[index + 1];
      if (index === contentStart) continue;
      if (/\s/.test(previous ?? '')) continue;
      if (next !== undefined && /\d/.test(next)) continue;
      closing = index;
      break;
    }
    if (closing === -1) return false;
  }

  const content = state.src.slice(contentStart, closing);
  if (!content.trim()) return false;
  if (content.includes('\n\n')) return false;

  if (silent) return true;

  const token = state.push('ds_math_inline', 'span', 0);
  token.content = content;
  token.markup = isDouble ? '$$' : '$';
  token.meta = { display: false, fallbackDouble: isDouble };
  state.pos = closing + markerLength;
  return true;
}

function lineSlice(state: StateBlock, line: number): string {
  return state.src.slice(
    state.bMarks[line] + state.tShift[line],
    state.eMarks[line],
  );
}

function mathBlockRule(
  state: StateBlock,
  startLine: number,
  endLine: number,
  silent: boolean,
): boolean {
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  const firstLine = lineSlice(state, startLine);
  if (!firstLine.trimStart().startsWith('$$')) return false;

  // Only top-level or container block positions are eligible. Indented content
  // is handled by the normal code-block rules.
  const indent = firstLine.length - firstLine.trimStart().length;
  if (indent >= 4) return false;

  const openIndex = firstLine.indexOf('$$');
  if (openIndex === -1) return false;
  let contentParts: string[] = [];
  let closingLine = -1;

  const sameLineClose = findUnescapedDoubleDollar(
    firstLine,
    openIndex + 2,
    firstLine.length,
  );

  if (sameLineClose !== -1) {
    const tail = firstLine.slice(sameLineClose + 2);
    if (tail.trim() !== '') return false;
    contentParts = [firstLine.slice(openIndex + 2, sameLineClose)];
    closingLine = startLine;
  } else {
    const firstContent = firstLine.slice(openIndex + 2);
    if (firstContent.trim()) contentParts.push(firstContent);
    let found = false;
    for (let line = startLine + 1; line < endLine; line += 1) {
      const current = lineSlice(state, line);
      if (current.trim() === '') return false; // math block cannot contain blank lines
      const closeIndex = findUnescapedDoubleDollar(current, 0, current.length);
      if (closeIndex === -1) {
        contentParts.push(current);
        continue;
      }
      const tail = current.slice(closeIndex + 2);
      if (tail.trim() !== '') return false;
      const before = current.slice(0, closeIndex);
      if (before) contentParts.push(before);
      closingLine = line;
      found = true;
      break;
    }
    if (!found) return false;
  }

  // A block-level math region must be a minimal block: nothing else may follow
  // in the same paragraph. Requiring a blank line (or end of block) is the
  // conservative interpretation used by the current implementation.
  if (closingLine + 1 < endLine) {
    const nextLine = lineSlice(state, closingLine + 1);
    if (nextLine.trim() !== '') return false;
  }

  const content = contentParts.join('\n').trim();
  if (!content) return false;

  if (silent) return true;

  const token = state.push('ds_math_block', 'div', 0);
  token.block = true;
  token.content = content;
  token.markup = '$$';
  token.map = [startLine, closingLine + 1];
  state.line = closingLine + 1;
  return true;
}

export function mathPlugin(md: MarkdownItType): void {
  md.block.ruler.before('paragraph', 'ds_math_block', mathBlockRule);
  md.inline.ruler.after('backticks', 'ds_math_inline', mathInlineRule);

  md.renderer.rules.ds_math_inline = (tokens, index) => {
    const token = tokens[index];
    return `<span class="ds-math-inline" data-ds-math="inline">\\(${md.utils.escapeHtml(token.content)}\\)</span>`;
  };
  md.renderer.rules.ds_math_block = (tokens, index) => {
    const token = tokens[index];
    const attrs = renderTokenAttributes(token, md.utils.escapeHtml, {
      class: 'ds-math-block',
      'data-ds-math': 'block',
    });
    return `<div${attrs}>\\[${md.utils.escapeHtml(token.content)}\\]</div>`;
  };
}
