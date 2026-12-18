/**
 * Remote media URL helpers shared by rendering, preflight and the offline
 * cache. A cached remote image is keyed by its normalized absolute URL; the
 * source Markdown is never rewritten.
 */

export function isRemoteMediaSource(source: string): boolean {
  const value = source.trim();
  return /^https?:\/\//i.test(value) || value.startsWith('//');
}

export function normalizeRemoteMediaUrl(
  source: string,
  base?: string,
): string | null {
  const value = source.trim();
  if (!value) return null;
  const fallbackBase =
    base ||
    (typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : typeof window !== 'undefined' && window.location
        ? window.location.href
        : 'https://deckup.invalid/');
  try {
    const parsed = new URL(value, fallbackBase);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    // Fragments are not part of the fetched resource identity. Query strings
    // and path case are significant (signed URLs, cache busters, CDN paths).
    parsed.hash = '';
    return parsed.href;
  } catch {
    return null;
  }
}

const IMAGE_EXTENSION_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/x-ms-bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/svg+xml': 'svg',
};

export function imageExtensionForMime(contentType: string): string | undefined {
  const mime = contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  return IMAGE_EXTENSION_BY_MIME[mime];
}

export function fileNameForRemoteImage(
  url: string,
  extension: string,
): string {
  let name = '';
  try {
    const parsed = new URL(url);
    const segment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
    name = decodeURIComponent(segment);
  } catch {
    name = '';
  }
  const safe = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '_')
    .trim();
  const base = safe || 'remote-image';
  const hasKnownExtension = /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i.test(base);
  return hasKnownExtension ? base : `${base}.${extension}`;
}

export function remoteHostsForUrls(urls: string[]): string[] {
  const hosts = new Set<string>();
  for (const url of urls) {
    try {
      hosts.add(new URL(url).host);
    } catch {
      // Invalid URLs are reported elsewhere; they have no host to display.
    }
  }
  return Array.from(hosts);
}
