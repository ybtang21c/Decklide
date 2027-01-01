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

export interface LocalPdfReference {
  /** Local source path as written in Markdown (query/fragment ignored later). */
  source: string;
  /** Zero-based source slide indices in first-seen order. */
  slides: number[];
  surfaces: RemoteMediaSurface[];
}

export interface DeckMediaReferences {
  remoteMedia: RemoteMediaReference[];
  localPdf: LocalPdfReference[];
}

/**
 * Collect currently rendered remote image/video references and local PDF
 * image references in one local, read-only render pass. It covers slide
 * bodies (including the deck-wide background), inline footers and speaker
 * notes because all three can render media. Remote PDF URLs are deliberately
 * excluded from the remote inventory: they must never enter the image cache.
 */
export function collectDeckMediaReferences(deck: Deck): DeckMediaReferences {
  const remoteReferences = new Map<string, RemoteMediaReference>();
  const pdfReferences = new Map<string, LocalPdfReference>();

  const recordRemote = (
    slideIndex: number,
    surface: RemoteMediaSurface,
    kind: RemoteMediaKind,
    source: string,
  ): void => {
    const url = normalizeRemoteMediaUrl(source);
    if (!url) return;
    const key = `${kind}\u0000${url}`;
    let reference = remoteReferences.get(key);
    if (!reference) {
      reference = { url, kind, slides: [], surfaces: [] };
      remoteReferences.set(key, reference);
    }
    if (!reference.slides.includes(slideIndex)) reference.slides.push(slideIndex);
    if (!reference.surfaces.includes(surface)) reference.surfaces.push(surface);
  };

  const recordPdf = (
    slideIndex: number,
    surface: RemoteMediaSurface,
    source: string,
  ): void => {
    const key = source.trim();
    if (!key) return;
    let reference = pdfReferences.get(key);
    if (!reference) {
      reference = { source: key, slides: [], surfaces: [] };
      pdfReferences.set(key, reference);
    }
    if (!reference.slides.includes(slideIndex)) reference.slides.push(slideIndex);
    if (!reference.surfaces.includes(surface)) reference.surfaces.push(surface);
  };

  for (const slide of deck.slides) {
    const body = slide.renderBody ?? slide.body;
    renderMarkdown(body, {
      remoteImagesAllowed: false,
      globalBackgroundImage: deck.settings.backgroundImage,
      onRemoteMedia: (kind, source) => recordRemote(slide.index, 'body', kind, source),
      onLocalPdf: (source) => recordPdf(slide.index, 'body', source),
    });

    const footerText =
      slide.settings.footer === null
        ? undefined
        : slide.settings.footer ?? deck.settings.footer;
    if (footerText?.trim()) {
      renderInlineMarkdown(footerText, {
        remoteImagesAllowed: false,
        onRemoteMedia: (kind, source) => recordRemote(slide.index, 'footer', kind, source),
        onLocalPdf: (source) => recordPdf(slide.index, 'footer', source),
      });
    }

    if (slide.notes.trim()) {
      renderMarkdown(slide.notes, {
        remoteImagesAllowed: false,
        onRemoteMedia: (kind, source) => recordRemote(slide.index, 'notes', kind, source),
        onLocalPdf: (source) => recordPdf(slide.index, 'notes', source),
      });
    }
  }

  return {
    remoteMedia: Array.from(remoteReferences.values()),
    localPdf: Array.from(pdfReferences.values()),
  };
}

/** Backwards-compatible remote-only view used by the remote cache pipeline. */
export function collectRemoteMediaReferences(deck: Deck): RemoteMediaReference[] {
  return collectDeckMediaReferences(deck).remoteMedia;
}

/** Local PDF references that participate in the local PDF preflight. */
export function collectLocalPdfReferences(deck: Deck): LocalPdfReference[] {
  return collectDeckMediaReferences(deck).localPdf;
}
