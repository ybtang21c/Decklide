import type { Token } from 'markdown-it';

/**
 * Serialises a token's attributes (plus optional extra attributes) for custom
 * HTML renderers. Values are always escaped; boolean attributes are emitted
 * without a value. This keeps build metadata on custom-rendered elements.
 */
export function renderTokenAttributes(
  token: Token,
  escapeHtml: (value: string) => string,
  extra: Record<string, string | undefined> = {},
): string {
  const attrs = [...(token.attrs ?? [])];
  for (const [name, value] of Object.entries(extra)) {
    if (value === undefined) continue;
    const withoutExisting = attrs.filter(([key]) => key !== name);
    attrs.length = 0;
    attrs.push(...withoutExisting, [name, value]);
  }
  return attrs
    .map(([name, value]) => {
      if (value === null || value === undefined) return ` ${name}`;
      return ` ${name}="${escapeHtml(String(value))}"`;
    })
    .join('');
}
