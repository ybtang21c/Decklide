import {
  RemoteImageValidationError,
  validateRemoteImageBytes,
} from './imageValidation';
import {
  fileNameForRemoteImage,
  normalizeRemoteMediaUrl,
} from './url';
import {
  putRemoteResourceRecord,
  type RemoteResourceRecord,
} from './store';

export const REMOTE_IMAGE_MAX_BYTES = 50 * 1024 * 1024;
export const REMOTE_IMAGE_TIMEOUT_MS = 20_000;
export const REMOTE_IMAGE_CONCURRENCY = 4;

export type RemoteImageDownloadErrorCode =
  | 'invalid-url'
  | 'network'
  | 'http'
  | 'timeout'
  | 'too-large'
  | 'mime'
  | 'magic'
  | 'type-mismatch'
  | 'svg-unsafe'
  | 'hash'
  | 'write'
  | 'aborted';

export class RemoteImageDownloadError extends Error {
  readonly code: RemoteImageDownloadErrorCode;
  readonly status?: number;

  constructor(
    code: RemoteImageDownloadErrorCode,
    message: string,
    status?: number,
  ) {
    super(message);
    this.name = 'RemoteImageDownloadError';
    this.code = code;
    this.status = status;
  }
}

export interface FetchRemoteImageOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxBytes?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export interface FetchRemoteImageResult {
  url: string;
  record: RemoteResourceRecord;
}

export interface PrepareRemoteImagesOptions extends FetchRemoteImageOptions {
  concurrency?: number;
  onProgress?: (
    completed: number,
    total: number,
    result: RemoteImagePreparationResult,
  ) => void;
  writeRecord?: (record: RemoteResourceRecord) => Promise<void>;
}

export interface RemoteImagePreparationResult {
  url: string;
  ok: boolean;
  record?: RemoteResourceRecord;
  code?: RemoteImageDownloadErrorCode;
  error?: string;
}

export interface PrepareRemoteImagesResult {
  items: RemoteImagePreparationResult[];
  cancelled: boolean;
  total: number;
}

function mappingValidationError(
  error: RemoteImageValidationError,
): RemoteImageDownloadError {
  const code: RemoteImageDownloadErrorCode =
    error.code === 'mime-missing' || error.code === 'mime-unsupported'
      ? 'mime'
      : error.code === 'magic-invalid'
        ? 'magic'
        : error.code === 'type-mismatch'
          ? 'type-mismatch'
          : 'svg-unsafe';
  return new RemoteImageDownloadError(code, error.message);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (
    typeof crypto === 'undefined' ||
    !crypto.subtle ||
    typeof crypto.subtle.digest !== 'function'
  ) {
    throw new RemoteImageDownloadError(
      'hash',
      '当前环境不支持 SHA-256（需要安全上下文）',
    );
  }
  return crypto.subtle.digest('SHA-256', toArrayBuffer(bytes)).then((digest) => {
    let hex = '';
    for (const value of new Uint8Array(digest)) {
      hex += value.toString(16).padStart(2, '0');
    }
    return hex;
  });
}

