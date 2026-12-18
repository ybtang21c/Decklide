import type { MarkdownIt as MarkdownItType, StateCore, Token } from 'markdown-it';
import { parseLayoutMarkerLine } from '../deck/layoutMarkers';
import type { LayoutMarker } from '../deck/layoutMarkers';

function blockLine(state: { src: string; bMarks: number[]; tShift: number[]; eMarks: number[] }, line: number): string {
  return state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]).trim();
}

function makeToken(
  state: StateCore,
  type: string,
  tag: string,
  nesting: 1 | -1,
  meta?: Record<string, unknown>,
): Token {
  const token = new state.Token(type, tag, nesting);
  token.block = true;
  token.level = 0;
  if (meta) token.meta = meta;
  return token;
}

/**
 * Recognizes parser-generated layout marker lines and builds column wrappers
 * around the top-level blocks that follow each `[.column]` command. Markers
 * nested in another block are dropped rather than rendered as visible text.
 */
export function columnsPlugin(md: MarkdownItType): void {
  md.block.ruler.before(
    'paragraph',
    'ds_layout_marker',
    (state, startLine, _endLine, silent) => {
      const line = blockLine(state, startLine);
      const marker = parseLayoutMarkerLine(line);
      if (!marker) return false;
      if (silent) return true;
      const token = state.push('ds_layout_marker', '', 0);
      token.block = true;
      token.level = state.level;
      token.map = [startLine, startLine + 1];
      token.meta = marker;
      state.line = startLine + 1;
      return true;
    },
    { alt: ['paragraph', 'reference', 'blockquote', 'list'] },
  );

  md.core.ruler.push('ds_columns', (state) => {
    const sourceTokens = state.tokens;
    const output: Token[] = [];
    let groupOpen = false;
    let columnOpen = false;
    const closeColumn = (): void => {
      if (!columnOpen) return;
      output.push(makeToken(state, 'ds_column_close', 'div', -1));
      columnOpen = false;
    };
    const closeGroup = (): void => {
      closeColumn();
      if (!groupOpen) return;
      output.push(makeToken(state, 'ds_columns_close', 'div', -1));
      groupOpen = false;
    };

    for (const token of sourceTokens) {
      if (token.type === 'ds_layout_marker') {
        const marker = token.meta as LayoutMarker | undefined;
        if (!marker || token.level !== 0) {
          // Nested markers are not top-level commands: drop them, never leak
          // parser sentinels into the rendered slide.
          continue;
        }
        if (marker.type === 'end-columns') {
          closeGroup();
          continue;
        }
        if (marker.type !== 'column') continue;
        if (!groupOpen) {
          output.push(makeToken(state, 'ds_columns_open', 'div', 1));
          groupOpen = true;
        }
        closeColumn();
        output.push(
          makeToken(state, 'ds_column_open', 'div', 1, { width: marker.width }),
        );
        columnOpen = true;
        continue;
      }
      if (token.level === 0 && token.type !== 'ds_layout_marker') {
        // A top-level token after an unclosed column group stays inside it.
        // Markers handle column boundaries; nothing extra is needed here.
      }
      output.push(token);
    }
    closeGroup();
    state.tokens = output;
    return true;
  });

  md.renderer.rules.ds_columns_open = () => '<div class="ds-columns">';
  md.renderer.rules.ds_columns_close = () => '</div>';
  md.renderer.rules.ds_column_open = (tokens, index) => {
    const token = tokens[index];
    const width = Number(token.meta?.width);
    const safeWidth = Number.isFinite(width) && width > 0 ? Math.round(width) : 1;
    return `<div class="ds-column" data-ds-column style="--ds-column-weight: ${safeWidth}"><div class="ds-column-inner">`;
  };
  md.renderer.rules.ds_column_close = () => '</div></div>';
  md.renderer.rules.ds_layout_marker = () => '';
}
