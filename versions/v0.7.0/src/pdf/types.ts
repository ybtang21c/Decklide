export type PdfErrorCode =
  | 'PDF_FILE_TOO_LARGE'
  | 'PDF_TOO_MANY_PAGES'
  | 'PDF_PAGE_TOO_LARGE'
  | 'PDF_PASSWORD'
  | 'PDF_INVALID'
  | 'PDF_NO_PAGES'
  | 'PDF_TIMEOUT'
  | 'PDF_RENDER_FAILED'
  | 'PDF_READ_FAILED';

export interface PdfErrorInfo {
  code: PdfErrorCode;
  message: string;
  pageCount?: number;
}

export interface PdfAssetInfo {
  pageCount: number;
  /** Visible page box width after rotation, in PDF points (72 dpi). */
  pageWidthPt: number;
  /** Visible page box height after rotation, in PDF points (72 dpi). */
  pageHeightPt: number;
  renderWidth: number;
  renderHeight: number;
  pageRotation: number;
}
