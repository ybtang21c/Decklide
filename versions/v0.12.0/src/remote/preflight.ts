import type { Deck } from '../deck/types';
import type { SlideRenderWarning } from '../deck/analysis';
import { dedupeWarnings } from '../deck/analysis';
import type {
  OfflineReadiness,
  OfflineSlideReport,
  PreflightPdfReport,
  PreflightSummary,
  RemoteResourceReport,
  RemoteResourceStatus,
} from '../types/viewer';
import type { RemoteMediaReference } from './references';

export interface CachedRemoteMetadata {
  size: number;
  fetchedAt: number;
}

export interface PreflightBuildInput {
  deck: Deck;
  slideWarnings: SlideRenderWarning[];
  assetCount: number;
  remoteReferences: RemoteMediaReference[];
  cachedImages: ReadonlyMap<string, CachedRemoteMetadata>;
  failures?: ReadonlyMap<string, string>;
  cacheError?: string | null;
  /** Referenced local PDF image assets, including render failures. */
  pdfAssets?: PreflightPdfReport[];
  now?: number;
}

function imageStatus(
  url: string,
  cachedImages: ReadonlyMap<string, CachedRemoteMetadata>,
  failures: ReadonlyMap<string, string>,
): { status: RemoteResourceStatus; error?: string; size?: number; fetchedAt?: number } {
  const cached = cachedImages.get(url);
  const failure = failures.get(url);
  if (cached) {
    return {
      status: 'cached',
      size: cached.size,
      fetchedAt: cached.fetchedAt,
      ...(failure ? { error: failure } : {}),
    };
  }
  if (failure) return { status: 'failed', error: failure };
  return { status: 'needs-network' };
}

function slideStatus(
  missingLocal: string[],
  errors: string[],
  remoteImages: Array<{ status: RemoteResourceStatus }>,
  remoteVideos: number,
  cacheError: boolean,
): OfflineReadiness {
  if (missingLocal.length > 0 || errors.length > 0 || cacheError) return 'error';
  if (
    remoteVideos > 0 ||
    remoteImages.some((image) => image.status !== 'cached')
  ) {
    return 'needs-network';
  }
  return 'ready';
}

/**
 * Derive the P0 offline preflight from rendered warnings, remote references
 * and the validated local resource library. This function is synchronous and
 * never accesses the network.
 */
