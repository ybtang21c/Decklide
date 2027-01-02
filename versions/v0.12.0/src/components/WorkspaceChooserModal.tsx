import { FileText } from 'lucide-react';
import type { WorkspaceDocumentEntry } from '../files/fsAccess';
import { Modal } from './Modal';

interface WorkspaceChooserModalProps {
  rootName: string;
  documents: WorkspaceDocumentEntry[];
  activePath?: string;
  notice?: string;
  onChoose: (entry: WorkspaceDocumentEntry) => void;
  onClose: () => void;
}

export function WorkspaceChooserModal({
  rootName,
  documents,
  activePath,
  notice,
  onChoose,
  onClose,
}: WorkspaceChooserModalProps) {
  return (
    <Modal
      title="选择工作区文档"
      subtitle={`${rootName} · 顶层 Markdown（${documents.length}）`}
      onClose={onClose}
      footer={
        <button type="button" className="dp-button" onClick={onClose}>
          取消
        </button>
      }
      className="ds-workspace-modal"
    >
      <p className="ds-workspace-modal-note">
        Decklide 工作区只列出所选文件夹顶层的 Markdown 文档；子目录中的图片和视频仍可用于这些文档。
      </p>
      {notice ? <p className="ds-workspace-modal-note">{notice}</p> : null}
      <div className="ds-workspace-doc-list">
        {documents.map((document) => (
          <button
            key={document.path}
            type="button"
            className={`ds-workspace-doc${document.path === activePath ? ' is-active' : ''}`}
            onClick={() => onChoose(document)}
            autoFocus={document.path === activePath}
          >
            <FileText size={17} />
            <span>
              <strong>{document.name}</strong>
              <small>{document.path}</small>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
