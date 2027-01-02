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
 * Marks image tokens inside every column with whether that column itself has
 * visible foreground text. SlideCanvas/mediaPlugin use this to scope the
 * automatic theme image filter: text in a different column must not filter a
 * column's background image (Deckset's "text on image" rule).
 */
function markColumnMediaContext(tokens: Token[]): void {
  let inColumn = false;
  let images: Token[] = [];
  let hasText = false;

  const scanInline = (children: Token[]): void => {
    for (const child of children) {
      if (child.type === 'image') {
        images.push(child);
        continue;
      }
      if (child.type === 'text') {
        if (child.content.trim().length > 0) hasText = true;
        continue;
      }
      if (child.children && child.children.length > 0) {
        scanInline(child.children);
        continue;
      }
      if (child.type === 'footnote_ref') {
        hasText = true;
        continue;
      }
      if (child.type === 'softbreak' || child.type === 'hardbreak') continue;
      if (child.content.trim().length > 0) hasText = true;
    }
  };

  const finishColumn = (): void => {
    if (inColumn) {
      for (const image of images) {
        image.meta = {
          ...((image.meta && typeof image.meta === 'object'
            ? image.meta
            : {}) as Record<string, unknown>),
          dsColumnHasText: hasText,
        };
      }
    }
    inColumn = false;
    images = [];
    hasText = false;
  };

  for (const token of tokens) {
    if (token.type === 'ds_column_open') {
      finishColumn();
      inColumn = true;
      continue;
    }
    if (token.type === 'ds_column_close') {
      finishColumn();
      continue;
    }
    if (!inColumn) continue;
    if (token.type === 'inline' && token.children) {
      scanInline(token.children);
      continue;
    }
    if (
      token.type === 'fence' ||
      token.type === 'code_block' ||
      token.type === 'math_block' ||
      token.type === 'html_block'
    ) {
      if (token.content.trim().length > 0) hasText = true;
    }
  }
  finishColumn();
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
    let groupOpenToken: Token | null = null;
    const closeColumn = (): void => {
      if (!columnOpen) return;
      output.push(makeToken(state, 'ds_column_close', 'div', -1));
      columnOpen = false;
    };
    const closeGroup = (implicitAtSlideEnd = false): void => {
      closeColumn();
      if (!groupOpen) return;
      if (implicitAtSlideEnd && groupOpenToken) {
        groupOpenToken.meta = {
          ...(groupOpenToken.meta ?? {}),
          openAtSlideEnd: true,
        };
      }
      output.push(makeToken(state, 'ds_columns_close', 'div', -1));
      groupOpen = false;
      groupOpenToken = null;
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
          const openToken = makeToken(state, 'ds_columns_open', 'div', 1);
          output.push(openToken);
          groupOpenToken = openToken;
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
    closeGroup(true);
    markColumnMediaContext(output);
    state.tokens = output;
    return true;
  });

  md.renderer.rules.ds_columns_open = (tokens, index) => {
    const token = tokens[index];
    const openAtSlideEnd = token.meta?.openAtSlideEnd === true;
    return `<div class="ds-columns"${openAtSlideEnd ? ' data-ds-columns-open="true"' : ''}>`;
  };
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
