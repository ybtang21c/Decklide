import { describe, expect, it, vi } from 'vitest';
import type { RenderEnv } from './env';
import { renderMarkdown } from './render';

const PDF_FAILURE = {
  code: 'PDF_PASSWORD' as const,
  message: 'PDF 已加密或需要密码，本版本不提供密码输入。',
};

describe('local PDF media rendering', () => {
  it('uses the normal image pipeline and percent geometry for a rendered PDF page', () => {
    const onLocalPdf = vi.fn();
    const result = renderMarkdown(
      '![inline 48% alt("rotated page")](media/rotated.pdf)',
      {
        resolveAsset: (src) => (src.endsWith('rotated.pdf') ? 'blob:pdf-page' : undefined),
        resolveMediaInfo: () => ({ width: 240, height: 320 }),
        onLocalPdf,
      },
    );

    expect(result.html).toContain('ds-media--pdf');
    expect(result.html).toContain('src="blob:pdf-page"');
    expect(result.html).toContain('alt="rotated page"');
    expect(result.html).toContain('--ds-media-scaled-width: 115.2px');
    expect(result.html).toContain('--ds-media-scaled-height: 153.6px');
    expect(result.warnings.some((item) => item.code.startsWith('MEDIA_PDF_'))).toBe(
      false,
    );
    expect(onLocalPdf).toHaveBeenCalledWith('media/rotated.pdf');
  });

  it('renders a visible, accessible placeholder for a known local PDF failure', () => {
    const result = renderMarkdown('![alt("secret page")](secret.pdf)', {
      resolveMediaFailure: () => PDF_FAILURE,
      onLocalPdf: vi.fn(),
    });

    expect(result.html).not.toContain('<img');
    expect(result.html).toContain('ds-media-placeholder');
    expect(result.html).toContain('data-ds-pdf-error="PDF_PASSWORD"');
    expect(result.html).toContain('role="img" aria-label="secret page"');
    expect(result.html).toContain(PDF_FAILURE.message);
    expect(result.warnings.find((item) => item.code === 'MEDIA_PDF_ERROR')?.message).toContain(
      'secret.pdf',
    );
  });

  it('keeps decorative failure placeholders out of the accessibility tree', () => {
    const result = renderMarkdown('![decorative](secret.pdf)', {
      resolveMediaFailure: () => PDF_FAILURE,
    });

    expect(result.html).toContain('role="presentation" aria-hidden="true"');
    expect(result.html).not.toContain('aria-label=');
    expect(result.warnings.some((item) => item.code === 'MEDIA_PDF_ERROR')).toBe(true);
  });

  it('blocks remote PDFs even when remote images are allowed and never queues them', () => {
    const onRemoteMedia = vi.fn();
    const onLocalPdf = vi.fn();
    const env: RenderEnv = {
      remoteImagesAllowed: true,
      resolveAsset: () => 'https://example.com/should-not-render.pdf',
      onRemoteMedia,
      onLocalPdf,
    };
    const result = renderMarkdown(
      '![remote page](https://example.com/remote.pdf)',
      env,
    );

    expect(result.html).not.toContain('<img');
    expect(result.html).toContain('PDF 仅支持本地文件');
    expect(result.warnings.find((item) => item.code === 'MEDIA_PDF_REMOTE_UNSUPPORTED')).toBeTruthy();
    expect(onRemoteMedia).not.toHaveBeenCalled();
    expect(onLocalPdf).not.toHaveBeenCalled();
  });

  it('reports a missing local PDF with the PDF-specific media warning', () => {
    const result = renderMarkdown('![alt("missing page")](missing.pdf)', {
      resolveAsset: () => undefined,
      onLocalPdf: vi.fn(),
    });

    expect(result.html).toContain('找不到本地 PDF 文件');
    expect(result.warnings.find((item) => item.code === 'MEDIA_PDF_MISSING')).toBeTruthy();
  });
});
