import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Download, FolderOpen, Info, KeyRound, RefreshCw, Trash2, WifiOff } from 'lucide-react';
import { APP_VERSION, REQUIREMENTS_BASELINE } from '../appInfo';
import { FONT_MANIFEST_VERSION } from '../themes/schema';
import { DSTHEME_MAPPING_VERSION } from '../themes/dstheme';
import { DECKSET_THEME_MAPPING_VERSION } from '../themes/decksetMapping';
import type { ViewerIssue, PreflightSummary, SourceKind } from '../types/viewer';
import { FontLibraryPanel } from './FontLibraryPanel';
import {
  DEEP_MIN_AUTOSCALE,
  DEFAULT_MIN_AUTOSCALE,
  formatAutoscalePercent,
  minimumAutoscale,
} from '../deck/autoscale';
import { RemoteResourcesPanel } from './RemoteResourcesPanel';
import { supportsWindowManagement } from '../presentation/display';
import type { RemoteResourcesPanelProps } from './RemoteResourcesPanel';

interface SettingsPanelProps {
  fileName: string;
  sourceKind: SourceKind | null;
  autoRefreshAvailable: boolean;
  autoRefreshError: string | null;
  permissionNotice?: string | null;
  needsReauthorization?: boolean;
  onReauthorize?: () => void;
  lastSyncedAt: number | null;
  reloading: boolean;
  allowDeepAutoscale: boolean;
  onAllowDeepAutoscaleChange: (value: boolean) => void;
  autoPresenter: boolean;
  onAutoPresenterChange: (value: boolean) => void;
  remoteResources: Omit<RemoteResourcesPanelProps, 'preflight'>;
  issues: ViewerIssue[];
  preflight: PreflightSummary;
  reportRequested: number;
  canInstall: boolean;
  onInstall: () => void;
  onReload: () => void;
  browserCapabilities: {
    fileSystemAccess: boolean;
    directoryAccess: boolean;
    serviceWorker: boolean;
  };
  recentWorkspaces?: Array<{
    id: string;
    name: string;
    lastDocumentName: string;
    needsReauthorization?: boolean;
  }>;
  onOpenRecentWorkspace?: (id: string) => void;
  onRemoveRecentWorkspace?: (id: string) => void;
  localDataSummary?: {
    customThemes: number;
    provenanceRecords: number;
    importedFonts: number;
    systemFonts: number;
    recentWorkspaces: number;
    remoteResources?: number;
    remoteCacheBytes?: number;
  };
  onClearLocalData?: () => void;
  clearingLocalData?: boolean;
}

function formatTime(timestamp: number | null): string {
  if (!timestamp) return '尚未刷新';
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '已刷新';
  }
}

function issueLocation(issue: ViewerIssue): string {
  const parts: string[] = [];
  if (issue.slideIndex !== undefined) parts.push(`第 ${issue.slideIndex + 1} 页`);
  if (issue.line !== undefined) parts.push(`源文件第 ${issue.line} 行`);
  if (issue.column !== undefined) parts.push(`第 ${issue.column} 列`);
  return parts.join(' · ');
}

