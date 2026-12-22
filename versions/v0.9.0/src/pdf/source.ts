import { isRemoteMediaSource } from '../remote/url';

function pathnameWithoutQuery(source: string): string | null {
  const value = source.trim();
  if (!value) return null;
  if (isRemoteMediaSource(value)) {
    try {
      const base =
        typeof document !== 'undefined' && document.baseURI
          ? document.baseURI
          : 'https://deckup.invalid/';
      return new URL(value, base).pathname;
    } catch {
      return null;
    }
  }
  return value.split(/[?#]/, 1)[0] ?? value;
}

/** True when the media reference names a PDF file (case-insensitive). */
export function isPdfSource(source: string): boolean {
  const path = pathnameWithoutQuery(source);
  if (!path) return false;
  try {
    return /\.pdf$/i.test(decodeURIComponent(path));
  } catch {
    return /\.pdf$/i.test(path);
  }
}

/** Remote PDF URLs are outside P0 and must never enter the image cache. */
export function isRemotePdfSource(source: string): boolean {
  return isRemoteMediaSource(source) && isPdfSource(source);
}

/** A local, relative PDF image reference. Explicit URL schemes are not local. */
export function isLocalPdfSource(source: string): boolean {
  const value = source.trim();
  if (!value || isRemoteMediaSource(value)) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return false;
  return isPdfSource(value);
}
