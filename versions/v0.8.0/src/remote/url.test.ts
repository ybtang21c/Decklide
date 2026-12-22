import { describe, expect, it } from 'vitest';
import {
  fileNameForRemoteImage,
  isRemoteMediaSource,
  normalizeRemoteMediaUrl,
  remoteHostsForUrls,
} from './url';

describe('remote URL normalization', () => {
  it('canonicalizes absolute HTTP(S) URLs and strips fragments', () => {
    expect(normalizeRemoteMediaUrl(' HTTPS://Example.COM:443/a.png?x=1#frag ')).toBe(
      'https://example.com/a.png?x=1',
    );
    expect(normalizeRemoteMediaUrl('http://example.com')).toBe('http://example.com/');
  });

  it('resolves protocol-relative URLs against the supplied base', () => {
    expect(normalizeRemoteMediaUrl('//cdn.example.com/a.png', 'https://deckup.test/')).toBe(
      'https://cdn.example.com/a.png',
    );
    expect(isRemoteMediaSource('//cdn.example.com/a.png')).toBe(true);
    expect(isRemoteMediaSource('assets/a.png')).toBe(false);
    expect(isRemoteMediaSource('blob:https://example.com/id')).toBe(false);
  });

  it('rejects unsupported schemes and malformed values', () => {
    expect(normalizeRemoteMediaUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeRemoteMediaUrl('data:image/png;base64,AAAA')).toBeNull();
    expect(normalizeRemoteMediaUrl('file:///tmp/a.png')).toBeNull();
    expect(normalizeRemoteMediaUrl('http://[broken')).toBeNull();
  });

  it('derives safe file names and unique hosts', () => {
    expect(
      fileNameForRemoteImage('https://example.com/path/%E5%9B%BE.png?x=1', 'png'),
    ).toBe('图.png');
    expect(fileNameForRemoteImage('https://example.com/image', 'webp')).toBe(
      'image.webp',
    );
    expect(
      remoteHostsForUrls([
        'https://a.example/x.png',
        'https://a.example/y.png',
        'http://b.example/z.png',
      ]),
    ).toEqual(['a.example', 'b.example']);
  });
});