async function readLimitedResponse(
  response: Response,
  maxBytes: number,
  controller: AbortController,
): Promise<Uint8Array> {
  const lengthHeader = response.headers.get('content-length');
  if (lengthHeader) {
    const length = Number(lengthHeader);
    if (Number.isFinite(length) && length > maxBytes) {
      throw new RemoteImageDownloadError(
        'too-large',
        `图片超过 50 MB 上限（响应声明 ${length} 字节）`,
      );
    }
  }

  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw new RemoteImageDownloadError('too-large', '图片超过 50 MB 上限');
    }
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new RemoteImageDownloadError('too-large', '图片超过 50 MB 上限');
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof RemoteImageDownloadError) throw error;
    controller.abort();
    throw error;
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function fetchRemoteImage(
  sourceUrl: string,
  options: FetchRemoteImageOptions = {},
): Promise<FetchRemoteImageResult> {
  const url = normalizeRemoteMediaUrl(sourceUrl);
  if (!url) {
    throw new RemoteImageDownloadError('invalid-url', `无效的远程图片 URL：${sourceUrl}`);
  }
  const maxBytes = options.maxBytes ?? REMOTE_IMAGE_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? REMOTE_IMAGE_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const externalSignal = options.signal;

  if (externalSignal?.aborted) {
    throw new RemoteImageDownloadError('aborted', '离线准备已取消');
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = (): void => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
    } catch (error) {
      if (externalSignal?.aborted) {
        throw new RemoteImageDownloadError('aborted', '离线准备已取消');
      }
      if (timedOut) {
        throw new RemoteImageDownloadError(
          'timeout',
          '下载远程图片超时（20 秒）',
        );
      }
      throw new RemoteImageDownloadError(
        'network',
        '无法下载远程图片：可能被 CORS、网络或链接权限阻止',
      );
    }

    if (!response.ok) {
      throw new RemoteImageDownloadError(
        'http',
        `服务器返回 HTTP ${response.status}，图片下载失败`,
        response.status,
      );
    }

    let bytes: Uint8Array;
    try {
      bytes = await readLimitedResponse(response, maxBytes, controller);
    } catch (error) {
      if (externalSignal?.aborted) {
        throw new RemoteImageDownloadError('aborted', '离线准备已取消');
      }
      if (timedOut) {
        throw new RemoteImageDownloadError(
          'timeout',
          '下载远程图片超时（20 秒）',
        );
      }
      throw error;
    }

    const contentType = response.headers.get('content-type') ?? '';
    let validated;
    try {
      validated = validateRemoteImageBytes(bytes, contentType);
    } catch (error) {
      if (error instanceof RemoteImageValidationError) {
        throw mappingValidationError(error);
      }
      throw error;
    }

    const sha256 = await sha256Hex(bytes);
    const record: RemoteResourceRecord = {
      url,
      fileName: fileNameForRemoteImage(url, validated.extension),
      contentType: validated.mime,
      size: bytes.byteLength,
      sha256,
      fetchedAt: now(),
      blob: new Blob([toArrayBuffer(bytes)], { type: validated.mime }),
    };
    return { url, record };
  } catch (error) {
    if (error instanceof RemoteImageDownloadError) throw error;
    if (externalSignal?.aborted) {
      throw new RemoteImageDownloadError('aborted', '离线准备已取消');
    }
    if (timedOut) {
      throw new RemoteImageDownloadError('timeout', '下载远程图片超时（20 秒）');
    }
    throw new RemoteImageDownloadError(
      'network',
      `下载远程图片失败：${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

function errorToMessage(error: unknown): {
  code: RemoteImageDownloadErrorCode;
  error: string;
} {
  if (error instanceof RemoteImageDownloadError) {
    return { code: error.code, error: error.message };
  }
  return {
    code: 'network',
    error: error instanceof Error ? error.message : String(error),
  };
}

export async function prepareRemoteImages(
  sourceUrls: string[],
  options: PrepareRemoteImagesOptions = {},
): Promise<PrepareRemoteImagesResult> {
  const urls = Array.from(
    new Set(
      sourceUrls
        .map((url) => normalizeRemoteMediaUrl(url))
        .filter((url): url is string => Boolean(url)),
    ),
  );
  const concurrency = Math.max(
    1,
    Math.min(options.concurrency ?? REMOTE_IMAGE_CONCURRENCY, urls.length || 1),
  );
  const writeRecord = options.writeRecord ?? putRemoteResourceRecord;
  const cancelled = (): boolean => Boolean(options.signal?.aborted);
  const items: RemoteImagePreparationResult[] = [];
  let completed = 0;
  let next = 0;

  const processOne = async (url: string): Promise<RemoteImagePreparationResult> => {
    if (cancelled()) {
      return { url, ok: false, code: 'aborted', error: '离线准备已取消' };
    }
    try {
      const fetched = await fetchRemoteImage(url, options);
      if (cancelled()) {
        return { url, ok: false, code: 'aborted', error: '离线准备已取消' };
      }
      try {
        await writeRecord(fetched.record);
      } catch (error) {
        throw new RemoteImageDownloadError(
          'write',
          `写入应用本地资源库失败：${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return { url, ok: true, record: fetched.record };
    } catch (error) {
      const described = errorToMessage(error);
      return { url, ok: false, code: described.code, error: described.error };
    }
  };

  const worker = async (): Promise<void> => {
    while (!cancelled()) {
      const index = next;
      next += 1;
      if (index >= urls.length) return;
      const result = await processOne(urls[index]);
      items.push(result);
      completed += 1;
      options.onProgress?.(completed, urls.length, result);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  items.sort((a, b) => {
    const aIndex = urls.indexOf(a.url);
    const bIndex = urls.indexOf(b.url);
    return aIndex - bIndex;
  });
  return { items, cancelled: cancelled(), total: urls.length };
}
