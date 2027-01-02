import { AlertTriangle, Download, RefreshCw, Trash2 } from 'lucide-react';
import type {
  OfflineJobProgress,
  PreflightSummary,
  RemoteResourceReport,
  RemoteResourceStatus,
} from '../types/viewer';
import { remoteHostsForUrls } from '../remote/url';

export interface RemoteResourcesPanelProps {
  preflight: PreflightSummary;
  /** Global preference switches. */
  allowRemoteImages: boolean;
  autoOfflinePrepare: boolean;
  /** Effective values after applying the current document override. */
  effectiveAllowRemoteImages: boolean;
  effectiveAutoOfflinePrepare: boolean;
  /** Current document override; undefined means follow the global value. */
  documentAllowOverride: boolean | undefined;
  documentAutoOverride: boolean | undefined;
  hasDocument: boolean;
  offlineJob: OfflineJobProgress | null;
  onAllowRemoteImagesChange: (allowed: boolean) => void;
  onAllowDocumentOverrideChange: (value: boolean | undefined) => void;
  onAutoOfflinePrepareChange: (enabled: boolean) => void;
  onAutoDocumentOverrideChange: (value: boolean | undefined) => void;
  onPrepareMissing: () => void;
  onFetchRemoteResource: (url: string) => void;
  onRemoveRemoteResource: (url: string) => void;
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / 1024 / 1024).toFixed(1)} MiB`;
}

function formatTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '已缓存';
  }
}

function formatSlides(slides: number[]): string {
  const sorted = Array.from(new Set(slides)).sort((a, b) => a - b);
  const first = sorted.slice(0, 6).map((index) => `第 ${index + 1} 页`);
  if (sorted.length > 6) first.push(`等 ${sorted.length} 页`);
  return first.join('、');
}

function statusLabel(status: OfflineJobProgress['purpose'] | 'cached' | 'needs-network' | 'failed' | 'ready' | 'error' | 'offline'): string {
  if (status === 'cached') return '已缓存';
  if (status === 'needs-network') return '需要网络';
  if (status === 'failed') return '下载失败';
  if (status === 'ready') return '可离线使用';
  if (status === 'error') return '有错误';
  if (status === 'offline') return '离线准备';
  if (status === 'presentation') return '放映前自动准备';
  if (status === 'export') return '导出前自动准备';
  return '手动准备';
}

function toneForStatus(status: PreflightSummary['offlineStatus']): 'ok' | 'warning' | 'error' {
  return status === 'ready' ? 'ok' : status === 'error' ? 'error' : 'warning';
}

function resourceTone(status: RemoteResourceStatus): 'ok' | 'warning' | 'error' {
  return status === 'cached' ? 'ok' : status === 'failed' ? 'error' : 'warning';
}

function DocumentOverrideControl({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: boolean | undefined;
  disabled: boolean;
  onChange: (value: boolean | undefined) => void;
}) {
  const options: Array<{ value: boolean | undefined; label: string }> = [
    { value: undefined, label: '跟随全局' },
    { value: true, label: '开启' },
    { value: false, label: '关闭' },
  ];
  return (
    <div className="dp-override-row">
      <span className="dp-override-label">{label}</span>
      <div className="dp-segmented" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={`dp-segment-button${value === option.value ? ' is-selected' : ''}`}
            disabled={disabled}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function RemoteResourceItem({
  resource,
  offlineJob,
  effectiveAllowRemoteImages,
  onFetch,
  onRemove,
}: {
  resource: RemoteResourceReport;
  offlineJob: OfflineJobProgress | null;
  effectiveAllowRemoteImages: boolean;
  onFetch: (url: string) => void;
  onRemove: (url: string) => void;
}) {
  const busy = Boolean(offlineJob);
  const isImage = resource.kind === 'image';
  const cached = resource.status === 'cached';
  const downloading = Boolean(offlineJob?.urls.includes(resource.url));
  const displayStatus = !isImage
    ? '需要网络'
    : cached
      ? '已缓存'
      : resource.status === 'failed'
        ? '下载失败'
        : downloading
          ? '正在下载'
          : effectiveAllowRemoteImages
            ? '已允许在线加载'
            : '需要网络（已拦截）';
  const displayTone =
    cached
      ? 'ok'
      : resource.status === 'failed'
        ? 'error'
        : 'warning';
  return (
    <li
      className="dp-remote-item"
      data-remote-url={resource.url}
      data-remote-status={resource.status}
    >
      <div className="dp-remote-item-head">
        <span className="dp-remote-url" title={resource.url}>{resource.url}</span>
        <span className={`dp-status-pill dp-status-pill--${displayTone}`}>
          {displayStatus}
        </span>
      </div>
      <div className="dp-remote-meta">
        <span>{resource.slides.length > 0 ? formatSlides(resource.slides) : '未定位到幻灯片'}</span>
        {cached ? (
          <span>
            {formatBytes(resource.size ?? 0)} · {resource.fetchedAt ? formatTime(resource.fetchedAt) : '已缓存'}
          </span>
        ) : null}
        {resource.kind === 'video' ? <span>远程视频/在线媒体</span> : null}
      </div>
      {resource.error ? <p className="dp-remote-error">{resource.error}</p> : null}
      {isImage ? (
        <div className="dp-remote-actions">
          {cached ? (
            <>
              <button
                type="button"
                className="dp-button dp-remote-action"
                disabled={busy}
                onClick={() => onFetch(resource.url)}
                title="重新下载并验证这张远程图片"
              >
                <RefreshCw size={12} />
                刷新
              </button>
              <button
                type="button"
                className="dp-button dp-remote-action"
                disabled={busy}
                onClick={() => onRemove(resource.url)}
                title="移除这张图片的应用本地缓存"
              >
                <Trash2 size={12} />
                移除
              </button>
            </>
          ) : (
            <button
              type="button"
              className="dp-button dp-remote-action"
              disabled={busy}
              onClick={() => onFetch(resource.url)}
              title="下载并验证这张图片到应用本地资源库"
            >
              <Download size={12} />
              {resource.status === 'failed' ? '重试' : '下载'}
            </button>
          )}
        </div>
      ) : null}
    </li>
  );
}

export function RemoteResourcesPanel({
  preflight,
  allowRemoteImages,
  autoOfflinePrepare,
  effectiveAllowRemoteImages,
  effectiveAutoOfflinePrepare,
  documentAllowOverride,
  documentAutoOverride,
  hasDocument,
  offlineJob,
  onAllowRemoteImagesChange,
  onAllowDocumentOverrideChange,
  onAutoOfflinePrepareChange,
  onAutoDocumentOverrideChange,
  onPrepareMissing,
  onFetchRemoteResource,
  onRemoveRemoteResource,
}: RemoteResourcesPanelProps) {
  const imageResources = preflight.remoteResources.filter(
    (resource) => resource.kind === 'image',
  );
  const uncachedImages = imageResources.filter(
    (resource) => resource.status !== 'cached',
  );
  const hosts = remoteHostsForUrls(imageResources.map((resource) => resource.url));
  const busy = Boolean(offlineJob);

  return (
    <section className="dp-drawer-section" data-testid="remote-resources-panel">
      <div className="dp-section-heading-row">
        <div>
          <span className="dp-section-eyebrow">在线资源</span>
          <h3>远程图片与离线准备</h3>
        </div>
        <span className={`dp-status-pill dp-status-pill--${toneForStatus(preflight.offlineStatus)}`}>
          {statusLabel(preflight.offlineStatus)}
        </span>
      </div>

      <div className="dp-setting-row">
        <div>
          <h3>允许在线加载远程图片</h3>
          <p className="dp-muted-text">
            默认拦截远程图片，避免打开文档时自动联网。开启后，查看和放映会在没有本地缓存时请求远程图片；此全局偏好保存在当前浏览器，不写入 Markdown。
          </p>
        </div>
        <button
          type="button"
          role="switch"
          className={`dp-switch${allowRemoteImages ? ' is-on' : ''}`}
          aria-checked={allowRemoteImages}
          aria-label="允许在线加载远程图片"
          onClick={() => onAllowRemoteImagesChange(!allowRemoteImages)}
        >
          <span className="dp-switch-knob" />
        </button>
      </div>
      {hasDocument ? (
        <DocumentOverrideControl
          label="当前文档的在线加载设置"
          value={documentAllowOverride}
          disabled={busy}
          onChange={onAllowDocumentOverrideChange}
        />
      ) : null}
      <p className="dp-muted-text dp-small-print">
        当前生效：{effectiveAllowRemoteImages ? '允许在线加载远程图片' : '默认拦截远程图片'}。
        {hosts.length > 0 ? `远程图片主机：${hosts.join('、')}。` : '当前文档没有远程图片引用。'}
        {offlineJob ? '离线准备进行中，暂时无法更改缓存。' : ''}
      </p>

      <div className="dp-setting-row">
        <div>
          <h3>自动离线准备（全局）</h3>
          <p className="dp-muted-text">
            默认关闭。启用后只在进入演示或导出前且浏览器在线时，下载文档引用的远程图片到应用本地资源库；不会在打开文件或加载网格时自动联网，也不会写入 Markdown 或用户目录。
          </p>
        </div>
        <button
          type="button"
          role="switch"
          className={`dp-switch${autoOfflinePrepare ? ' is-on' : ''}`}
          aria-checked={autoOfflinePrepare}
          aria-label="自动离线准备（全局）"
          onClick={() => onAutoOfflinePrepareChange(!autoOfflinePrepare)}
        >
          <span className="dp-switch-knob" />
        </button>
      </div>
      {hasDocument ? (
        <DocumentOverrideControl
          label="当前文档的自动离线准备设置"
          value={documentAutoOverride}
          disabled={busy}
          onChange={onAutoDocumentOverrideChange}
        />
      ) : null}
      <p className="dp-muted-text dp-small-print">
        当前生效：{effectiveAutoOfflinePrepare ? '自动离线准备已开启' : '自动离线准备未开启'}。按文档覆盖只保存在当前浏览器，不写入 Markdown。
      </p>
      <p className="dp-muted-text dp-small-print">
        MathJax 与内置主题字体随应用包提供；本机/导入字体属于应用本地数据，缺失时按主题回退并在兼容性报告中提示。
      </p>

      <div className="dp-remote-summary">
        <span>已缓存 {preflight.remoteImagesCached} / {preflight.remoteImagesTotal} 张远程图片</span>
        <span>资源库占用 {formatBytes(preflight.remoteCacheBytes)}</span>
      </div>
      {preflight.remoteCacheError ? (
        <div className="dp-inline-alert dp-inline-alert--error" role="status">
          <AlertTriangle size={14} />
          <span>应用本地资源库不可用：{preflight.remoteCacheError}</span>
        </div>
      ) : null}
      {preflight.remoteImagesFailed > 0 ? (
        <p className="dp-small-print dp-remote-error">
          {preflight.remoteImagesFailed} 张远程图片下载失败，可重试或移除失败项。
        </p>
      ) : null}

      <div className="dp-section-actions">
        <button
          type="button"
          className="dp-button"
          data-testid="offline-prepare-button"
          disabled={!hasDocument || busy || uncachedImages.length === 0}
          onClick={onPrepareMissing}
        >
          <Download size={14} />
          离线准备远程图片
        </button>
        {offlineJob ? (
          <span className="dp-muted-text dp-inline-status" role="status">
            正在准备：{offlineJob.completed} / {offlineJob.total}
            {offlineJob.failed > 0 ? `，失败 ${offlineJob.failed}` : ''}
          </span>
        ) : null}
      </div>
      <p className="dp-muted-text dp-small-print">
        手动点击才会联网下载；结果写入应用本地资源库。每个下载请求使用 CORS 和标准 HTTP 元数据，不发送文档内容或本地路径；超时 20 秒，单图上限 50 MB，默认并发 4。
      </p>

      {preflight.remoteResources.length === 0 ? (
        <p className="dp-muted-text dp-small-print">当前文档没有远程媒体引用。</p>
      ) : (
        <ul className="dp-remote-list" data-testid="remote-resource-list">
          {preflight.remoteResources.map((resource) => (
            <RemoteResourceItem
              key={`${resource.kind}-${resource.url}`}
              resource={resource}
              offlineJob={offlineJob}
              effectiveAllowRemoteImages={effectiveAllowRemoteImages}
              onFetch={onFetchRemoteResource}
              onRemove={onRemoveRemoteResource}
            />
          ))}
        </ul>
      )}

      <details className="dp-offline-slides" data-testid="offline-slide-report">
        <summary>按幻灯片查看离线检查（{preflight.slides.length} 页）</summary>
        <ol className="dp-offline-slide-list">
          {preflight.slides.map((slide) => (
            <li key={slide.slideIndex} className={`is-${slide.status}`}>
              <div className="dp-offline-slide-head">
                <strong>第 {slide.slideIndex + 1} 页 · {slide.title}</strong>
                <span className={`dp-status-pill dp-status-pill--${toneForStatus(slide.status)}`}>
                  {slide.hidden ? '隐藏页 · ' : ''}
                  {statusLabel(slide.status)}
                </span>
              </div>
              {slide.missingLocal.length > 0 ? (
                <p className="dp-remote-error">缺失本地资源：{slide.missingLocal.join('；')}</p>
              ) : null}
              {slide.remoteImages.length > 0 ? (
                <ul className="dp-slide-remote-images">
                  {slide.remoteImages.map((image) => (
                    <li key={`${slide.slideIndex}-${image.url}`}>
                      <span className={`dp-status-pill dp-status-pill--${resourceTone(image.status)}`}>
                        {statusLabel(image.status)}
                      </span>
                      <code>{image.url}</code>
                      {image.error ? <span className="dp-remote-error">{image.error}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {slide.remoteVideos > 0 ? (
                <p className="dp-muted-text">远程视频/在线媒体 {slide.remoteVideos} 处：需要网络，当前不支持离线缓存。</p>
              ) : null}
              {slide.errors.map((error) => (
                <p className="dp-remote-error" key={error}>{error}</p>
              ))}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
