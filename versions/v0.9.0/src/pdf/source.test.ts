import { describe, expect, it } from 'vitest';
import { isLocalPdfSource, isPdfSource, isRemotePdfSource } from './source';

describe('PDF media source classification', () => {
  it('recognizes PDF extensions case-insensitively, ignoring query and fragment', () => {
    expect(isPdfSource('doc.pdf')).toBe(true);
    expect(isPdfSource('media/FIRST_PAGE.PDF?cache=1#page=2')).toBe(true);
    expect(isPdfSource('../nested/deck.Pdf')).toBe(true);
    expect(isPdfSource('doc.pdf.txt')).toBe(false);
    expect(isPdfSource('pdf')).toBe(false);
    expect(isPdfSource('assets/pdf/cover.png')).toBe(false);
  });

  it('distinguishes remote PDF URLs from local references', () => {
    expect(isRemotePdfSource('https://example.com/deck.pdf')).toBe(true);
    expect(isRemotePdfSource('//example.com/deck.pdf?download=1')).toBe(true);
    expect(isRemotePdfSource('https://example.com/deck.pdf.png')).toBe(false);
    expect(isRemotePdfSource('media/deck.pdf')).toBe(false);

    expect(isLocalPdfSource('media/deck.pdf')).toBe(true);
    expect(isLocalPdfSource('deck.pdf?v=2')).toBe(true);
    expect(isLocalPdfSource('https://example.com/deck.pdf')).toBe(false);
    expect(isLocalPdfSource('file:///tmp/deck.pdf')).toBe(false);
    expect(isLocalPdfSource('media/deck.pdf/extra')).toBe(false);
  });
});