export function buildPreflightSummary(input: PreflightBuildInput): PreflightSummary {
  const {
    deck,
    slideWarnings,
    assetCount,
    remoteReferences,
    cachedImages,
    failures = new Map(),
    cacheError = null,
    pdfAssets = [],
  } = input;
  const allWarnings = dedupeWarnings([...deck.warnings, ...slideWarnings]);
  let localMissing = 0;
  let otherWarnings = 0;
  for (const warning of allWarnings) {
    if (warning.code === 'MEDIA_MISSING' || warning.code === 'MEDIA_PDF_MISSING') {
      localMissing += 1;
    }
    else if (
      warning.code === 'MEDIA_REMOTE_BLOCKED' ||
      warning.code === 'MEDIA_REMOTE_VIDEO_UNSUPPORTED'
    ) {
      // Remote reference status is derived from the reference inventory and
      // the local library so cached images do not look like network failures.
    } else {
      otherWarnings += 1;
    }
  }

  const sourceWarningBySlide = new Map<number, SlideRenderWarning[]>();
  for (const warning of slideWarnings) {
    if (warning.slideIndex === undefined) continue;
    const insertAt = sourceWarningBySlide.get(warning.slideIndex);
    if (insertAt) insertAt.push(warning);
    else sourceWarningBySlide.set(warning.slideIndex, [warning]);
  }

  const remoteResources: RemoteResourceReport[] = remoteReferences.map((reference) => {
    if (reference.kind === 'video') {
      return {
        url: reference.url,
        kind: 'video',
        slides: [...reference.slides],
        status: 'needs-network',
        error: '远程视频暂不支持离线缓存，需要网络或改为本地视频',
      };
    }
    const status = imageStatus(reference.url, cachedImages, failures);
    return {
      url: reference.url,
      kind: 'image',
      slides: [...reference.slides],
      ...status,
    };
  });

  const htmlSlides: OfflineSlideReport[] = deck.slides.map((slide) => {
    const warnings = sourceWarningBySlide.get(slide.index) ?? [];
    const missingLocal = warnings
      .filter(
        (warning) =>
          warning.code === 'MEDIA_MISSING' || warning.code === 'MEDIA_PDF_MISSING',
      )
      .map((warning) => warning.message);
    const errors = warnings
      .filter(
        (warning) =>
          warning.code === 'MEDIA_PATH_UNSUPPORTED' ||
          warning.code === 'MEDIA_VIDEO_FORMAT_UNSUPPORTED' ||
          warning.code === 'MEDIA_PDF_ERROR' ||
          warning.code === 'MEDIA_PDF_REMOTE_UNSUPPORTED' ||
          warning.code === 'ANALYSIS_ERROR' ||
          (warning.code === 'HTML_TAG_BLOCKED' &&
            /<(?:iframe|object|embed)\b/i.test(warning.message)),
      )
      .map((warning) => warning.message);
    const remoteImages = remoteResources
      .filter(
        (resource) =>
          resource.kind === 'image' && resource.slides.includes(slide.index),
      )
      .map((resource) => ({
        url: resource.url,
        status: resource.status,
        ...(resource.error ? { error: resource.error } : {}),
      }));
    const remoteVideos = remoteResources.filter(
      (resource) =>
        resource.kind === 'video' && resource.slides.includes(slide.index),
    ).length;
    const cacheErrorOnSlide = Boolean(
      cacheError && remoteImages.length > 0,
    );
    return {
      slideIndex: slide.index,
      title: slide.title?.trim() || `第 ${slide.index + 1} 页`,
      hidden: slide.hidden,
      status: slideStatus(
        missingLocal,
        errors,
        remoteImages,
        remoteVideos,
        cacheErrorOnSlide,
      ),
      missingLocal,
      remoteImages,
      remoteVideos,
      errors: cacheErrorOnSlide
        ? [...errors, `应用本地资源库不可用：${cacheError}`]
        : errors,
    };
  });

  const imageResources = remoteResources.filter(
    (resource) => resource.kind === 'image',
  );
  const remoteImagesTotal = imageResources.length;
  const remoteImagesCached = imageResources.filter(
    (resource) => resource.status === 'cached',
  ).length;
  const remoteImagesFailed = imageResources.filter(
    (resource) => resource.status === 'failed',
  ).length;
  const remoteImages = imageResources.filter(
    (resource) => resource.status !== 'cached',
  ).length;
  const remoteVideos = remoteResources.filter(
    (resource) => resource.kind === 'video',
  ).length;
  const hasCacheErrorWithRemotes = Boolean(cacheError) && remoteImagesTotal > 0;
  const pdfFailed = pdfAssets.some((asset) => asset.status !== 'ready');
  const offlineStatus: OfflineReadiness = hasCacheErrorWithRemotes
    ? 'error'
    : htmlSlides.some((slide) => slide.status === 'error') ||
        localMissing > 0 ||
        pdfFailed
      ? 'error'
      : remoteImages > 0 ||
          remoteVideos > 0 ||
          htmlSlides.some((slide) => slide.status === 'needs-network')
        ? 'needs-network'
        : 'ready';

  return {
    localMissing,
    remoteImages,
    remoteVideos,
    otherWarnings,
    assets: assetCount,
    remoteImagesTotal,
    remoteImagesCached,
    remoteImagesFailed,
    remoteCacheBytes: Array.from(cachedImages.values()).reduce(
      (total, item) => total + item.size,
      0,
    ),
    remoteCacheError: cacheError,
    offlineStatus,
    remoteResources,
    slides: htmlSlides,
    pdfAssets,
    checkedAt: input.now ?? Date.now(),
  };
}
