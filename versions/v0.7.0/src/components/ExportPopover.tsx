import { useEffect, useRef } from 'react';
import { AlertTriangle, Download, Printer, X } from 'lucide-react';
import type { PreflightSummary } from '../types/viewer';

interface ExportPopoverProps {
  fileName: string;
  slideCount: number;
  assetCount: number;
  themeLabel: string;
  preflight: PreflightSummary;
  onClose: () => void;
  onExportHtml: () => void;
  onPrint: () => void;
  busyKind: 'html' | 'print' | null;
}

export function ExportPopover({
  fileName,
  slideCount,
  assetCount,
  themeLabel,
  preflight,
  onClose,
  onExportHtml,
  onPrint,
  busyKind,
}: ExportPopoverProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const primary = panelRef.current?.querySelector<HTMLElement>('[data-testid="export-html-button"]');
    if (primary instanceof HTMLButtonElement && !primary.disabled) {
      primary.focus({ preventScroll: true });
    }
  }, []);

  const needsNetwork = preflight.remoteImages + preflight.remoteVideos;
  const pdfFailed = preflight.pdfAssets.filter(
    (pdf) => pdf.status === 'failed',
  ).length;
  const slideErrorCount = preflight.slides.reduce(
    (total, slide) => total + slide.errors.length,
    0,
  );
  const hasWarnings =
    preflight.localMissing > 0 ||
    needsNetwork > 0 ||
    pdfFailed > 0 ||
    slideErrorCount > 0 ||
    Boolean(preflight.remoteCacheError);
  const affectedSlides = preflight.slides.filter((slide) => slide.status !== 'ready');

  return (
    <section ref={panelRef} className="dp-export-panel" role="dialog" aria-label="导出" data-testid="export-panel" data-aux-root>
      <header className="dp-panel-head">
        <div>
          <span className="dp-section-eyebrow">导出</span>
          <h2>{fileName}</h2>
        </div>
        <button type="button" className="dp-icon-button" onClick={onClose} aria-label="关闭导出面板" title="关闭（Esc）">
          <X size={17} />
        </button>
      </header>
      <p className="dp-muted-text">
        {slideCount} 张可见幻灯片 · {themeLabel} · {assetCount} 个本地资源
      </p>

      {hasWarnings ? (
        <div className="dp-export-warning" role="status">
          <AlertTriangle size={15} />
          <span>
            {preflight.localMissing > 0 ? `${preflight.localMissing} 个本地资源缺失。 ` : ''}
            {needsNetwork > 0 ? `${needsNetwork} 个远程媒体需要网络，导出中会显示占位。` : ''}
            {preflight.remoteImagesCached > 0
              ? ` 已缓存的 ${preflight.remoteImagesCached} 张远程图片会随 HTML 导出并用于 PDF。`
              : ''}
            {pdfFailed > 0
              ? ` ${pdfFailed} 个本地 PDF 无法渲染，导出中会保留错误占位。`
              : ''}
            {slideErrorCount > 0
              ? ` ${slideErrorCount} 项渲染/兼容性错误，导出中会保留占位。`
              : ''}
            {preflight.remoteCacheError
              ? ` 应用本地资源库错误：${preflight.remoteCacheError}。`
              : ''}
          </span>
        </div>
      ) : null}

      {hasWarnings ? (
        <details className="dp-export-offline-details" data-testid="export-offline-details">
          <summary>查看离线依赖（{affectedSlides.length} 页）</summary>
          <ul className="dp-offline-slide-list">
            {affectedSlides.slice(0, 20).map((slide) => (
              <li key={slide.slideIndex} className={`is-${slide.status}`}>
                <strong>
                  第 {slide.slideIndex + 1} 页 · {slide.title}
                  {slide.hidden ? '（隐藏页）' : ''}
                </strong>
                {slide.missingLocal.length > 0 ? (
                  <span> 缺失本地资源 {slide.missingLocal.length} 处。</span>
                ) : null}
                {slide.remoteImages.some((image) => image.status !== 'cached') ? (
                  <span>
                    {' '}
                    需要网络的远程图片{' '}
                    {slide.remoteImages.filter((image) => image.status !== 'cached').length} 张。
                  </span>
                ) : null}
                {slide.remoteVideos > 0 ? (
                  <span> 远程视频/在线媒体 {slide.remoteVideos} 处。</span>
                ) : null}
                {slide.errors.length > 0 ? (
                  <span> 有 {slide.errors.length} 项错误：{slide.errors.join('；')}。</span>
                ) : null}
              </li>
            ))}
            {affectedSlides.length > 20 ? (
              <li>其余 {affectedSlides.length - 20} 页请在设置中查看完整离线检查。</li>
            ) : null}
          </ul>
        </details>
      ) : null}

      <div className="dp-export-options">
        <button
          type="button"
          className="dp-export-option"
          onClick={onExportHtml}
          disabled={busyKind !== null}
          data-testid="export-html-button"
        >
          <span className="dp-export-icon"><Download size={18} /></span>
          <span>
            <strong>离线 HTML 播放器</strong>
            <small>生成可解压打开的 ZIP，含当前主题、本地资源与预渲染数学。</small>
          </span>
        </button>
        <button
          type="button"
          className="dp-export-option"
          onClick={onPrint}
          disabled={busyKind !== null}
          data-testid="print-button"
        >
          <span className="dp-export-icon"><Printer size={18} /></span>
          <span>
            <strong>打印 / 保存为 PDF</strong>
            <small>使用浏览器打印引擎，每页一张幻灯片；在打印窗口选择“另存为 PDF”。</small>
          </span>
        </button>
      </div>

      <p className="dp-small-print dp-muted-text">
        导出不会修改 Markdown，也不会自动请求未缓存或未允许的远程资源。PDF 不提供服务器端高保真导出或 PDF/UA-2。
      </p>
      <p className="dp-small-print dp-muted-text">
        本机/导入字体不会打包进 HTML；缺少字体的设备使用主题内置回退。PDF 由浏览器打印生成，可能嵌入实际使用的字形，请确认字体许可。
      </p>
    </section>
  );
}
