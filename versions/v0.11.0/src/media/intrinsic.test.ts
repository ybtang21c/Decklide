import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseImageIntrinsicInfo,
  readImageIntrinsicInfo,
} from './intrinsic';

function fixture(name: string): Uint8Array {
  return new Uint8Array(
    readFileSync(resolve(process.cwd(), 'tests/fixtures/media-percent/assets', name)),
  );
}

describe('Deckset intrinsic image sizing metadata', () => {
  it('uses PNG resolution metadata for the 100% logical size', () => {
    const info = parseImageIntrinsicInfo(fixture('high-dpi.png'));
    expect(info).toBeDefined();
    // PNG pHYs stores integer pixels-per-metre, so 150 DPI is represented
    // by 5906 ppm (≈149.99 DPI); the resulting point size is very close to
    // 508×845 at exactly 150 DPI.
    expect(info?.width).toBeCloseTo((508 * 72) / 150, 0);
    expect(info?.height).toBeCloseTo((845 * 72) / 150, 0);
  });

  it('uses the 72 DPI default for a 72 DPI PNG', () => {
    const info = parseImageIntrinsicInfo(fixture('low-dpi.png'));
    expect(info?.width).toBeCloseTo(400, 0);
    expect(info?.height).toBeCloseTo(300, 0);
  });

  it('reads JPEG JFIF density metadata', () => {
    const info = parseImageIntrinsicInfo(fixture('high-dpi.jpg'));
    expect(info?.width).toBeCloseTo((508 * 72) / 150, 0);
    expect(info?.height).toBeCloseTo((845 * 72) / 150, 6);
  });

  it('reads the same metadata through the async Blob entry point', async () => {
    const bytes = fixture('high-dpi.png');
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const info = await readImageIntrinsicInfo(new Blob([arrayBuffer]));
    expect(info?.width).toBeCloseTo((508 * 72) / 150, 0);
  });

  it('reads SVG width/height, viewBox and physical units', () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"></svg>',
    );
    expect(parseImageIntrinsicInfo(svg)).toEqual({ width: 640, height: 360 });

    const physical = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="2in" height="1in"></svg>',
    );
    expect(parseImageIntrinsicInfo(physical)).toEqual({ width: 192, height: 96 });

    const viewBoxOnly = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="50%" height="50%" viewBox="0 0 320 180"></svg>',
    );
    expect(parseImageIntrinsicInfo(viewBoxOnly)).toEqual({ width: 320, height: 180 });
  });

  it('returns undefined for unsupported or non-image bytes', () => {
    expect(parseImageIntrinsicInfo(new Uint8Array([1, 2, 3, 4]))).toBeUndefined();
    expect(parseImageIntrinsicInfo(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]))).toBeUndefined();
  });
});
