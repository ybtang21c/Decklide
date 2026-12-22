/**
 * Validation for bytes fetched by the FR-16 offline-preparation pipeline.
 * A remote image must have a supported declared MIME type and matching image
 * signature before it can enter the local resource library.
 */

export type RemoteImageKind =
  | 'png'
  | 'jpeg'
  | 'gif'
  | 'webp'
  | 'avif'
  | 'bmp'
  | 'ico'
  | 'svg';

export interface ValidatedRemoteImage {
  kind: RemoteImageKind;
  mime: string;
  extension: string;
}

export type RemoteImageValidationCode =
  | 'mime-missing'
  | 'mime-unsupported'
  | 'magic-invalid'
  | 'type-mismatch'
  | 'svg-unsafe';

export class RemoteImageValidationError extends Error {
  readonly code: RemoteImageValidationCode;

  constructor(code: RemoteImageValidationCode, message: string) {
    super(message);
    this.name = 'RemoteImageValidationError';
    this.code = code;
  }
}

const MIME_BY_KIND: Record<RemoteImageKind, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
};

const EXTENSION_BY_KIND: Record<RemoteImageKind, string> = {
  png: 'png',
  jpeg: 'jpg',
  gif: 'gif',
  webp: 'webp',
  avif: 'avif',
  bmp: 'bmp',
  ico: 'ico',
  svg: 'svg',
};

const KINDS_BY_MIME: Record<string, RemoteImageKind[]> = {
  'image/png': ['png'],
  'image/x-png': ['png'],
  'image/jpeg': ['jpeg'],
  'image/jpg': ['jpeg'],
  'image/pjpeg': ['jpeg'],
  'image/gif': ['gif'],
  'image/webp': ['webp'],
  'image/avif': ['avif'],
  'image/bmp': ['bmp'],
  'image/x-ms-bmp': ['bmp'],
  'image/x-icon': ['ico'],
  'image/vnd.microsoft.icon': ['ico'],
  'image/svg+xml': ['svg'],
};

function baseMime(contentType: string): string {
  return contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  let value = '';
  const end = Math.min(bytes.length, offset + length);
  for (let index = offset; index < end; index += 1) {
    value += String.fromCharCode(bytes[index] ?? 0);
  }
  return value;
}

function startsWith(bytes: Uint8Array, values: readonly number[]): boolean {
  if (bytes.length < values.length) return false;
  return values.every((value, index) => bytes[index] === value);
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  const head = bytes.subarray(0, Math.min(bytes.length, 128 * 1024));
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: false }).decode(head);
  } catch {
    return false;
  }
  text = text.replace(/^\uFEFF/, '').trimStart();
  if (!text.startsWith('<')) return false;
  let previous = '';
  while (text !== previous) {
    previous = text;
    text = text
      .replace(/^<\?xml[\s\S]*?\?>\s*/i, '')
      .replace(/^<!--[\s\S]*?-->\s*/i, '')
      .replace(/^<!DOCTYPE[\s\S]*?>\s*/i, '')
      .trimStart();
  }
  return /^<svg(?:\s|>)/i.test(text);
}

function svgSafetyError(bytes: Uint8Array): string | null {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '无法解码 SVG 文本';
  }
  if (/<script\b/i.test(text)) return 'SVG 包含脚本，不能作为离线图片缓存';
  if (/<foreignObject\b/i.test(text)) return 'SVG 包含 foreignObject，不能作为离线图片缓存';
  if (/\son[a-z]+\s*=/i.test(text)) return 'SVG 包含事件处理属性，不能作为离线图片缓存';
  if (
    /\b(?:xlink:)?href\s*=\s*["']\s*(?:https?:)?\/\//i.test(text) ||
    /\burl\(\s*["']?\s*(?:https?:)?\/\//i.test(text)
  ) {
    return 'SVG 引用外部资源，不能作为离线图片缓存';
  }
  if (/<(?:iframe|object|embed)\b/i.test(text)) {
    return 'SVG 包含不支持的嵌入元素，不能作为离线图片缓存';
  }
  if (/javascript\s*:/i.test(text)) {
    return 'SVG 包含可执行协议，不能作为离线图片缓存';
  }
  return null;
}

export function detectRemoteImageKind(bytes: Uint8Array): RemoteImageKind | null {
  if (looksLikeSvg(bytes)) return 'svg';
  if (
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return 'png';
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') {
    return 'gif';
  }
  if (
    ascii(bytes, 0, 4) === 'RIFF' &&
    ascii(bytes, 8, 4) === 'WEBP'
  ) {
    return 'webp';
  }
  if (
    bytes.length >= 12 &&
    ascii(bytes, 4, 4) === 'ftyp' &&
    (() => {
      const limit = Math.min(bytes.length, 64);
      for (let offset = 8; offset + 4 <= limit; offset += 4) {
        const brand = ascii(bytes, offset, 4);
        if (brand === 'avif' || brand === 'avis') return true;
      }
      return false;
    })()
  ) {
    return 'avif';
  }
  if (ascii(bytes, 0, 2) === 'BM') return 'bmp';
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return 'ico';
  return null;
}

export function validateRemoteImageBytes(
  bytes: Uint8Array,
  contentType: string,
): ValidatedRemoteImage {
  const declaredMime = baseMime(contentType);
  if (!declaredMime) {
    throw new RemoteImageValidationError(
      'mime-missing',
      '远程图片缺少 Content-Type，无法确认图片类型',
    );
  }
  const declaredKinds = KINDS_BY_MIME[declaredMime];
  if (!declaredKinds) {
    throw new RemoteImageValidationError(
      'mime-unsupported',
      `响应 MIME 不是受支持图片：${declaredMime}`,
    );
  }
  const detected = detectRemoteImageKind(bytes);
  if (!detected) {
    throw new RemoteImageValidationError(
      'magic-invalid',
      '下载内容不是受支持的图片（图片魔数校验失败）',
    );
  }
  if (!declaredKinds.includes(detected)) {
    throw new RemoteImageValidationError(
      'type-mismatch',
      `响应 MIME（${declaredMime}）与图片内容（${detected}）不一致`,
    );
  }
  if (detected === 'svg') {
    const unsafe = svgSafetyError(bytes);
    if (unsafe) {
      throw new RemoteImageValidationError('svg-unsafe', unsafe);
    }
  }
  return {
    kind: detected,
    mime: MIME_BY_KIND[detected],
    extension: EXTENSION_BY_KIND[detected],
  };
}

export function canonicalMimeForRemoteImage(kind: RemoteImageKind): string {
  return MIME_BY_KIND[kind];
}

export function canonicalExtensionForRemoteImage(kind: RemoteImageKind): string {
  return EXTENSION_BY_KIND[kind];
}
