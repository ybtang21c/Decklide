import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from 'pdfjs-dist';
import type { MediaIntrinsicInfo } from '../media/intrinsic';
import type { PdfAssetInfo, PdfErrorCode, PdfErrorInfo } from './types';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_PDF_PAGES = 2000;
export const MAX_PDF_PAGE_SIDE_PT = 14_400;
/**
 * 4096 px covers 4K displays and roughly 300 dpi print output for the 1280x720
 * slide coordinate system. On larger/high-DPR displays the target grows up to
 * a bounded maximum, so the same first page is never a fixed-size thumbnail.
 */
export const MIN_PDF_RENDER_LONG_EDGE = 4096;
export const MAX_PDF_RENDER_LONG_EDGE = 6144;
export const MAX_PDF_RENDER_PIXELS = 24_000_000;
export const MAX_PDF_EMBEDDED_IMAGE_PIXELS = 40_000_000;
export const MAX_PDF_CONCURRENCY = 2;
export const PDF_RENDER_TIMEOUT_MS = 20_000;

export interface PdfRenderSuccess {
  blob: Blob;
  mediaInfo: MediaIntrinsicInfo;
  pdf: PdfAssetInfo;
}

export class PdfRenderError extends Error {
  readonly code: PdfErrorCode;
  readonly pageCount?: number;

  constructor(info: PdfErrorInfo) {
    super(info.message);
    this.name = 'PdfRenderError';
    this.code = info.code;
    this.pageCount = info.pageCount;
  }
}

type PdfJsModule = typeof import('pdfjs-dist');

let pdfjsPromise: Promise<PdfJsModule> | null = null;
let runningPdfJobs = 0;
const pendingPdfJobs: Array<() => void> = [];

function acquirePdfSlot(): Promise<() => void> {
  return new Promise((resolve) => {
    const grant = (): void => {
      runningPdfJobs += 1;
      let released = false;
      resolve(() => {
        if (released) return;
        released = true;
        runningPdfJobs -= 1;
        const next = pendingPdfJobs.shift();
        if (next) next();
      });
    };
    if (runningPdfJobs < MAX_PDF_CONCURRENCY) grant();
    else pendingPdfJobs.push(grant);
  });
}

async function loadPdfjs(): Promise<PdfJsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist')
      .then((module) => {
        module.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        return module;
      })
      .catch((error: unknown) => {
        pdfjsPromise = null;
        throw error;
      });
  }
  return pdfjsPromise;
}

function resourceBaseUrl(): string {
  const base =
    typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : 'http://127.0.0.1/';
  const viteBase = (import.meta.env.BASE_URL || '/') as string;
  return new URL(`${viteBase}pdfjs/`, base).href;
}

function failure(
  code: PdfErrorCode,
  message: string,
  pageCount?: number,
): PdfRenderError {
  return new PdfRenderError({ code, message, pageCount });
}

function errorName(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('name' in error)) {
    return undefined;
  }
  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' ? name : undefined;
}

function classifyDocumentError(error: unknown, pageCount?: number): PdfRenderError {
  const name = errorName(error);
  if (name === 'PasswordException') {
    return failure(
      'PDF_PASSWORD',
      'PDF 已加密或需要密码，本版本不提供密码输入。',
      pageCount,
    );
  }
  if (name === 'InvalidPDFException' || name === 'FormatError') {
    return failure(
      'PDF_INVALID',
      'PDF 已损坏或格式不受支持，无法显示第一页。',
      pageCount,
    );
  }
  if (name === 'AbortException' || name === 'ResponseException') {
    return failure('PDF_READ_FAILED', '无法读取 PDF 文件。', pageCount);
  }
  return failure(
    'PDF_RENDER_FAILED',
    'PDF 第一页渲染失败；文件可能包含不受支持的内容。',
    pageCount,
  );
}

