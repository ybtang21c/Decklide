/**
 * Internal, parser-generated layout markers. They keep the source line count
 * stable while allowing the Markdown renderer to construct column wrappers.
 * They are never user syntax: the parser only emits them after recognizing a
 * top-level P0 command outside protected content.
 */
export const LAYOUT_MARKER_PREFIX = '\uE000DS_LAYOUT\uE000 ';

export type LayoutMarker =
  | { type: 'column'; width: number }
  | { type: 'end-columns' }
  | { type: 'code-highlight'; spec: string }
  | { type: 'source-list-numbering' };

export function formatColumnMarker(width: number): string {
  return `${LAYOUT_MARKER_PREFIX}column ${Math.max(1, Math.round(width))}`;
}

export function formatEndColumnsMarker(): string {
  return `${LAYOUT_MARKER_PREFIX}end-columns`;
}

export function formatCodeHighlightMarker(spec: string): string {
  return `${LAYOUT_MARKER_PREFIX}code-highlight ${spec}`;
}

export function formatSourceListNumberingMarker(): string {
  return `${LAYOUT_MARKER_PREFIX}source-list-numbering`;
}

export function parseLayoutMarkerLine(line: string): LayoutMarker | null {
  if (!line.startsWith(LAYOUT_MARKER_PREFIX)) return null;
  const rest = line.slice(LAYOUT_MARKER_PREFIX.length).trim();
  if (rest === 'end-columns') return { type: 'end-columns' };
  if (rest === 'source-list-numbering') return { type: 'source-list-numbering' };
  const codeMatch = /^code-highlight\s+(.+)$/.exec(rest);
  if (codeMatch) return { type: 'code-highlight', spec: codeMatch[1].trim() };
  const match = /^column\s+(\d+)$/.exec(rest);
  if (!match) return null;
  const width = Number(match[1]);
  if (!Number.isFinite(width) || width < 1) return null;
  return { type: 'column', width };
}

export function isLayoutMarkerLine(line: string): boolean {
  return parseLayoutMarkerLine(line) !== null;
}

export function stripLayoutMarkerLines(text: string): string {
  return text
    .split('\n')
    .map((line) => (isLayoutMarkerLine(line) ? '' : line))
    .join('\n');
}
