import {
  AlertTriangle,
  FileText,
  FolderOpen,
  KeyRound,
  LayoutGrid,
  Palette,
  Play,
  RotateCw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ViewMode } from '../types/viewer';
import type { SyncNotice } from '../types/viewer';

interface TopBarProps {
  fileName: string;
  hasDocument: boolean;
  canPlay: boolean;
  viewMode: ViewMode;
  menuOpen: boolean;
  themeTrayOpen: boolean;
  themePreview?: { source: string; preview: string } | null;
  drawerOpen: boolean;
  exportOpen: boolean;
  issueCount: number;
  syncNotice: SyncNotice | null;
  onToggleMenu: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onReload: () => void;
  onOpenSample: () => void;
  onOpenHelp: () => void;
  onPlay: () => void;
  onOpenThemeTray: () => void;
  onOpenDrawer: () => void;
  onOpenExport: () => void;
  onSetViewMode: (mode: ViewMode) => void;
  onShowIssues: () => void;
  needsReauthorization?: boolean;
  reauthorizing?: boolean;
  onReauthorize?: () => void;
  workspaceDocuments?: Array<{ path: string; name: string; active: boolean }>;
  recentWorkspaces?: Array<{
    id: string;
    name: string;
    lastDocumentName: string;
    needsReauthorization?: boolean;
  }>;
  showAssociateFolder?: boolean;
  onSelectWorkspaceDocument?: (path: string) => void;
  onAssociateFolder?: () => void;
  onOpenRecentWorkspace?: (id: string) => void;
}

