import { describe, expect, it } from 'vitest';
import {
  RemoteImageValidationError,
  detectRemoteImageKind,
  validateRemoteImageBytes,
} from './imageValidation';

const enc = new TextEncoder();

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

describe('remote image MIME and magic validation', () => {
  it('detects supported signatures', () => {
    expect(detectRemoteImageKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('png');
    expect(detectRemoteImageKind(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(detectRemoteImageKind(enc.encode('GIF89a...'))).toBe('gif');
    expect(detectRemoteImageKind(enc.encode('RIFF0000WEBP...'))).toBe('webp');
    expect(detectRemoteImageKind(enc.encode('0000ftypavif....'))).toBe('avif');
    expect(detectRemoteImageKind(enc.encode('BM....'))).toBe('bmp');
    expect(detectRemoteImageKind(bytes(0, 0, 1, 0))).toBe('ico');
    expect(detectRemoteImageKind(enc.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('svg');
  });

  it('validates matching MIME types and returns canonical metadata', () => {
    expect(
      validateRemoteImageBytes(
        bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
        'image/png; charset=binary',
      ),
    ).toEqual({ kind: 'png', mime: 'image/png', extension: 'png' });
    expect(
      validateRemoteImageBytes(enc.encode('GIF87a...'), 'image/gif'),
    ).toEqual({ kind: 'gif', mime: 'image/gif', extension: 'gif' });
    expect(
      validateRemoteImageBytes(enc.encode('<svg></svg>'), 'image/svg+xml'),
    ).toEqual({ kind: 'svg', mime: 'image/svg+xml', extension: 'svg' });
  });

  it('rejects missing/unsupported MIME, non-images, and mismatches', () => {
    expect(() => validateRemoteImageBytes(bytes(1, 2, 3), '')).toThrowError(
      RemoteImageValidationError,
    );
    expect(() => validateRemoteImageBytes(bytes(1, 2, 3), 'text/plain')).toThrowError(
      /不是受支持图片/,
    );
    expect(() => validateRemoteImageBytes(enc.encode('not an image'), 'image/png')).toThrowError(
      /图片魔数校验失败/,
    );
    expect(() =>
      validateRemoteImageBytes(bytes(0xff, 0xd8, 0xff, 0), 'image/png'),
    ).toThrowError(/不一致/);
  });

  it('rejects unsafe SVG content', () => {
    expect(() =>
      validateRemoteImageBytes(
        enc.encode('<svg><script>alert(1)</script></svg>'),
        'image/svg+xml',
      ),
    ).toThrowError(/脚本/);
    expect(() =>
      validateRemoteImageBytes(
        enc.encode('<svg><image href="https://example.com/x.png"/></svg>'),
        'image/svg+xml',
      ),
    ).toThrowError(/外部资源/);
  });
});
