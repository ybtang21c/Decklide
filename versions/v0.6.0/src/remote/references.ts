import type { Deck } from '../deck/types';
import { renderInlineMarkdown, renderMarkdown } from '../markdown/render';
import { normalizeRemoteMediaUrl } from './url';

export type RemoteMediaKind = 'image' | 'video';
export type RemoteMediaSurface = 'body' | 'footer' | 'notes';

export interface RemoteMediaReference {
  /** Normalized absolute URL; the cache and download pipeline key on this. */
  url: string;
  kind: RemoteMediaKind;
  /** Zero-based source slide indices in first-seen order. */
  slides: number[];
  surfaces: RemoteMediaSurface[];
}

/**
 * Collect every currently rendered remote image/video reference. This is a
 * local, read-only render pass: it never fetches and never modifies Markdown.
 * It covers slide bodies, inline footers, and speaker notes because all three
 * can render media.
 */
export function collectRemoteMediaReferences(deck: Deck): RemoteMediaReference[] {
  const references = new Map<string, RemoteMediaReference>();

  const record = (
    slideIndex: number,
    surface: RemoteMediaSurface,
    kind: RemoteMediaKind,
    source: string,
  ): void => {
    const url = normalizeRemoteMediaUrl(source);
    if (!url) return;
    const key = `${kind}\u0000${url}`;
    let reference = references.get(key);
    if (!reference) {
      reference = { url, kind, slides: [], surfaces: [] };
      references.set(key, reference);
    }
    if (!reference.slides.includes(slideIndex)) reference.slides.push(slideIndex);
    if (!reference.surfaces.includes(surface)) reference.surfaces.push(surface);
  };

  for (const slide of deck.slides) {
    const body = slide.renderBody ?? slide.body;
    renderMarkdown(body, {
      remoteImagesAllowed: false,
      globalBackgroundImage: deck.settings.backgroundImage,
      onRemoteMedia: (kind, source) => record(slide.index, 'body', kind, source),
    });

    const footerText =
      slide.settings.footer === null
        ? undefined
        : slide.settings.footer ?? deck.settings.footer;
    if (footerText?.trim()) {
      renderInlineMarkdown(footerText, {
        remoteImagesAllowed: false,
        onRemoteMedia: (kind, source) => record(slide.index, 'footer', kind, source),
      });
    }

    if (slide.notes.trim()) {
      renderMarkdown(slide.notes, {
        remoteImagesAllowed: false,
        onRemoteMedia: (kind, source) => record(slide.index, 'notes', kind, source),
      });
    }
  }

  return Array.from(references.values());
}
