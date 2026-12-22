export interface CodeHighlightRange {
  start: number;
  end: number;
}

export type CodeHighlightSpec =
  | { mode: 'none'; ranges: [] }
  | { mode: 'all'; ranges: [] }
  | { mode: 'lines'; ranges: CodeHighlightRange[] };

export interface CodeHighlightSpecParse {
  spec?: CodeHighlightSpec;
  normalized?: string;
  error?: string;
}

/** Parse `[.code-highlight: none|all|n|n-m,...]`. */
export function parseCodeHighlightSpec(
  value: string | undefined,
): CodeHighlightSpecParse {
  if (value === undefined || value.trim() === '') {
    return { error: 'code-highlight 需要 none、all 或行号/范围。' };
  }
  const raw = value.trim();
  const lower = raw.toLowerCase();
  if (lower === 'none') return { spec: { mode: 'none', ranges: [] }, normalized: 'none' };
  if (lower === 'all') return { spec: { mode: 'all', ranges: [] }, normalized: 'all' };

  const tokens = raw.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0) {
    return { error: 'code-highlight 的行号列表为空。' };
  }
  const ranges: CodeHighlightRange[] = [];
  for (const token of tokens) {
    if (token.toLowerCase() === 'none' || token.toLowerCase() === 'all') {
      return { error: 'code-highlight 不能把 none/all 与行号范围混用。' };
    }
    const match = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(token);
    if (!match) {
      return { error: `code-highlight 行号/范围无效：${token}` };
    }
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (end < start) {
      return { error: `code-highlight 范围结束行不能小于开始行：${token}` };
    }
    ranges.push({ start, end });
  }
  if (ranges.length === 0) {
    return { error: 'code-highlight 的行号列表为空。' };
  }
  return {
    spec: { mode: 'lines', ranges },
    normalized: serializeCodeHighlightSpec({ mode: 'lines', ranges }),
  };
}

export function serializeCodeHighlightSpec(spec: CodeHighlightSpec): string {
  if (spec.mode !== 'lines') return spec.mode;
  return spec.ranges
    .map((range) => (range.start === range.end ? String(range.start) : `${range.start}-${range.end}`))
    .join(',');
}

/** Shared line count for both validation and the display wrapper. */
export function codeLinesFromContent(content: string): string[] {
  const normalized = content.replace(/\r\n?/g, '\n');
  if (normalized === '') return [];
  const withoutTrailingNewline = normalized.endsWith('\n')
    ? normalized.slice(0, -1)
    : normalized;
  return withoutTrailingNewline.split('\n');
}

export function codeHighlightSpecFits(
  spec: CodeHighlightSpec,
  lineCount: number,
): boolean {
  if (spec.mode !== 'lines') return true;
  return spec.ranges.every(
    (range) => range.start >= 1 && range.end >= range.start && range.end <= lineCount,
  );
}

export function activeCodeLines(
  spec: CodeHighlightSpec,
  lineCount: number,
): Set<number> {
  const active = new Set<number>();
  if (spec.mode === 'all') {
    for (let line = 1; line <= lineCount; line += 1) active.add(line);
    return active;
  }
  if (spec.mode === 'none') return active;
  for (const range of spec.ranges) {
    const start = Math.max(1, range.start);
    const end = Math.min(lineCount, range.end);
    for (let line = start; line <= end; line += 1) active.add(line);
  }
  return active;
}
