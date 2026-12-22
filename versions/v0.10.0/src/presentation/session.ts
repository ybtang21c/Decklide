import type { DeckTheme } from '../themes/schema';
import { normalizeAssetPath } from '../files/fsAccess';
import type { MediaIntrinsicInfo } from '../media/intrinsic';
import { buildPresenterUrlFrom } from './presenterUrl';

export const PRESENTATION_STATE_KEY = 'deckup.v0.10.0.presentation.v1';
export const PRESENTATION_COMMAND_KEY = 'deckup.v0.10.0.presentation.command.v1';

export interface PresentationMediaFailure {
  code: string;
  message: string;
}

export interface PresentationSnapshot {
  active: boolean;
  ended: boolean;
  source: string;
  fileName: string;
  theme: DeckTheme;
  visibleIndex: number;
  buildStep: number;
  buildTotal: number;
  allowRemoteImages: boolean;
  allowDeepAutoscale: boolean;
  assets: Record<string, string>;
  /** 100% logical dimensions for local assets, carried across the presenter link. */
  assetMedia?: Record<string, MediaIntrinsicInfo>;
  /** Per-asset failures (currently failed local PDF first-page renders). */
  assetFailures?: Record<string, PresentationMediaFailure>;
  assetBaseDir: string;
  startedAt: number;
  updatedAt: number;
}

export interface PresentationCommand {
  type: 'next' | 'prev' | 'goto' | 'end' | 'swap-screens';
  index?: number;
  nonce: string;
}

function sanitizeAssetMedia(
  value: unknown,
): Record<string, MediaIntrinsicInfo> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const result: Record<string, MediaIntrinsicInfo> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const width = (entry as { width?: unknown }).width;
    const height = (entry as { height?: unknown }).height;
    if (
      typeof width === 'number' &&
      Number.isFinite(width) &&
      width > 0 &&
      typeof height === 'number' &&
      Number.isFinite(height) &&
      height > 0
    ) {
      result[key] = { width, height };
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function sanitizeAssetFailures(
  value: unknown,
): Record<string, PresentationMediaFailure> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const result: Record<string, PresentationMediaFailure> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const code = (entry as { code?: unknown }).code;
    const message = (entry as { message?: unknown }).message;
    if (typeof code === 'string' && code && typeof message === 'string' && message) {
      result[key] = { code, message };
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function writePresentationSnapshot(
  snapshot: PresentationSnapshot,
): boolean {
  try {
    localStorage.setItem(PRESENTATION_STATE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function readPresentationSnapshot(): PresentationSnapshot | null {
  try {
    const raw = localStorage.getItem(PRESENTATION_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PresentationSnapshot>;
    if (
      typeof parsed.source !== 'string' ||
      typeof parsed.fileName !== 'string' ||
      typeof parsed.theme !== 'object' ||
      parsed.theme === null ||
      typeof parsed.visibleIndex !== 'number'
    ) {
      return null;
    }
    return {
      active: Boolean(parsed.active),
      ended: Boolean(parsed.ended),
      source: parsed.source,
      fileName: parsed.fileName,
      theme: parsed.theme as DeckTheme,
      visibleIndex: parsed.visibleIndex,
      buildStep: typeof parsed.buildStep === 'number' ? parsed.buildStep : 0,
      buildTotal: typeof parsed.buildTotal === 'number' ? parsed.buildTotal : 0,
      allowRemoteImages: Boolean(parsed.allowRemoteImages),
      allowDeepAutoscale: parsed.allowDeepAutoscale === true,
      assets: parsed.assets ?? {},
      assetMedia: sanitizeAssetMedia(parsed.assetMedia),
      assetFailures: sanitizeAssetFailures(parsed.assetFailures),
      assetBaseDir: parsed.assetBaseDir ?? '',
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : Date.now(),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function markPresentationEnded(): void {
  const snapshot = readPresentationSnapshot();
  if (!snapshot) return;
  try {
    localStorage.setItem(
      PRESENTATION_STATE_KEY,
      JSON.stringify({
        ...snapshot,
        active: false,
        ended: true,
        updatedAt: Date.now(),
      }),
    );
  } catch {
    // The presenter window will simply remain on its last state.
  }
}

export function makePresentationNonce(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function writePresentationCommand(
  type: PresentationCommand['type'],
  index?: number,
): void {
  const command: PresentationCommand = {
    type,
    index,
    nonce: makePresentationNonce(),
  };
  try {
    localStorage.setItem(PRESENTATION_COMMAND_KEY, JSON.stringify(command));
  } catch {
    // Cross-window control is best-effort; the slideshow still works.
  }
}

export function readPresentationCommand(): PresentationCommand | null {
  try {
    const raw = localStorage.getItem(PRESENTATION_COMMAND_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PresentationCommand>;
    if (
      (parsed.type !== 'next' &&
        parsed.type !== 'prev' &&
        parsed.type !== 'goto' &&
        parsed.type !== 'end' &&
        parsed.type !== 'swap-screens') ||
      typeof parsed.nonce !== 'string'
    ) {
      return null;
    }
    return parsed as PresentationCommand;
  } catch {
    return null;
  }
}

export function createSnapshotAssetResolver(
  assets: Record<string, string>,
  baseDir = '',
): (src: string) => string | undefined {
  return (src: string) => {
    const normalized = normalizeAssetPath(src);
    if (!normalized) return undefined;
    const rooted = baseDir
      ? normalizeAssetPath(`${baseDir}/${normalized}`)
      : normalized;
    return assets[rooted] ?? assets[normalized];
  };
}

export function createSnapshotMediaInfoResolver(
  assetMedia: Record<string, MediaIntrinsicInfo> | undefined,
  baseDir = '',
): (src: string) => MediaIntrinsicInfo | undefined {
  const media = assetMedia ?? {};
  return (src: string) => {
    const normalized = normalizeAssetPath(src);
    if (!normalized) return undefined;
    const rooted = baseDir
      ? normalizeAssetPath(`${baseDir}/${normalized}`)
      : normalized;
    return media[rooted] ?? media[normalized];
  };
}

export function createSnapshotMediaFailureResolver(
  assetFailures: Record<string, PresentationMediaFailure> | undefined,
  baseDir = '',
): (src: string) => PresentationMediaFailure | undefined {
  const failures = assetFailures ?? {};
  return (src: string) => {
    const normalized = normalizeAssetPath(src);
    if (!normalized) return undefined;
    const rooted = baseDir
      ? normalizeAssetPath(`${baseDir}/${normalized}`)
      : normalized;
    return failures[rooted] ?? failures[normalized];
  };
}

export function buildPresenterUrl(): string {
  return buildPresenterUrlFrom(window.location.href);
}
