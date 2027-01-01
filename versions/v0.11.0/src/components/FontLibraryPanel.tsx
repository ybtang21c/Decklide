import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, FileUp, RefreshCw, Search, Trash2 } from 'lucide-react';
import { useFontRuntime } from '../fonts/useFontRuntime';
import {
  authorizeLocalFonts,
  importFontFile,
  isLocalFontAccessSupported,
  removeImportedFont,
} from '../fonts/runtime';

interface FontLibraryPanelProps {
  compact?: boolean;
}

export function FontLibraryPanel({ compact = false }: FontLibraryPanelProps) {
  const runtime = useFontRuntime();
  const [search, setSearch] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [busy, setBusy] = useState<'local' | 'import' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const supportsLocalFonts = isLocalFontAccessSupported();

  const filteredSystemFonts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return runtime.systemFonts;
    return runtime.systemFonts.filter(
      (font) =>
        font.family.toLowerCase().includes(query) ||
        (font.style ?? '').toLowerCase().includes(query),
    );
  }, [runtime.systemFonts, search]);

  const handleAuthorize = async (): Promise<void> => {
    setBusy('local');
    setMessage(null);
    const result = await authorizeLocalFonts();
    setBusy(null);
    if (result.ok) {
      setMessage({
        tone: 'ok',
        text: `已读取 ${result.count ?? 0} 个本机字体家族。只在本机使用，不会上传。`,
      });
    } else {
      setMessage({ tone: 'error', text: result.error ?? '无法读取本机字体。' });
    }
  };

  const handleImport = async (file: File): Promise<void> => {
    if (!legalAccepted) return;
    setBusy('import');
    setMessage(null);
    const result = await importFontFile(file);
    setBusy(null);
    if (result.ok && result.font) {
      setMessage({
        tone: 'ok',
        text: `已导入“${result.font.family}”。它会保存在本机字体库中，不会打包进主题或 HTML 导出。`,
      });
      setLegalAccepted(false);
    } else {
      setMessage({ tone: 'error', text: result.error ?? '字体导入失败。' });
    }
  };

  const handleRemove = async (id: string): Promise<void> => {
    setBusy('import');
    setMessage(null);
    const result = await removeImportedFont(id);
    setBusy(null);
    if (!result.ok) {
      setMessage({ tone: 'error', text: result.error ?? '移除字体失败。' });
    } else {
      setMessage({
        tone: 'ok',
        text: '已从本机字体库移除；引用它的主题将显示内置回退，不会被自动改写。',
      });
    }
  };

  const unavailableImported = new Set(
    runtime.importedFonts
      .filter((font) => !runtime.loadedImportedFontIds.includes(font.id))
      .map((font) => font.id),
  );

  return (
    <section className={`dp-font-library${compact ? ' dp-font-library--compact' : ''}`}>
      <div className="dp-section-heading-row">
        <div>
          <span className="dp-section-eyebrow">字体</span>
          <h3>本机与导入字体</h3>
        </div>
        <span className="dp-source-pill">
          {runtime.ready ? `${runtime.systemFonts.length} 个本机家族` : '正在载入…'}
        </span>
      </div>
      <p className="dp-muted-text">
        本机字体需要浏览器提供 Local Font Access API、安全上下文与用户显式授权；可改用导入字体文件，字体保存在当前浏览器的本地字体库。
        字体不会上传，也不会写入 Markdown 或主题文件。
      </p>

      <div className="dp-font-library-actions">
        <button
          type="button"
          className="dp-button"
          onClick={() => void handleAuthorize()}
          disabled={!supportsLocalFonts || busy !== null}
          title={
            supportsLocalFonts
              ? '在本机读取并列出已安装字体'
              : '当前浏览器不支持本机字体枚举；可改用导入字体文件'
          }
        >
          <RefreshCw size={15} className={busy === 'local' ? 'dp-spin' : undefined} />
          {busy === 'local'
            ? '正在读取…'
            : runtime.systemFonts.length > 0
              ? '刷新本机字体'
              : '读取本机字体'}
        </button>
        <span className="dp-muted-text dp-small-print">
          {supportsLocalFonts
            ? '权限只在本机读取时请求；拒绝后仍可导入字体文件。'
            : '当前浏览器不支持本机字体枚举，请使用下方导入字体库。'}
        </span>
      </div>

      {runtime.systemFonts.length > 0 ? (
        <div className="dp-font-library-system">
          <div className="dp-font-library-search">
            <Search size={14} aria-hidden="true" />
            <input
              className="dp-input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索本机字体家族"
              aria-label="搜索本机字体家族"
            />
          </div>
          <div className="dp-font-library-list" aria-label="已授权的本机字体">
            {filteredSystemFonts.length === 0 ? (
              <p className="dp-muted-text">没有匹配的本机字体。</p>
            ) : (
              filteredSystemFonts.map((font) => (
                <div className="dp-font-library-item" key={font.family}>
                  <span>{font.family}</span>
                  {font.style ? <small>{font.style}</small> : null}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      <div className="dp-font-library-import">
        <h4>导入字体库</h4>
        <p className="dp-muted-text dp-small-print">
          支持 .ttf、.otf、.woff、.woff2 单字体文件。导入前请确认你拥有使用和存储该字体的合法权利。
        </p>
        <label className="dp-font-library-consent">
          <input
            type="checkbox"
            checked={legalAccepted}
            onChange={(event) => setLegalAccepted(event.target.checked)}
          />
          <span>我确认拥有使用并存储所选字体的合法权利</span>
        </label>
        <div className="dp-font-library-actions">
          <button
            type="button"
            className="dp-button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!legalAccepted || busy !== null}
          >
            <FileUp size={15} />
            {busy === 'import' ? '正在处理…' : '选择字体文件'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleImport(file);
              event.target.value = '';
            }}
          />
          <span className="dp-muted-text dp-small-print">
            字体库仅存于当前浏览器，不随主题或 HTML 导出打包。
          </span>
        </div>
      </div>

      {runtime.importedFonts.length > 0 ? (
        <div className="dp-font-library-list" aria-label="导入字体库">
          {runtime.importedFonts.map((font) => {
            const available = !unavailableImported.has(font.id);
            return (
              <div className="dp-font-library-item" key={font.id}>
                <span>
                  {font.family}
                  <small>
                    {font.style} · {font.fileName}
                    {available ? '' : ' · 不可用'}
                  </small>
                </span>
                <button
                  type="button"
                  className="dp-icon-button"
                  onClick={() => void handleRemove(font.id)}
                  disabled={busy !== null}
                  aria-label={`移除导入字体 ${font.family}`}
                  title="从本机字体库移除"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="dp-muted-text dp-small-print">尚未导入字体。</p>
      )}

      {runtime.errors.length > 0 ? (
        <div className="dp-inline-alert" role="status">
          <AlertTriangle size={14} />
          <span>{runtime.errors.join(' ')}</span>
        </div>
      ) : null}
      {message ? (
        <div
          className={`dp-inline-alert${message.tone === 'error' ? ' dp-inline-alert--error' : ''}`}
          role="status"
        >
          {message.tone === 'error' ? <AlertTriangle size={14} /> : null}
          <span>{message.text}</span>
        </div>
      ) : null}
      <p className="dp-muted-text dp-small-print">
        导出 HTML/PDF 不会自动携带本机或导入字体文件；缺少字体的设备会使用同一角色的内置回退。
        PDF 由浏览器打印生成，浏览器可能嵌入实际使用的字形，相关许可提示会在导出时说明。
      </p>
    </section>
  );
}
