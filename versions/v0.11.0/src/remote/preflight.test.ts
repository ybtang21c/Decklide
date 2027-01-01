import { describe, expect, it } from 'vitest';
import { parseDeck } from '../deck/parser';
import { collectRemoteMediaReferences } from './references';
import { buildPreflightSummary } from './preflight';

const deck = parseDeck(`---
title: Preflight
footer: "![footer](https://example.com/footer.png)"
---
# One

![one](https://example.com/one.png)

---

# Two

![two](https://example.com/two.png)

![one again](https://example.com/one.png)

^ ![note](https://example.com/note.png)
`);

describe('buildPreflightSummary', () => {
  it('derives cached, failed and needs-network states from references and the local library', () => {
    const references = collectRemoteMediaReferences(deck);
    const summary = buildPreflightSummary({
      deck,
      slideWarnings: [],
      assetCount: 2,
      remoteReferences: references,
      cachedImages: new Map([
        ['https://example.com/one.png', { size: 1234, fetchedAt: 42 }],
      ]),
      failures: new Map([['https://example.com/note.png', 'CORS blocked']]),
    });

    expect(summary.remoteImagesTotal).toBe(4);
    expect(summary.remoteImagesCached).toBe(1);
    expect(summary.remoteImagesFailed).toBe(1);
    expect(summary.remoteImages).toBe(3);
    expect(summary.remoteCacheBytes).toBe(1234);
    expect(summary.remoteResources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          url: 'https://example.com/one.png',
          status: 'cached',
          size: 1234,
        }),
        expect.objectContaining({
          url: 'https://example.com/two.png',
          status: 'needs-network',
        }),
        expect.objectContaining({
          url: 'https://example.com/note.png',
          status: 'failed',
          error: 'CORS blocked',
        }),
        expect.objectContaining({
          url: 'https://example.com/footer.png',
          status: 'needs-network',
        }),
      ]),
    );
    expect(summary.offlineStatus).toBe('needs-network');
    expect(summary.slides).toHaveLength(2);
    expect(summary.slides[0].status).toBe('needs-network');
    expect(summary.slides[1].status).toBe('needs-network');
    expect(summary.slides[0].remoteImages.length).toBe(2);
    expect(summary.slides[1].remoteImages.length).toBe(4);
  });

  it('reports local missing resources as an error and cache errors as not ready', () => {
    const references = collectRemoteMediaReferences(deck);
    const missing = buildPreflightSummary({
      deck,
      slideWarnings: [
        {
          slideIndex: 0,
          code: 'MEDIA_MISSING',
          message: '找不到媒体资源：a.png',
        },
      ],
      assetCount: 0,
      remoteReferences: [],
      cachedImages: new Map(),
      cacheError: 'QuotaExceededError',
    });
    expect(missing.localMissing).toBe(1);
    expect(missing.remoteCacheError).toBe('QuotaExceededError');
    expect(missing.offlineStatus).toBe('error');
    expect(missing.slides[0].status).toBe('error');
    expect(missing.slides[0].missingLocal).toEqual(['找不到媒体资源：a.png']);

    const cacheErrorWithImages = buildPreflightSummary({
      deck,
      slideWarnings: [],
      assetCount: 0,
      remoteReferences: references,
      cachedImages: new Map(),
      cacheError: 'IndexedDB unavailable',
    });
    expect(cacheErrorWithImages.offlineStatus).toBe('error');
    expect(cacheErrorWithImages.slides.every((slide) => slide.status === 'error')).toBe(true);
  });

  it('marks unsupported online embeds as an offline error', () => {
    const embedDeck = parseDeck('# Embed\n\n<iframe src="https://video.example/embed/1"></iframe>\n');
    const summary = buildPreflightSummary({
      deck: embedDeck,
      slideWarnings: [
        {
          slideIndex: 0,
          code: 'HTML_TAG_BLOCKED',
          message: '原始 HTML 标签 <iframe> 不在安全白名单中，已按文本显示。',
        },
      ],
      assetCount: 0,
      remoteReferences: [],
      cachedImages: new Map(),
    });
    expect(summary.offlineStatus).toBe('error');
    expect(summary.slides[0].status).toBe('error');
    expect(summary.slides[0].errors.join(' ')).toContain('iframe');
  });

  it('is ready when every remote image is cached and there are no local errors', () => {
    const references = collectRemoteMediaReferences(deck);
    const cached = new Map(
      references
        .filter((reference) => reference.kind === 'image')
        .map((reference) => [reference.url, { size: 1, fetchedAt: 1 }]),
    );
    const summary = buildPreflightSummary({
      deck,
      slideWarnings: [],
      assetCount: 0,
      remoteReferences: references,
      cachedImages: cached,
    });
    expect(summary.remoteImages).toBe(0);
    expect(summary.remoteImagesTotal).toBe(4);
    expect(summary.remoteImagesCached).toBe(4);
    expect(summary.offlineStatus).toBe('ready');
    expect(summary.slides.every((slide) => slide.status === 'ready')).toBe(true);
  });
});

describe('PDF local preflight', () => {
  it('reports PDF failures, missing PDFs and remote PDFs as errors without treating pages as errors', () => {
    const pdfDeck = parseDeck('# One\n\n---\n\n# Two\n');
    const summary = buildPreflightSummary({
      deck: pdfDeck,
      slideWarnings: [
        {
          slideIndex: 0,
          code: 'MEDIA_PDF_ERROR',
          message: 'PDF 图片无法显示：demo.pdf（损坏）',
        },
        {
          slideIndex: 1,
          code: 'MEDIA_PDF_MISSING',
          message: '找不到本地 PDF 文件：missing.pdf',
        },
        {
          slideIndex: 1,
          code: 'MEDIA_PDF_REMOTE_UNSUPPORTED',
          message: 'PDF 仅支持本地文件，未加载远程 PDF：https://example.com/remote.pdf',
        },
      ],
      assetCount: 1,
      remoteReferences: [],
      cachedImages: new Map(),
      pdfAssets: [
        {
          path: 'demo.pdf',
          name: 'demo.pdf',
          pageCount: 3,
          status: 'failed',
          error: 'PDF 已损坏',
        },
      ],
    });
    expect(summary.localMissing).toBe(1);
    expect(summary.slides[0].errors.join(' ')).toContain('demo.pdf');
    expect(summary.slides[1].errors.join(' ')).toContain('remote.pdf');
    expect(summary.offlineStatus).toBe('error');
    expect(summary.pdfAssets).toEqual([
      expect.objectContaining({
        path: 'demo.pdf',
        pageCount: 3,
        status: 'failed',
      }),
    ]);
  });

  it('lists ready PDF page counts as information without making the deck non-offline-ready', () => {
    const pdfDeck = parseDeck('# PDF\n\n![multi](multi.pdf)\n');
    const summary = buildPreflightSummary({
      deck: pdfDeck,
      slideWarnings: [],
      assetCount: 1,
      remoteReferences: [],
      cachedImages: new Map(),
      pdfAssets: [
        {
          path: 'multi.pdf',
          name: 'multi.pdf',
          pageCount: 3,
          status: 'ready',
        },
      ],
    });
    expect(summary.offlineStatus).toBe('ready');
    expect(summary.pdfAssets).toHaveLength(1);
    expect(summary.pdfAssets[0].pageCount).toBe(3);
    expect(summary.slides[0].errors).toEqual([]);
  });
});

