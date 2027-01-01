/**
 * Wraps highlighted code HTML in per-line spans so code-highlight states can
 * dim inactive lines. Tags that span a newline are closed and reopened around
 * the line boundary, keeping the HTML balanced without changing text.
 */
export function renderFocusedCodeLines(
  highlightedHtml: string,
  activeLines: Set<number>,
): string {
  interface OpenTag {
    raw: string;
    name: string;
  }
  const open: OpenTag[] = [];
  const parts = highlightedHtml.split(/(<[^>]*>)/g);
  let output = '';
  let lineNumber = 1;
  const lineClass = (line: number): string =>
    `ds-code-line${activeLines.has(line) ? ' ds-code-line--active' : ''}`;
  let lineBuffer = `<span class="${lineClass(1)}" data-ds-code-line="1">`;

  const closeLine = (): void => {
    for (let index = open.length - 1; index >= 0; index -= 1) {
      lineBuffer += `</${open[index].name}>`;
    }
    lineBuffer += '</span>';
    output += lineBuffer;
    lineNumber += 1;
    // Re-open tags that are still logically open on the next line.
    lineBuffer = `<span class="${lineClass(lineNumber)}" data-ds-code-line="${lineNumber}">${open
      .map((tag) => tag.raw)
      .join('')}`;
  };

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('<') && part.endsWith('>')) {
      if (part.startsWith('</')) {
        open.pop();
      } else if (!part.endsWith('/>') && !/^<(?:br|hr|img|input|meta|link)\b/i.test(part)) {
        const match = /^<([A-Za-z][\w:-]*)/.exec(part);
        if (match) open.push({ raw: part, name: match[1] });
      }
      lineBuffer += part;
      continue;
    }
    const segments = part.split('\n');
    for (let index = 0; index < segments.length; index += 1) {
      lineBuffer += segments[index];
      if (index < segments.length - 1) closeLine();
    }
  }

  for (let index = open.length - 1; index >= 0; index -= 1) {
    lineBuffer += `</${open[index].name}>`;
  }
  lineBuffer += '</span>';
  output += lineBuffer;
  return output;
}
