import { describe, expect, it } from 'vitest';
import {
  ASPECT_RATIO_BASE_WIDTH,
  COMMON_ASPECT_RATIOS,
  getAspectRatioDimensions,
  normalizeAspectRatio,
} from './types';

describe('source aspect-ratio values', () => {
  it('accepts the common fixed ratios including 3:4', () => {
    for (const ratio of COMMON_ASPECT_RATIOS) {
      expect(normalizeAspectRatio(ratio)).toBe(ratio);
    }
    expect(normalizeAspectRatio('3:4')).toBe('3:4');
  });

  it('keeps source terms for equivalent positive integer ratios', () => {
    expect(normalizeAspectRatio('32:18')).toBe('32:18');
    expect(normalizeAspectRatio('021:009')).toBe('21:9');
    expect(normalizeAspectRatio('9:16')).toBe('9:16');
    expect(normalizeAspectRatio('21:9')).toBe('21:9');
  });

  it('accepts both inclusive 1:4–4:1 boundaries', () => {
    expect(normalizeAspectRatio('1:4')).toBe('1:4');
    expect(normalizeAspectRatio('4:1')).toBe('4:1');
    expect(normalizeAspectRatio('100:400')).toBe('100:400');
  });

  it('rejects decimals, malformed separators and out-of-range ratios', () => {
    for (const value of [
      '',
      '0:1',
      '1:0',
      '-1:4',
      '16.5:9',
      '16/9',
      '16 : 9',
      '16:9px',
      '16:9:1',
      '1:5',
      '5:1',
      '9:1',
      'abc',
    ]) {
      expect(normalizeAspectRatio(value)).toBeNull();
    }
  });
});

describe('aspect-ratio dimensions', () => {
  it('keeps the existing five logical canvases unchanged', () => {
    expect(getAspectRatioDimensions('16:9')).toEqual({ width: 1280, height: 720 });
    expect(getAspectRatioDimensions('16:10')).toEqual({ width: 1280, height: 800 });
    expect(getAspectRatioDimensions('4:3')).toEqual({ width: 1280, height: 960 });
    expect(getAspectRatioDimensions('1:1')).toEqual({ width: 1280, height: 1280 });
    expect(getAspectRatioDimensions('4:5')).toEqual({ width: 1280, height: 1600 });
  });

  it('computes fractional heights for new and custom ratios', () => {
    const portrait = getAspectRatioDimensions('3:4');
    expect(portrait.width).toBe(ASPECT_RATIO_BASE_WIDTH);
    expect(portrait.height).toBeCloseTo(1706.6666666667, 8);

    const cinema = getAspectRatioDimensions('21:9');
    expect(cinema.height).toBeCloseTo(548.5714285714, 8);

    const narrow = getAspectRatioDimensions('1:4');
    expect(narrow.height).toBe(5120);
  });

  it('handles long positive integer ratios without numeric overflow', () => {
    const huge = '100000000000000000000:25000000000000000000';
    expect(normalizeAspectRatio(huge)).toBe(huge);
    expect(getAspectRatioDimensions(huge)).toEqual({ width: 1280, height: 320 });
  });

  it('falls back to 16:9 for a value that did not pass normalization', () => {
    expect(getAspectRatioDimensions('9:1')).toEqual({ width: 1280, height: 720 });
  });
});
