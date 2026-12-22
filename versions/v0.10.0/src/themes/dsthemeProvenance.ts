import type { DsthemeFontSubstitution, DsthemeReport } from './dstheme';

export const DSTHEME_PROVENANCE_STORAGE_KEY =
  'deckup.v0.10.0.dstheme-provenance.v1';

export interface DsthemeProvenanceReport {
  mapped: string[];
  ignored: string[];
  defaults: string[];
  fontSubstitutions: DsthemeFontSubstitution[];
  unsupported: string[];
  warnings: string[];
}

export interface DsthemeProvenanceRecord {
  ownThemeId: string;
  sourceFileName: string;
  sourceIdentifier: string | null;
  sourceName: string;
  baseThemeIdentifier: string | null;
  baseThemeVariant: string | null;
  importedAt: string;
  mappingVersion: string;
  report: DsthemeProvenanceReport;
}

interface StoredProvenance {
  version: 1;
  records: DsthemeProvenanceRecord[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function safeFontSubstitutions(value: unknown): DsthemeFontSubstitution[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is DsthemeFontSubstitution => {
    if (!isRecord(item)) return false;
    return (
      typeof item.styleKey === 'string' &&
      typeof item.role === 'string' &&
      typeof item.source === 'string' &&
      typeof item.target === 'string' &&
      (item.reason === 'mapped' ||
        item.reason === 'unknown-family-fallback' ||
        item.reason === 'missing-family-fallback')
    );
  });
}

function normalizeRecord(value: unknown): DsthemeProvenanceRecord | null {
  if (!isRecord(value)) return null;
  if (typeof value.ownThemeId !== 'string' || !value.ownThemeId) return null;
  const report = isRecord(value.report) ? value.report : {};
  return {
    ownThemeId: value.ownThemeId,
    sourceFileName: typeof value.sourceFileName === 'string' ? value.sourceFileName : '',
    sourceIdentifier: typeof value.sourceIdentifier === 'string' ? value.sourceIdentifier : null,
    sourceName: typeof value.sourceName === 'string' ? value.sourceName : '',
    baseThemeIdentifier:
      typeof value.baseThemeIdentifier === 'string' ? value.baseThemeIdentifier : null,
    baseThemeVariant:
      typeof value.baseThemeVariant === 'string' ? value.baseThemeVariant : null,
    importedAt: typeof value.importedAt === 'string' ? value.importedAt : '',
    mappingVersion: typeof value.mappingVersion === 'string' ? value.mappingVersion : '',
    report: {
      mapped: stringArray(report.mapped),
      ignored: stringArray(report.ignored),
      defaults: stringArray(report.defaults),
      fontSubstitutions: safeFontSubstitutions(report.fontSubstitutions),
      unsupported: stringArray(report.unsupported),
      warnings: stringArray(report.warnings),
    },
  };
}

export function loadDsthemeProvenance(): DsthemeProvenanceRecord[] {
  try {
    const raw = localStorage.getItem(DSTHEME_PROVENANCE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<StoredProvenance> | unknown;
    if (!isRecord(parsed)) return [];
    const recordsRaw = Array.isArray(parsed.records) ? parsed.records : [];
    const result: DsthemeProvenanceRecord[] = [];
    for (const item of recordsRaw) {
      const record = normalizeRecord(item);
      if (record) result.push(record);
    }
    return result;
  } catch {
    return [];
  }
}

export function saveDsthemeProvenance(records: DsthemeProvenanceRecord[]): void {
  const payload: StoredProvenance = { version: 1, records };
  localStorage.setItem(DSTHEME_PROVENANCE_STORAGE_KEY, JSON.stringify(payload));
}

export function provenanceRecordFromReport(
  ownThemeId: string,
  report: DsthemeReport,
): DsthemeProvenanceRecord {
  return {
    ownThemeId,
    sourceFileName: report.fileName,
    sourceIdentifier: report.sourceIdentifier,
    sourceName: report.sourceName,
    baseThemeIdentifier: report.baseTheme.sourceIdentifier,
    baseThemeVariant: report.baseTheme.sourceVariant,
    importedAt: new Date().toISOString(),
    mappingVersion: report.mappingVersion,
    report: {
      mapped: report.mapped,
      ignored: report.ignored,
      defaults: report.defaults,
      fontSubstitutions: report.fontSubstitutions,
      unsupported: report.unsupported,
      warnings: report.warnings,
    },
  };
}

export function findLatestProvenance(
  records: DsthemeProvenanceRecord[],
  sourceIdentifier: string | null,
): DsthemeProvenanceRecord | undefined {
  if (!sourceIdentifier) return undefined;
  return [...records]
    .filter((record) => record.sourceIdentifier === sourceIdentifier)
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt))[0];
}
