import type { MarkdownIt as MarkdownItType, Token } from 'markdown-it';

function sourceListItemNumber(line: string | undefined): number | null {
  if (!line) return null;
  const match = /^\s*(\d+)[.)]\s+/.exec(line);
  if (!match) return null;
  const number = Number(match[1]);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

/**
 * Implements [.use-source-list-numbering]: the next top-level ordered list keeps
 * the numbers written in the Markdown source, including repeated or skipped
 * numbers, by setting the HTML `value` attribute on each direct item.
 */
export function sourceListNumberingPlugin(md: MarkdownItType): void {
  md.core.ruler.after('inline', 'ds_source_list_numbering', (state) => {
    const tokens = state.tokens;
    const lines = state.src.split(/\r?\n/);
    const drop = new Set<Token>();
    let pending = false;
    let targetListOpen: Token | null = null;
    let targetDepth = 0;

    for (const token of tokens) {
      if (
        token.type === 'ds_layout_marker' &&
        (token.meta as { type?: string } | undefined)?.type === 'source-list-numbering'
      ) {
        drop.add(token);
        if (token.level === 0) pending = true;
        continue;
      }
      if (pending && token.type === 'ordered_list_open' && token.level === 0) {
        pending = false;
        targetListOpen = token;
        targetDepth = 0;
        continue;
      }
      if (!targetListOpen) continue;
      if (token.type === 'ordered_list_open') {
        targetDepth += 1;
        continue;
      }
      if (token.type === 'ordered_list_close') {
        if (targetDepth === 0) {
          targetListOpen = null;
          continue;
        }
        targetDepth -= 1;
        continue;
      }
      if (token.type === 'list_item_open' && token.level === 1) {
        const number = sourceListItemNumber(
          token.map ? lines[token.map[0]] : undefined,
        );
        if (number !== null) token.attrSet('value', String(number));
      }
    }

    if (drop.size > 0) {
      state.tokens = tokens.filter((token) => !drop.has(token));
    }
    return true;
  });
}