function renderTargetLongEdge(): number {
  if (typeof window === 'undefined') return MIN_PDF_RENDER_LONG_EDGE;
  const dpr = window.devicePixelRatio || 1;
  const screenEdge = Math.max(window.screen?.width ?? 0, window.screen?.height ?? 0) * dpr;
  const viewportEdge = Math.max(window.innerWidth || 0, window.innerHeight || 0) * dpr;
  return Math.min(
    MAX_PDF_RENDER_LONG_EDGE,
    Math.max(
      MIN_PDF_RENDER_LONG_EDGE,
      Math.ceil(Math.max(screenEdge, viewportEdge)),
    ),
  );
}

function normalizedRotation(rotation: number): number {
  const normalized = Math.round(rotation / 90) * 90;
  return ((normalized % 360) + 360) % 360;
}

function fitRenderScale(
  page: PDFPageProxy,
  widthPt: number,
  heightPt: number,
  pageCount: number,
  targetLongEdge: number,
): { scale: number; width: number; height: number } {
  if (
    !Number.isFinite(widthPt) ||
    !Number.isFinite(heightPt) ||
    widthPt <= 0 ||
    heightPt <= 0 ||
    widthPt > MAX_PDF_PAGE_SIDE_PT ||
    heightPt > MAX_PDF_PAGE_SIDE_PT
  ) {
    throw failure(
      'PDF_PAGE_TOO_LARGE',
      'PDF 第一页尺寸超出可渲染上限，无法显示。',
      pageCount,
    );
  }
  let scale = Math.min(
    targetLongEdge / Math.max(widthPt, heightPt),
    Math.sqrt(MAX_PDF_RENDER_PIXELS / (widthPt * heightPt)),
  );
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const viewport = page.getViewport({ scale });
    const width = Math.max(1, Math.ceil(viewport.width));
    const height = Math.max(1, Math.ceil(viewport.height));
    if (
      width <= MAX_PDF_RENDER_LONG_EDGE &&
      height <= MAX_PDF_RENDER_LONG_EDGE &&
      width * height <= MAX_PDF_RENDER_PIXELS
    ) {
      return { scale, width, height };
    }
    scale *= 0.98;
  }
  throw failure(
    'PDF_PAGE_TOO_LARGE',
    'PDF 第一页渲染像素规模超出上限，无法显示。',
    pageCount,
  );
}

async function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PDF canvas could not be encoded.'));
      }, 'image/png');
    } catch (error) {
      reject(error);
    }
  });
}