export function TopBar({
  fileName,
  hasDocument,
  canPlay,
  viewMode,
  menuOpen,
  themeTrayOpen,
  themePreview = null,
  drawerOpen,
  exportOpen,
  issueCount,
  syncNotice,
  onToggleMenu,
  onOpenFile,
  onOpenFolder,
  onReload,
  onOpenSample,
  onOpenHelp,
  onPlay,
  onOpenThemeTray,
  onOpenDrawer,
  onOpenExport,
  onSetViewMode,
  onShowIssues,
  needsReauthorization = false,
  reauthorizing = false,
  onReauthorize,
  workspaceDocuments = [],
  recentWorkspaces = [],
  showAssociateFolder = false,
  onSelectWorkspaceDocument,
  onAssociateFolder,
  onOpenRecentWorkspace,
}: TopBarProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true });
  }, [menuOpen]);

  const title = hasDocument ? fileName : 'Decklide';

  return (
    <header className="dp-topbar">
      <div className="dp-topbar-left">
        <button
          type="button"
          className="dp-icon-button dp-file-menu-button"
          onClick={onToggleMenu}
          aria-label="文档菜单"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="文档菜单"
        >
          <FileText size={18} strokeWidth={1.8} />
        </button>

        <div className="dp-title-group">
          <span className="dp-document-title" title={title}>
            {title}
          </span>
          {hasDocument ? (
            <div className="dp-notice-row">
              {syncNotice ? (
                <button
                  type="button"
                  className={`dp-notice-chip dp-notice-chip--${syncNotice.tone}`}
                  onClick={onShowIssues}
                  title={syncNotice.text}
                >
                  <AlertTriangle size={12} />
                  <span>{syncNotice.text}</span>
                </button>
              ) : null}
              {needsReauthorization && onReauthorize ? (
                <button
                  type="button"
                  className="dp-notice-chip dp-notice-chip--action"
                  onClick={onReauthorize}
                  disabled={reauthorizing}
                  title="浏览器可能已收回一次性读取许可；重新授权只读取文件，不修改内容"
                >
                  <KeyRound size={12} />
                  <span>{reauthorizing ? '等待授权…' : '重新授权'}</span>
                </button>
              ) : null}
              {themePreview ? (
                <button
                  type="button"
                  className="dp-theme-preview-chip"
                  onClick={onOpenThemeTray}
                  title={`源主题：${themePreview.source}；预览主题：${themePreview.preview}。点击打开主题面板。`}
                >
                  <span>源：{themePreview.source}</span>
                  <span aria-hidden="true">·</span>
                  <span>预览：{themePreview.preview}</span>
                </button>
              ) : null}
              {issueCount > 0 ? (
                <button
                  type="button"
                  className="dp-notice-chip"
                  onClick={onShowIssues}
                  title="查看兼容性与渲染提示"
                >
                  <AlertTriangle size={12} />
                  <span>{issueCount} 条提示</span>
                </button>
              ) : null}
              {showAssociateFolder ? (
                <button
                  type="button"
                  className="dp-notice-chip dp-notice-chip--action"
                  onClick={onAssociateFolder}
                  title="选择当前 Markdown 直接所在的文件夹，用其中的媒体资源建立工作区"
                >
                  <FolderOpen size={12} />
                  <span>选择所在文件夹</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {menuOpen ? (
          <div ref={menuRef} className="dp-file-menu" role="menu" aria-label="文档菜单">
            <button type="button" role="menuitem" onClick={onOpenFile}>
              <FileText size={15} />
              <span>打开 Markdown 文件…</span>
            </button>
            <button type="button" role="menuitem" onClick={onOpenFolder}>
              <FolderOpen size={15} />
              <span>打开文件夹…</span>
            </button>
            {showAssociateFolder ? (
              <button type="button" role="menuitem" onClick={onAssociateFolder}>
                <FolderOpen size={15} />
                <span>选择所在文件夹…</span>
              </button>
            ) : null}
            <button type="button" role="menuitem" onClick={onReload} disabled={!hasDocument}>
              <RotateCw size={15} />
              <span>重新载入</span>
            </button>
            {workspaceDocuments.length > 1 ? (
              <>
                <div className="dp-menu-divider" role="separator" />
                <div className="dp-menu-label">当前工作区</div>
                {workspaceDocuments.map((document) => (
                  <button
                    key={document.path}
                    type="button"
                    role="menuitem"
                    className={document.active ? 'is-current-document' : undefined}
                    disabled={document.active}
                    onClick={() => onSelectWorkspaceDocument?.(document.path)}
                    title={`切换到 ${document.path}`}
                  >
                    <FileText size={15} />
                    <span>{document.name}</span>
                  </button>
                ))}
              </>
            ) : null}
            {recentWorkspaces.length > 0 ? (
              <>
                <div className="dp-menu-divider" role="separator" />
                <div className="dp-menu-label">最近工作区</div>
                {recentWorkspaces.slice(0, 5).map((workspace) => (
                  <button
                    key={workspace.id}
                    type="button"
                    role="menuitem"
                    onClick={() => onOpenRecentWorkspace?.(workspace.id)}
                    title={`最近文档：${workspace.lastDocumentName}`}
                  >
                    <FolderOpen size={15} />
                    <span>
                      {workspace.name}
                      {workspace.needsReauthorization
                        ? '（需重新授权）'
                        : ''}
                    </span>
                  </button>
                ))}
              </>
            ) : null}
            <div className="dp-menu-divider" role="separator" />
            <button type="button" role="menuitem" onClick={onOpenSample}>
              <Sparkles size={15} />
              <span>打开内置示例</span>
            </button>
            <button type="button" role="menuitem" onClick={onOpenHelp}>
              <span className="dp-menu-glyph" aria-hidden="true">?</span>
              <span>语法速查与帮助</span>
            </button>
          </div>
        ) : null}
      </div>

      <div className="dp-topbar-center">
        <button
          type="button"
          className="dp-play-button"
          onClick={onPlay}
          disabled={!canPlay}
          aria-label="从当前页开始放映"
          title="从当前页开始放映"
        >
          <Play size={19} fill="currentColor" strokeWidth={1.4} />
        </button>
      </div>

      <div className="dp-topbar-right">
        <button
          type="button"
          className={`dp-icon-button${themeTrayOpen ? ' is-active' : ''}`}
          onClick={onOpenThemeTray}
          disabled={!hasDocument}
          aria-label="主题"
          aria-haspopup="dialog"
          aria-expanded={themeTrayOpen}
          title="主题"
        >
          <Palette size={18} strokeWidth={1.8} />
        </button>
        <button
          type="button"
          className={`dp-icon-button${drawerOpen ? ' is-active' : ''}`}
          onClick={onOpenDrawer}
          aria-label="设置与主题编辑"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          title="设置与主题编辑"
        >
          <SlidersHorizontal size={18} strokeWidth={1.8} />
        </button>
        <div className="dp-view-toggle" role="group" aria-label="查看方式">
          <button
            type="button"
            className={`dp-icon-button${viewMode === 'grid' ? ' is-active' : ''}`}
            onClick={() => onSetViewMode('grid')}
            disabled={!hasDocument}
            aria-label="全片网格视图"
            aria-pressed={viewMode === 'grid'}
            title="全片网格（Space）"
          >
            <LayoutGrid size={18} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className={`dp-icon-button${viewMode === 'single' ? ' is-active' : ''}`}
            onClick={() => onSetViewMode('single')}
            disabled={!hasDocument}
            aria-label="单页查看"
            aria-pressed={viewMode === 'single'}
            title="单页查看（Space）"
          >
            <Square size={17} strokeWidth={1.8} />
          </button>
        </div>
        <button
          type="button"
          className={`dp-icon-button${exportOpen ? ' is-active' : ''}`}
          onClick={onOpenExport}
          disabled={!hasDocument}
          aria-label="导出"
          aria-haspopup="dialog"
          aria-expanded={exportOpen}
          title="导出"
        >
          <Share2 size={18} strokeWidth={1.8} />
        </button>
      </div>
    </header>
  );
}
