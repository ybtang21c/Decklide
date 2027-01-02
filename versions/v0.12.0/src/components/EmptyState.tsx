import { FileText, FolderOpen, KeyRound, Sparkles, Trash2 } from 'lucide-react';

interface EmptyStateProps {
  supportsFolderPicker: boolean;
  supportsAutoRefresh: boolean;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onOpenSample: () => void;
  recentWorkspaces?: Array<{
    id: string;
    name: string;
    lastDocumentName: string;
    needsReauthorization?: boolean;
  }>;
  onOpenRecentWorkspace?: (id: string) => void;
  onRemoveRecentWorkspace?: (id: string) => void;
}

export function EmptyState({
  supportsFolderPicker,
  supportsAutoRefresh,
  onOpenFile,
  onOpenFolder,
  onOpenSample,
  recentWorkspaces = [],
  onOpenRecentWorkspace,
  onRemoveRecentWorkspace,
}: EmptyStateProps) {
  const hasReauth = recentWorkspaces.some((workspace) => workspace.needsReauthorization);

  return (
    <div className="dp-empty-state">
      <div className="dp-empty-mark" aria-hidden="true">
        <img src="/icons/favicon.svg" alt="" />
      </div>
      <h1>打开一份演示</h1>
      <p className="dp-empty-copy">编辑在外部 Markdown 编辑器中完成，Decklide 只读查看并实时刷新。</p>
      <div className="dp-empty-actions">
        <button type="button" className="dp-button dp-button--primary" onClick={onOpenFile}>
          <FileText size={17} />
          打开文件
        </button>
        <button
          type="button"
          className="dp-button"
          onClick={onOpenFolder}
          title={supportsFolderPicker ? '打开包含 Markdown 与资源的文件夹' : '通过文件夹选择器读取文件'}
        >
          <FolderOpen size={17} />
          打开文件夹
        </button>
        <button type="button" className="dp-button dp-button--quiet" onClick={onOpenSample}>
          <Sparkles size={16} />
          内置示例
        </button>
      </div>
      <p className="dp-empty-hint">
        {supportsAutoRefresh
          ? 'Chrome、Edge、Chromium 或 Vivaldi 中打开文件句柄后，外部保存会自动刷新；也可以随时手动重新载入。'
          : '当前浏览器不支持持续监听；外部保存后请手动重新载入。'}
      </p>
      <p className="dp-empty-hint dp-empty-hint--subtle">
        也可以把 Markdown 文件或文件夹拖到这里。
      </p>
      {hasReauth ? (
        <p className="dp-empty-hint dp-empty-hint--subtle">
          部分最近工作区需要重新授权。浏览器可能收回了一次性读取许可；点击“重新授权”后可继续，不会修改磁盘文件。
        </p>
      ) : null}
      {recentWorkspaces.length > 0 ? (
        <section className="dp-recent-workspaces" aria-label="最近工作区">
          <h2>最近工作区</h2>
          <div className="dp-recent-list">
            {recentWorkspaces.map((workspace) => (
              <div className="dp-recent-item" key={workspace.id}>
                <button
                  type="button"
                  className="dp-recent-main"
                  onClick={() => onOpenRecentWorkspace?.(workspace.id)}
                  title={`打开工作区：${workspace.name}`}
                >
                  <FolderOpen size={16} />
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
                    title="重新授权并打开该工作区；只请求读取权限，不修改文件"
                  >
                    <KeyRound size={13} />
                    <span>重新授权</span>
                  </button>
                ) : null}
                {onRemoveRecentWorkspace ? (
                  <button
                    type="button"
                    className="dp-icon-button dp-icon-button--small"
                    onClick={() => onRemoveRecentWorkspace(workspace.id)}
                    aria-label={`移除最近工作区 ${workspace.name}`}
                    title="移除最近工作区"
                  >
                    <Trash2 size={14} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