export function SettingsPanel({
  fileName,
  sourceKind,
  autoRefreshAvailable,
  autoRefreshError,
  permissionNotice = null,
  needsReauthorization = false,
  onReauthorize,
  lastSyncedAt,
  reloading,
  allowDeepAutoscale,
  onAllowDeepAutoscaleChange,
  autoPresenter,
  onAutoPresenterChange,
  remoteResources,
  issues,
  preflight,
  reportRequested,
  canInstall,
  onInstall,
  onReload,
  browserCapabilities,
  recentWorkspaces = [],
  onOpenRecentWorkspace,
  onRemoveRecentWorkspace,
  localDataSummary,
  onClearLocalData,
  clearingLocalData = false,
}: SettingsPanelProps) {
  const [reportOpen, setReportOpen] = useState(false);
  const reportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (reportRequested <= 0) return;
    setReportOpen(true);
    window.requestAnimationFrame(() => {
      reportRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }, [reportRequested]);

  const isSample = sourceKind === 'sample';
  const defaultMinPercent = formatAutoscalePercent(DEFAULT_MIN_AUTOSCALE);
  const deepMinPercent = formatAutoscalePercent(DEEP_MIN_AUTOSCALE);
  const currentMinPercent = formatAutoscalePercent(
    minimumAutoscale(allowDeepAutoscale),
  );
  const deepAutoscaleHelpId = 'dp-deep-autoscale-help';
  const autoPresenterHelpId = 'dp-auto-presenter-help';
  const autoPresenterSupported = supportsWindowManagement();
  const offlineStatus =
    preflight.offlineStatus === 'error'
      ? { tone: 'error', label: '有错误' }
      : preflight.offlineStatus === 'needs-network'
        ? { tone: 'warning', label: '需要网络' }
        : { tone: 'ok', label: '可离线使用' };

  const sourceLabel =
    sourceKind === 'sample'
      ? '内置示例（不写入，也不随磁盘更新）'
      : sourceKind === 'folder' || sourceKind === 'input-folder'
        ? '本地文件夹'
        : sourceKind === 'file' || sourceKind === 'input-file'
          ? '本地 Markdown 文件'
          : '未打开文件';

  return (
    <div className="dp-settings-panel">
      <section className="dp-drawer-section">
        <div className="dp-section-heading-row">
          <div>
            <span className="dp-section-eyebrow">当前文档</span>
            <h3>{fileName || '没有打开文档'}</h3>
          </div>
          <span className="dp-source-pill">
            {sourceKind === 'sample'
              ? '示例'
              : autoRefreshAvailable
                ? '自动刷新'
                : isSample
                  ? '内置'
                  : '手动刷新'}
          </span>
        </div>
        <p className="dp-muted-text">{sourceLabel}</p>
        <dl className="dp-status-list">
          <div>
            <dt>自动刷新</dt>
            <dd>
              {sourceKind === null
                ? '未打开文档'
                : isSample
                  ? '内置示例不监听磁盘'
                  : autoRefreshAvailable
                    ? `已开启 · 上次 ${formatTime(lastSyncedAt)}`
                    : '当前打开方式不可用'}
            </dd>
          </div>
          <div>
            <dt>最近刷新</dt>
            <dd>{sourceKind === null ? '—' : formatTime(lastSyncedAt)}</dd>
          </div>
        </dl>
        {autoRefreshError ? (
          <p className="dp-inline-alert dp-inline-alert--error" role="status">
            <AlertTriangle size={14} />
            {autoRefreshError}
          </p>
        ) : null}
        {permissionNotice && !autoRefreshError ? (
          <p className="dp-inline-alert dp-inline-alert--error" role="status">
            <AlertTriangle size={14} />
            {permissionNotice}。请点击“重新授权”。
          </p>
        ) : null}
        {!autoRefreshAvailable && sourceKind !== null && !isSample ? (
          <p className="dp-inline-alert">
            <WifiOff size={14} />
            无法监听外部保存；请在保存后点击“重新载入”。
          </p>
        ) : null}
        <div className="dp-section-actions">
          <button
            type="button"
            className="dp-button"
            onClick={onReload}
            disabled={sourceKind === null || reloading}
            data-testid="reload-button"
          >
            <RefreshCw size={15} className={reloading ? 'dp-spin' : undefined} />
            {reloading ? '正在读取…' : '重新载入'}
          </button>
          {needsReauthorization && onReauthorize ? (
            <button
              type="button"
              className="dp-button"
              onClick={onReauthorize}
              disabled={reloading}
              data-testid="reauthorize-button"
            >
              <KeyRound size={15} />
              {reloading ? '等待授权…' : '重新授权'}
            </button>
          ) : null}
          {needsReauthorization ? (
            <p className="dp-muted-text dp-small-print">
              浏览器可能在长时间闲置、标签页冻结或快速重开后收回一次性读取权限；重新授权只读取文件。若浏览器提示“每次访问都允许”，可选择以保持访问。
            </p>
          ) : null}
        </div>
      </section>

      <section className="dp-drawer-section" data-testid="autoscale-settings">
        <span className="dp-section-eyebrow">显示</span>
        <h3>自动缩放</h3>
        <div className="dp-setting-row">
          <div>
            <h3>允许内容缩小到 {defaultMinPercent} 以下（最低 {deepMinPercent}）</h3>
            <p className="dp-muted-text" id={deepAutoscaleHelpId}>
              默认在 {defaultMinPercent} 停止缩放。开启后，密集表格或长公式可以继续自动缩小到最低 {deepMinPercent}，以完整放入幻灯片；文字会变得很小。达到最低仍放不下时仍会显示超出提示。此全局偏好保存在当前浏览器，不写入 Markdown。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            className={`dp-switch${allowDeepAutoscale ? ' is-on' : ''}`}
            aria-checked={allowDeepAutoscale}
            aria-label={`允许内容缩小到 ${defaultMinPercent} 以下（最低 ${deepMinPercent}）`}
            aria-describedby={deepAutoscaleHelpId}
            data-testid="deep-autoscale-switch"
            onClick={() => onAllowDeepAutoscaleChange(!allowDeepAutoscale)}
          >
            <span className="dp-switch-knob" />
          </button>
        </div>
        <p className="dp-muted-text dp-small-print">
          当前自动缩放最小比例：{currentMinPercent}。适用于整页与分栏自动适配；<code>autoscale: false</code> 仅关闭整页正文自动缩放，分栏仍独立适配。
        </p>
      </section>


      <section className="dp-drawer-section" data-testid="presentation-settings">
        <span className="dp-section-eyebrow">演示</span>
        <h3>演讲者视图与屏幕</h3>
        <div className="dp-setting-row">
          <div>
            <h3>多屏时自动打开演讲者视图</h3>
            <p className="dp-muted-text" id={autoPresenterHelpId}>
              支持 Window Management API 的桌面 Chromium 浏览器检测到多个显示器并获得授权时，开始放映会自动在另一块屏幕打开演讲者视图。单屏、拒绝授权、弹窗被拦截或浏览器不支持时，仍可手动打开（放映中按 <kbd>P</kbd>）。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            className={`dp-switch${autoPresenter ? ' is-on' : ''}`}
            aria-checked={autoPresenter}
            aria-label="多屏时自动打开演讲者视图"
            aria-describedby={autoPresenterHelpId}
            data-testid="auto-presenter-switch"
            onClick={() => onAutoPresenterChange(!autoPresenter)}
          >
            <span className="dp-switch-knob" />
          </button>
        </div>
        {!autoPresenterSupported ? (
          <p className="dp-inline-alert" role="status">
            <Info size={14} />
            当前浏览器不支持自动多屏放置；仍可在放映中按 P 手动打开演讲者视图。
          </p>
        ) : null}
        <p className="dp-muted-text dp-small-print">
          放映期间还会请求保持屏幕唤醒，并在结束或离开放映后释放。系统省电、屏幕保护策略或浏览器权限仍可能覆盖该请求。
        </p>
      </section>

      <RemoteResourcesPanel preflight={preflight} {...remoteResources} />

      {recentWorkspaces.length > 0 ? (
        <section className="dp-drawer-section">
          <span className="dp-section-eyebrow">工作区</span>
          <h3>最近工作区</h3>
          <p className="dp-muted-text">
            工作区会记住上次打开的顶层 Markdown；重开时浏览器可能要求重新授权。移除记录不会删除磁盘文件。
          </p>
          <div className="dp-recent-list">
            {recentWorkspaces.map((workspace) => (
              <div className="dp-recent-item" key={workspace.id}>
                <button
                  type="button"
                  className="dp-recent-main"
                  onClick={() => onOpenRecentWorkspace?.(workspace.id)}
                >
                  <FolderOpen size={15} />
                  <span>
                    <strong>{workspace.name}</strong>
                    <small>{workspace.lastDocumentName}</small>
                  </span>
                </button>
                {workspace.needsReauthorization ? (
                  <button
                    type="button"
                    className="dp-recent-reauth"
                    onClick={() => onOpenRecentWorkspace?.(workspace.id)}
                    title="重新授权并打开该工作区"
                  >
                    <KeyRound size={13} />
                    <span>重新授权</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="dp-icon-button dp-icon-button--small"
                  onClick={() => onRemoveRecentWorkspace?.(workspace.id)}
                  aria-label={`移除最近工作区 ${workspace.name}`}
                  title="移除最近工作区"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {localDataSummary ? (
        <section className="dp-drawer-section">
          <span className="dp-section-eyebrow">本地数据</span>
          <h3>本机浏览器中的应用数据</h3>
          <p className="dp-muted-text">
            设置、主题、字体、最近工作区和放映会话仅保存在当前浏览器。清除不会删除磁盘上的 Markdown、媒体或用户目录，也不会关闭当前文档。
          </p>
          <dl className="dp-preflight-grid">
            <div>
              <dt>自定义主题</dt>
              <dd>{localDataSummary.customThemes}</dd>
            </div>
            <div>
              <dt>主题导入来源记录</dt>
              <dd>{localDataSummary.provenanceRecords}</dd>
            </div>
            <div>
              <dt>已授权本机字体家族</dt>
              <dd>{localDataSummary.systemFonts}</dd>
            </div>
            <div>
              <dt>导入字体</dt>
              <dd>{localDataSummary.importedFonts}</dd>
            </div>
            <div>
              <dt>最近工作区</dt>
              <dd>{localDataSummary.recentWorkspaces}</dd>
            </div>
            <div>
              <dt>远程图片缓存</dt>
              <dd>{localDataSummary.remoteResources ?? 0}</dd>
            </div>
            <div>
              <dt>远程缓存占用</dt>
              <dd>{localDataSummary.remoteCacheBytes ?? 0} B</dd>
            </div>
          </dl>
          <div className="dp-section-actions">
            <button
              type="button"
              className="dp-button"
              onClick={() => onClearLocalData?.()}
              disabled={clearingLocalData || !onClearLocalData}
            >
              <Trash2 size={14} />
              {clearingLocalData ? '正在清除…' : '清除本地应用数据'}
            </button>
          </div>
          <p className="dp-muted-text dp-small-print">
            清除后当前页仍保持打开；主题预览和未保存的主题草稿会被丢弃。刷新后会回到默认设置。
          </p>
        </section>
      ) : null}

      <div className="dp-drawer-section dp-drawer-section--flush">
        <FontLibraryPanel />
      </div>

      <section className="dp-drawer-section">
        <div className="dp-section-heading-row">
          <div>
            <span className="dp-section-eyebrow">本地离线检查</span>
            <h3>不联网的依赖预检</h3>
          </div>
          <span className={`dp-status-pill dp-status-pill--${offlineStatus.tone}`}>{offlineStatus.label}</span>
        </div>
        <dl className="dp-preflight-grid">
          <div>
            <dt>本地缺失资源</dt>
            <dd>{preflight.localMissing}</dd>
          </div>
          <div>
            <dt>远程图片需网络</dt>
            <dd>{preflight.remoteImages}</dd>
          </div>
          <div>
            <dt>远程图片已缓存</dt>
            <dd>{preflight.remoteImagesCached}</dd>
          </div>
          <div>
            <dt>远程视频需网络</dt>
            <dd>{preflight.remoteVideos}</dd>
          </div>
          <div>
            <dt>其他提示</dt>
            <dd>{preflight.otherWarnings}</dd>
          </div>
          <div>
            <dt>已载入本地资源</dt>
            <dd>{preflight.assets}</dd>
          </div>
          <div>
            <dt>本地 PDF</dt>
            <dd>{preflight.pdfAssets.length}</dd>
          </div>
          <div>
            <dt>PDF 渲染失败</dt>
            <dd>{preflight.pdfAssets.filter((pdf) => pdf.status === 'failed').length}</dd>
          </div>
        </dl>
        {preflight.pdfAssets.length > 0 ? (
          <div className="dp-pdf-preflight" data-testid="pdf-preflight-list">
            <h4>本地 PDF 页数与失败状态</h4>
            <ul className="dp-pdf-list">
              {preflight.pdfAssets.map((pdf) => (
                <li key={`${pdf.path}-${pdf.status}`} data-status={pdf.status}>
                  <div className="dp-pdf-list-head">
                    <code>{pdf.path}</code>
                    <span>
                      {pdf.pageCount !== undefined
                        ? `${pdf.pageCount} 页`
                        : '页数未知'}
                    </span>
                  </div>
                  <p>
                    {pdf.status === 'missing'
                      ? `缺失：${pdf.error ?? '找不到本地 PDF 文件'}`
                      : pdf.status === 'failed'
                        ? `失败：${pdf.error ?? '无法显示第一页'}`
                        : '仅显示第 1 页（多页不视为错误）'}
                  </p>
                </li>
              ))}
            </ul>
            <p className="dp-muted-text dp-small-print">
              PDF 仅内嵌第一页；多页只作页数信息，不是错误。超限、加密、损坏或渲染失败会保留可见失败占位并计入离线检查。
            </p>
          </div>
        ) : null}
        <p className="dp-muted-text dp-small-print">
          本地检查不会发起网络请求。远程图片可在上方“远程图片与离线准备”中手动缓存、刷新或移除；缓存只写入应用本地数据，不写入 Markdown。导出不会自动加载未缓存或未被显式允许的远程图片。
        </p>
      </section>

      <section className="dp-drawer-section" ref={reportRef}>
        <button
          type="button"
          className="dp-section-toggle"
          onClick={() => setReportOpen((value) => !value)}
          aria-expanded={reportOpen}
        >
          <span>
            <span className="dp-section-eyebrow">报告</span>
            <h3>兼容性与渲染提示</h3>
          </span>
          <span className="dp-count-badge">{issues.length}</span>
        </button>
        {reportOpen ? (
          <div className="dp-report-list" data-testid="compatibility-report">
            {issues.length === 0 ? (
              <p className="dp-muted-text">当前没有需要提示的问题。</p>
            ) : (
              issues.map((issue, index) => (
                <article className="dp-report-item" key={`${issue.code}-${index}`}>
                  <AlertTriangle size={15} />
                  <div>
                    <p>{issue.message}</p>
                    <div className="dp-report-meta">
                      <code>{issue.code}</code>
                      {issueLocation(issue) ? <span>{issueLocation(issue)}</span> : null}
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        ) : null}
      </section>

      <details className="dp-settings-section">
        <summary>
          <BookIcon />
          语法速查与只读工作流
        </summary>
        <div className="dp-help-body">
          <p>
            Decklide 只读显示外部编辑器保存的 Markdown；它不会编辑、格式化或写回源文件。在 Chrome、Edge、Chromium 或 Vivaldi 中，通过文件句柄打开的文件会在外部保存后自动刷新。
          </p>
          <ul className="dp-help-list">
            <li><code>---</code>：分页；文件末尾不需要分页符。</li>
            <li><code>#</code> 标题、列表、表格、代码围栏、脚注、任务列表与常用 GFM。</li>
            <li><code>$…$</code> 行内公式、<code>$$…$$</code> 块级公式；<code>{'\\text{中文}'}</code> 继承主题字体。</li>
            <li><code>![inline 40% alt("说明")](path.png)</code> 风格的媒体引用；逗号和空格可以混用作选项分隔。inline 默认适配剩余可用空间，<code>inline fill</code> 填满内容区域。</li>
            <li><code>![left](media/a.jpg)</code>、<code>![inline,100%](media/b.png)</code>：已有媒体布局，不在应用内插入；<code>left</code>/<code>right</code> 可与 <code>inline</code> 组合。</li>
            <li>图片选项支持 <code>fit</code>/<code>fill</code>/百分比、<code>alpha(...)</code>、<code>corner-radius(...)</code>、<code>bn</code>/<code>bw</code>、<code>vivid</code>、<code>noir</code>/<code>chrome</code>/<code>fade</code>、可组合滤镜，以及 <code>filtered</code>/<code>original</code> 主题滤镜控制。</li>
            <li>百分比按图片原始尺寸（读取 DPI）缩放；<code>left</code>/<code>right</code> 的布局槽固定半幅，正文栏不被图片缩放挤压，超出槽的部分在槽内裁切。</li>
            <li><code>background-image: ...</code> 设置全篇背景，<code>image-corner-radius: 12</code> 设置图片默认圆角；显式 <code>corner-radius(...)</code> 优先。主题默认图片滤镜由当前主题推导，不需要额外主题字段。</li>
            <li><code>::: center color="#..." size="1.1" …</code> 容器；<code>::: </code> 独立关闭。</li>
            <li>安全 HTML 白名单：<code>&lt;br&gt;</code>、<code>&lt;sup&gt;</code>、<code>&lt;sub&gt;</code>、<code>&lt;a name&gt;</code> 与受限 <code>&lt;span style&gt;</code>；脚本、事件属性、<code>iframe</code> 和任意 CSS 会被移除并报告。</li>
            <li>脚注标签与 <code>&lt;a name="id"&gt;</code> 锚点在全文档范围解析；<code>[文字](#id)</code> 可跨页跳转，重复或未解析目标会报告。</li>
            <li>同一段只包含媒体时形成媒体组：inline 按源码行分行；多张背景图按图片数量分栏；同一页可并用 <code>left</code>/<code>right</code>；其他混合布局保留并报告。</li>
            <li><code>builds: true/all/notFirst</code> 或 <code>[.builds: all]</code>：通用构建，标题固定，段落/列表项/表格/媒体/代码按源顺序显示；<code>notFirst</code> 只保留首个构建单元初始可见。</li>
            <li><code>build-lists: true</code> 或 <code>[.build-lists: notFirst]</code>：列表专用构建；任意层级列表项逐项，项内直接内容随父项。</li>
            <li>表头分隔行各列短横线数量不等时按相对比例分配列宽；数量全等时保持自动布局（Decklide 扩展，非 GFM/Deckset 标准）。</li>
            <li><code>font="..."</code> 局部字体可引用内置、已授权本机或导入字体；不可用时回退到主题文字字体并报告。</li>
            <li><code>[.column]</code> / <code>[.column: width(n)]</code> / <code>[.end-columns]</code>：分栏；每一栏按自身内容独立适配，栏内图片/视频以所在栏为背景与裁切容器。未用 <code>[.end-columns]</code> 结束的分栏组延伸到内容区底部。<code>[.code-highlight: 2, 6-8]</code> 控制代码高亮步骤。</li>
            <li><code>[.use-source-list-numbering]</code>：下一个有序列表保留源文件中的逐项编号，之后恢复默认编号。</li>
            <li><code>theme: Quarto, 2</code>：源文件默认主题；应用内切换只影响本次预览。</li>
            <li><code>theme: Folio</code> 等 Deckset 常见名称通过映射表转换，并在兼容性提示中说明。</li>
            <li><code>slidenumbers</code>、<code>slidecount</code>、<code>footer</code>、<code>aspect-ratio</code>、<code>autoscale</code>；其中 <code>aspect-ratio</code> 写为 <code>宽:高</code>（正整数，1:4–4:1，如 <code>16:9</code>、<code>3:4</code>、<code>21:9</code>；不支持小数），由外部编辑器维护，应用内不提供修改。<code>title</code> 用作浏览器与导出 HTML 的标题，不渲染为正文。</li>
          </ul>
          <p>
            放映快捷键：←/→、Space、Shift+Space、PageUp/PageDown、Home/End 翻页；B 黑屏，W 暂停；Esc 退出。演讲者窗口自动同步当前页、构建步骤和演讲者备注。
          </p>
          <p>
            完整语法、滤镜近似与未参考验证项见本版本文档；未知或不支持的 Deckset 命令会保留在源文件中，从渲染中移除并在兼容性报告中说明。
          </p>
        </div>
      </details>

      <details className="dp-settings-section">
        <summary>
          <Info size={16} />
          浏览器、版本与安装
        </summary>
        <div className="dp-help-body">
          <dl className="dp-status-list">
            <div><dt>应用版本</dt><dd>Decklide v{APP_VERSION}</dd></div>
            <div><dt>需求基线</dt><dd>v{REQUIREMENTS_BASELINE}</dd></div>
            <div><dt>主题 schema</dt><dd>deckup-theme v1</dd></div>
            <div><dt>字体清单</dt><dd>v{FONT_MANIFEST_VERSION}</dd></div>
            <div><dt>Deckset 主题名映射表</dt><dd>v{DECKSET_THEME_MAPPING_VERSION}</dd></div>
            <div><dt>.dstheme 映射表</dt><dd>{DSTHEME_MAPPING_VERSION}</dd></div>
            <div><dt>文件句柄</dt><dd>{browserCapabilities.fileSystemAccess ? '支持' : '不支持（用文件输入）'}</dd></div>
            <div><dt>文件夹选择</dt><dd>{browserCapabilities.directoryAccess ? '支持' : '降级为静态文件夹'}</dd></div>
            <div><dt>Service Worker</dt><dd>{browserCapabilities.serviceWorker ? '可用' : '不可用'}</dd></div>
          </dl>
          {canInstall ? (
            <button type="button" className="dp-button" onClick={onInstall}>
              <Download size={15} />
              安装应用
            </button>
          ) : null}
          <p className="dp-muted-text dp-small-print">
            所有文档、主题和设置都在本机浏览器中处理，不上传，不需要账号。
          </p>
        </div>
      </details>
    </div>
  );
}

function BookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
    </svg>
  );
}