async function renderWithinSlot(file: File): Promise<PdfRenderSuccess> {
  let data: Uint8Array;
  try {
    data = new Uint8Array(await file.arrayBuffer());
  } catch {
    throw failure('PDF_READ_FAILED', '无法读取 PDF 文件。');
  }
  if (data.byteLength > MAX_PDF_FILE_BYTES) {
    throw failure(
      'PDF_FILE_TOO_LARGE',
      `PDF 文件超过 ${Math.round(MAX_PDF_FILE_BYTES / (1024 * 1024))} MB 上限，未渲染。`,
    );
  }

  let pdfjs: PdfJsModule;
  try {
    pdfjs = await loadPdfjs();
  } catch {
    throw failure('PDF_RENDER_FAILED', 'PDF 渲染器加载失败，无法显示 PDF。');
  }

  let loadingTask: PDFDocumentLoadingTask | null = null;
  let documentProxy: PDFDocumentProxy | null = null;
  let page: PDFPageProxy | null = null;
  let renderTask: RenderTask | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let timedOut = false;
  let pageCount: number | undefined;
  const timer = window.setTimeout(() => {
    timedOut = true;
    if (renderTask) {
      try {
        renderTask.cancel();
      } catch {
        // The task may already have finished.
      }
    }
    try {
      if (loadingTask) void loadingTask.destroy();
    } catch {
      // Cleanup is best-effort after a timeout.
    }
  }, PDF_RENDER_TIMEOUT_MS);

  try {
    const resources = resourceBaseUrl();
    loadingTask = pdfjs.getDocument({
      data,
      cMapUrl: `${resources}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${resources}standard_fonts/`,
      iccUrl: `${resources}iccs/`,
      useSystemFonts: false,
      useWasm: false,
      useWorkerFetch: false,
      disableAutoFetch: true,
      disableStream: true,
      enableXfa: false,
      maxImageSize: MAX_PDF_EMBEDDED_IMAGE_PIXELS,
      stopAtErrors: false,
      verbosity: 0,
    });
    documentProxy = await loadingTask.promise;
    if (timedOut) {
      throw failure('PDF_TIMEOUT', 'PDF 第一页渲染超时（超过 20 秒）。');
    }
    pageCount = documentProxy.numPages;
    if (pageCount <= 0) {
      throw failure('PDF_NO_PAGES', 'PDF 中没有可显示的页面。', pageCount);
    }
    if (pageCount > MAX_PDF_PAGES) {
      throw failure(
        'PDF_TOO_MANY_PAGES',
        `PDF 页数为 ${pageCount}，超过 ${MAX_PDF_PAGES} 页上限，未渲染。`,
        pageCount,
      );
    }

    page = await documentProxy.getPage(1);
    const viewportAtOne = page.getViewport({ scale: 1 });
    const pageWidthPt = viewportAtOne.width;
    const pageHeightPt = viewportAtOne.height;
    const targetLongEdge = renderTargetLongEdge();
    const fitted = fitRenderScale(
      page,
      pageWidthPt,
      pageHeightPt,
      pageCount,
      targetLongEdge,
    );
    const viewport = page.getViewport({ scale: fitted.scale });
    canvas = document.createElement('canvas');
    canvas.width = fitted.width;
    canvas.height = fitted.height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw failure(
        'PDF_RENDER_FAILED',
        '无法创建 PDF 渲染画布。',
        pageCount,
      );
    }
    renderTask = page.render({
      canvas,
      viewport,
      intent: 'display',
      annotationMode: pdfjs.AnnotationMode.ENABLE,
      background: 'rgba(0, 0, 0, 0)',
    });
    await renderTask.promise;
    if (timedOut) {
      throw failure(
        'PDF_TIMEOUT',
        'PDF 第一页渲染超时（超过 20 秒）。',
        pageCount,
      );
    }
    const blob = await canvasToBlob(canvas);
    if (timedOut) {
      throw failure('PDF_TIMEOUT', 'PDF 第一页渲染超时（超过 20 秒）。');
    }
    return {
      blob,
      mediaInfo: { width: pageWidthPt, height: pageHeightPt },
      pdf: {
        pageCount,
        pageWidthPt,
        pageHeightPt,
        renderWidth: fitted.width,
        renderHeight: fitted.height,
        pageRotation: normalizedRotation(page.rotate),
      },
    };
  } catch (error) {
    if (error instanceof PdfRenderError) throw error;
    if (timedOut) {
      throw failure('PDF_TIMEOUT', 'PDF 第一页渲染超时（超过 20 秒）。', pageCount);
    }
    throw classifyDocumentError(error, pageCount);
  } finally {
    window.clearTimeout(timer);
    renderTask = null;
    try {
      page?.cleanup();
    } catch {
      // Ignore cleanup errors on an untrusted or cancelled document.
    }
    try {
      if (loadingTask) await loadingTask.destroy();
    } catch {
      // Ignore cleanup errors; rendering results have already been returned or rejected.
    }
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

/**
 * Render only the first page of a local PDF into a transparent PNG.
 * The returned dimensions are the visible page box at 72 dpi after rotation;
 * the PNG is produced at a high static resolution bounded by the documented
 * pixel/size limits. Rendering runs in a queue so many PDFs in one workspace do
 * not monopolize the browser.
 */
export async function renderPdfFirstPage(file: File): Promise<PdfRenderSuccess> {
  if (file.size > MAX_PDF_FILE_BYTES) {
    throw failure(
      'PDF_FILE_TOO_LARGE',
      `PDF 文件超过 ${Math.round(MAX_PDF_FILE_BYTES / (1024 * 1024))} MB 上限，未渲染。`,
    );
  }
  const release = await acquirePdfSlot();
  try {
    return await renderWithinSlot(file);
  } finally {
    release();
  }
}
