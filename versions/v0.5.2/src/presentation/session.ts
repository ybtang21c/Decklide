import type { DeckTheme } from '../themes/schema';
import { normalizeAssetPath } from '../files/fsAccess';

export const PRESENTATION_STATE_KEY = 'deckup.v0.5.2.presentation.v1';
export const PRESENTATION_COMMAND_KEY = 'deckup.v0.5.2.presentation.command.v1';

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
  assets: Record<string, string>;
  assetBaseDir: string;
  startedAt: number;
  updatedAt: number;
}

export interface PresentationCommand {
  type: 'next' | 'prev' | 'goto' | 'end';
  index?: number;
  nonce: string;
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
      assets: parsed.assets ?? {},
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
        parsed.type !== 'end') ||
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

export function buildPresenterUrl(): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('presenter', '1');
  return url.toString();
}
