/**
 * Explicit, versioned mapping from common Deckset theme names/identifiers to
 * Decklide's original built-in themes. This is intentionally a finite table:
 * it never mirrors Deckset artwork, fonts, or themes. Unknown names fall back
 * to the default theme and are reported.
 *
 * The table also preserves v0.1.0 Decklide source names ("Folio", "Signal")
 * after those original families were renamed to avoid Deckset name conflicts.
 */
export const DECKSET_THEME_MAPPING_VERSION = '1';

const FAMILY_BY_DECKSET_NAME: Record<string, { family: string; source: string }> = {
  folio: { family: 'Quarto', source: 'Deckset 2.1.1/旧版 DeckUp 主题名' },
  signal: { family: 'Kestrel', source: 'Deckset 2.1.1/旧版 DeckUp 主题名' },
  next: { family: 'Quarto', source: 'Deckset baseTheme identifier' },
  default: { family: 'Quarto', source: 'Deckset 常用主题别名' },
  white: { family: 'Quiet', source: 'Deckset 常用主题别名' },
  light: { family: 'Quiet', source: 'Deckset 常用主题别名' },
  black: { family: 'Monolith', source: 'Deckset 常用主题别名' },
  dark: { family: 'Monolith', source: 'Deckset 常用主题别名' },
  broadside: { family: 'Kestrel', source: 'Deckset 2.1.0 主题' },
  ledger: { family: 'Quarto', source: 'Deckset 2.1.0 主题' },
  zodiak: { family: 'Academy', source: 'Deckset 2.1.1 主题' },
  rally: { family: 'Kestrel', source: 'Deckset 2.1.1 主题' },
  rakkas: { family: 'Studio', source: 'Deckset 2.0.32 主题' },
  warsaw: { family: 'Monolith', source: 'Deckset 2.0.32 主题' },
  pixel: { family: 'Monolith', source: 'Deckset 2.0.32 主题' },
  space: { family: 'Monolith', source: 'Deckset 2.0.31 主题' },
  delicious: { family: 'Quiet', source: 'Deckset 2.0.30 主题' },
  sketchnote: { family: 'Quiet', source: 'Deckset 旧版主题' },
  poster: { family: 'Kestrel', source: 'Deckset 旧版主题' },
  'olive green': { family: 'Quiet', source: 'Deckset 旧版主题' },
  olivegreen: { family: 'Quiet', source: 'Deckset 旧版主题' },
  fraunces: { family: 'Quarto', source: 'Deckset 旧版主题' },
  plex: { family: 'Quiet', source: 'Deckset 旧版主题' },
  inter: { family: 'Quiet', source: 'Deckset 旧版主题' },
};

export interface DecksetThemeMapping {
  family: string;
  source: string;
}

export function normalizeThemeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function mapDecksetThemeName(name: string): DecksetThemeMapping | null {
  return FAMILY_BY_DECKSET_NAME[normalizeThemeName(name)] ?? null;
}

export function allDecksetMappingNames(): string[] {
  return Object.keys(FAMILY_BY_DECKSET_NAME);
}
