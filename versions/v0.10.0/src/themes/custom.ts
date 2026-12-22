import {
  BUILTIN_THEMES,
  BUILTIN_FAMILIES,
  getBuiltinTheme,
  getDefaultBuiltinTheme,
} from './builtins';
import type { BuiltinThemeEntry } from './builtins';
import { allDecksetMappingNames, mapDecksetThemeName } from './decksetMapping';
import {
  cloneTheme,
  createThemeCopyName,
  newThemeId,
  validateThemeObject,
} from './schema';
import type { DeckTheme, ThemeValidationError } from './schema';

export const CUSTOM_THEME_STORAGE_KEY = 'deckup.v0.10.0.custom-themes.v1';

export interface StoredThemeCollection {
  version: 1;
  themes: DeckTheme[];
}

function safeReadStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function loadCustomThemes(): {
  themes: DeckTheme[];
  invalid: ThemeValidationError[];
} {
  const raw = safeReadStorage<StoredThemeCollection | DeckTheme[]>(
    CUSTOM_THEME_STORAGE_KEY,
  );
  if (!raw) return { themes: [], invalid: [] };
  const list = Array.isArray(raw) ? raw : raw.themes;
  if (!Array.isArray(list)) return { themes: [], invalid: [] };
  const valid: DeckTheme[] = [];
  const invalid: ThemeValidationError[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  for (const item of list) {
    const result = validateThemeObject(item);
    if (!result.ok) {
      invalid.push(...result.errors.slice(0, 1));
      continue;
    }
    const { id, name } = result.theme;
    if (seenIds.has(id) || seenNames.has(name.toLowerCase())) continue;
    seenIds.add(id);
    seenNames.add(name.toLowerCase());
    valid.push(result.theme);
  }
  return { themes: valid, invalid };
}

export function saveCustomThemes(themes: DeckTheme[]): void {
  const payload: StoredThemeCollection = { version: 1, themes };
  localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(payload));
}

export function allReservedThemeNames(): string[] {
  return [
    ...BUILTIN_FAMILIES.map((family) => family.family),
    ...BUILTIN_THEMES.map((entry) => entry.theme.name),
    ...allDecksetMappingNames(),
  ];
}

export function isThemeNameAvailable(
  name: string,
  customThemes: DeckTheme[],
  options: { allowId?: string; allowExistingCustomId?: string } = {},
): boolean {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  if (
    allReservedThemeNames().some(
      (reserved) => reserved.toLowerCase() === normalized,
    )
  ) {
    return false;
  }
  return !customThemes.some(
    (theme) =>
      theme.name.toLowerCase() === normalized &&
      theme.id !== options.allowId &&
      theme.id !== options.allowExistingCustomId,
  );
}

export function copyBuiltinTheme(
  entry: BuiltinThemeEntry,
  customThemes: DeckTheme[],
): DeckTheme {
  const theme = cloneTheme(entry.theme);
  theme.id = newThemeId();
  theme.name = createThemeCopyName(
    entry.theme.name,
    [...allReservedThemeNames(), ...customThemes.map((item) => item.name)],
  );
  return theme;
}

export function duplicateTheme(
  source: DeckTheme,
  customThemes: DeckTheme[],
): DeckTheme {
  const theme = cloneTheme(source);
  theme.id = newThemeId();
  theme.name = createThemeCopyName(
    source.name,
    [...allReservedThemeNames(), ...customThemes.map((item) => item.name)],
  );
  return theme;
}

export function findCustomThemeByName(
  name: string,
  customThemes: DeckTheme[],
): DeckTheme | undefined {
  const normalized = name.trim().toLowerCase();
  return customThemes.find((theme) => theme.name.toLowerCase() === normalized);
}

export interface ResolvedTheme {
  theme: DeckTheme;
  kind: 'builtin' | 'custom' | 'fallback';
  builtin?: BuiltinThemeEntry;
  custom?: DeckTheme;
  label: string;
  warning?: string;
}

export function resolveTheme(
  themeName: string | undefined,
  swatch: number | undefined,
  customThemes: DeckTheme[],
): ResolvedTheme {
  const name = themeName?.trim();
  if (!name) {
    const fallback = getBuiltinTheme(getDefaultBuiltinTheme().family, 1);
    if (!fallback) throw new Error('Default theme missing');
    return {
      theme: fallback.theme,
      kind: 'fallback',
      builtin: fallback,
      label: fallback.theme.name,
    };
  }

  const familyEntry = BUILTIN_THEMES.find(
    (entry) =>
      entry.family.toLowerCase() === name.toLowerCase() &&
      entry.swatch === (swatch ?? 1),
  );
  if (familyEntry) {
    return {
      theme: familyEntry.theme,
      kind: 'builtin',
      builtin: familyEntry,
      label: familyEntry.theme.name,
    };
  }

  const exactLabel = BUILTIN_THEMES.find(
    (entry) => entry.theme.name.toLowerCase() === name.toLowerCase(),
  );
  if (exactLabel) {
    return {
      theme: exactLabel.theme,
      kind: 'builtin',
      builtin: exactLabel,
      label: exactLabel.theme.name,
    };
  }

  // Precedence per F.5: built-in names, then explicit Deckset/legacy aliases,
  // then installed custom themes. Aliases are intentionally finite and all
  // mapping results are reported to the compatibility report.
  const mapping = mapDecksetThemeName(name);
  if (mapping) {
    const requested = swatch ?? 1;
    const safeSwatch = Math.max(1, Math.min(3, Math.trunc(requested)));
    const mapped = getBuiltinTheme(mapping.family, safeSwatch) ?? getBuiltinTheme(mapping.family, 1);
    if (mapped) {
      const swatchNote = requested !== safeSwatch
        ? `；配色 ${requested} 不在映射内置主题范围内，已使用配色 ${safeSwatch}`
        : '';
      return {
        theme: mapped.theme,
        kind: 'builtin',
        builtin: mapped,
        label: mapped.theme.name,
        warning: `源主题 “${name}” 已通过映射表转换为原创主题 “${mapped.theme.name}”（${mapping.source}${swatchNote}）。`,
      };
    }
  }

  const custom = findCustomThemeByName(name, customThemes);
  if (custom) {
    return {
      theme: custom,
      kind: 'custom',
      custom,
      label: custom.name,
      warning:
        swatch !== undefined
          ? '自定义主题不支持 swatch 索引，已使用该主题的唯一外观。'
          : undefined,
    };
  }

  const fallback = getBuiltinTheme(getDefaultBuiltinTheme().family, 1);
  if (!fallback) throw new Error('Default theme missing');
  const unknownFamily = BUILTIN_THEMES.some(
    (entry) => entry.family.toLowerCase() === name.toLowerCase(),
  );
  return {
    theme: fallback.theme,
    kind: 'fallback',
    builtin: fallback,
    label: fallback.theme.name,
    warning: unknownFamily
      ? `主题 “${name}” 的 swatch ${swatch ?? '未指定'} 不存在，已回退到默认主题。`
      : `未知主题 “${name}”，已回退到默认主题。`,
  };
}


export type ThemeChoice =
  | { kind: 'builtin'; entry: BuiltinThemeEntry }
  | { kind: 'custom'; theme: DeckTheme };

export function choiceFromResolved(resolved: ResolvedTheme): ThemeChoice {
  if (resolved.kind === 'custom' && resolved.custom) {
    return { kind: 'custom', theme: resolved.custom };
  }
  if (resolved.builtin) {
    return { kind: 'builtin', entry: resolved.builtin };
  }
  return { kind: 'builtin', entry: getDefaultBuiltinTheme() };
}
