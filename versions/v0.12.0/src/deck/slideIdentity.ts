import type { Slide } from './types';

/**
 * Stable content hash used to keep a slide's scene identity across reparses.
 * This is deliberately synchronous and dependency-free; collisions are safe
 * for uniqueness because the caller also assigns a per-hash occurrence number.
 */
function cyrb53(value: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

export interface NormalizedSceneBody {
  text: string;
  leadingBlankLines: number;
}

/**
 * Remove separator-induced leading/trailing blank lines for scene identity.
 * The parser keeps those lines on the actual slide body so source positions and
 * rendered HTML remain unchanged, but a slide moving from first to later (or
 * vice versa) must not change identity just because of boundary blank lines.
 */
export function normalizeSlideSceneBody(source: string): NormalizedSceneBody {
  const lines = source.split('\n');
  let start = 0;
  while (start < lines.length && lines[start].trim() === '') start += 1;
  let end = lines.length;
  while (end > start && lines[end - 1].trim() === '') end -= 1;
  return {
    text: lines.slice(start, end).join('\n'),
    leadingBlankLines: start,
  };
}

/**
 * Assign a stable, unique slide id. The id is based on the prepared visible
 * body, not on the slide's position, so an unchanged slide can keep its
 * footnote DOM prefix and scene identity when other slides are inserted,
 * deleted or reordered. Identical bodies receive distinct occurrence ids.
 */
export function assignSlideIds(slides: Slide[]): void {
  const occurrences = new Map<string, number>();
  for (const slide of slides) {
    const base = `s${cyrb53(slide.sceneBody).toString(36)}`;
    const occurrence = (occurrences.get(base) ?? 0) + 1;
    occurrences.set(base, occurrence);
    slide.id = `${base}-${occurrence}`;
  }
}

/** Per-page prefix for markdown-it-footnote-generated DOM ids. */
export function footnoteSlidePrefix(slide: Pick<Slide, 'id'>): string {
  return `dss${slide.id}`;
}
