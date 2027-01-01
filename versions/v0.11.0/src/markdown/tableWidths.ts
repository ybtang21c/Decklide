import type { MarkdownIt as MarkdownItType, Token } from 'markdown-it';

interface TableTokenMeta {
  dsTableWidths?: number[];
  [key: string]: unknown;
}

/**
 * Decklide extension (v0.12.0): a GFM table whose delimiter cells have unequal
 * hyphen counts uses those raw counts as relative column widths. Equal counts
 * mean "no width information" and preserve the normal automatic layout.
 *
 * markdown-it already validates the table and records alignment, but discards
 * the hyphen counts. The table_open token keeps source line numbers, so the
 * delimiter line can be read from the same source string and counted without
 * re-tokenising the table.
 */
export function tableWidthsPlugin(md: MarkdownItType): void {
  md.core.ruler.after('inline', 'ds_table_widths', (state) => {
    const tokens = state.tokens;
    const lines = state.src.split(/\r?\n/);

    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      if (token.type !== 'table_open') continue;
      const startLine = token.map?.[0];
      if (startLine === undefined) continue;
      const delimiterLine = lines[startLine + 1];
      if (delimiterLine === undefined) continue;

      let columnCount = 0;
      for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
        const current = tokens[cursor];
        if (current.type === 'th_open') {
          columnCount += 1;
          continue;
        }
        if (current.type === 'thead_close' || current.type === 'table_close') {
          break;
        }
      }
      if (columnCount < 1) continue;

      // The delimiter row contains only hyphens, optional alignment colons,
      // pipes, whitespace and any enclosing blockquote markers. No other
      // hyphen-bearing content can legally appear there.
      const dashCounts = Array.from(delimiterLine.matchAll(/-+/g), (match) =>
        match[0].length,
      );
      if (dashCounts.length !== columnCount) continue;
      if (new Set(dashCounts).size < 2) continue;

      const meta = (token.meta ?? {}) as TableTokenMeta;
      meta.dsTableWidths = dashCounts;
      token.meta = meta;
      token.attrJoin('class', 'ds-table--weighted');
    }
    return true;
  });

  md.renderer.rules.table_open = (tokens, index, options, _env, self) => {
    const token = tokens[index] as Token;
    const open = self.renderToken(tokens, index, options);
    const meta = token.meta as TableTokenMeta | undefined;
    const widths = meta?.dsTableWidths;
    if (!Array.isArray(widths) || widths.length === 0) return open;
    const total = widths.reduce((sum, width) => sum + width, 0);
    if (!Number.isFinite(total) || total <= 0) return open;
    const columns = widths
      .map((width) => {
        const percent = (width / total) * 100;
        return `<col style="width: ${percent.toFixed(6).replace(/\.?0+$/, '')}%">`;
      })
      .join('');
    // The opening tag was generated from the token by renderToken, so it is
    // already escaped and keeps build-step/class attributes added later.
    const match = /^(<table\b[^>]*>)(\s*)$/.exec(open);
    if (!match) return open;
    return `${match[1]}<colgroup>${columns}</colgroup>${match[2]}`;
  };
}
