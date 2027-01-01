import { describe, expect, it } from 'vitest';
import {
  MAX_PDF_FILE_BYTES,
  PdfRenderError,
  renderPdfFirstPage,
} from './renderPdf';

describe('PDF render limits', () => {
  it('rejects a file over the size limit before reading its bytes', async () => {
    let read = false;
    const file = {
      size: MAX_PDF_FILE_BYTES + 1,
      arrayBuffer: async () => {
        read = true;
        return new ArrayBuffer(0);
      },
    } as unknown as File;

    await expect(renderPdfFirstPage(file)).rejects.toBeInstanceOf(PdfRenderError);
    await expect(renderPdfFirstPage(file)).rejects.toMatchObject({
      code: 'PDF_FILE_TOO_LARGE',
    });
    expect(read).toBe(false);
  });
});
