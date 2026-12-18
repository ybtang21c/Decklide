import { useEffect, useMemo, useRef, useState } from 'react';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme, ThemeValidationError } from '../themes/schema';
import { describeThemeJsonError, parseThemeJson } from '../themes/schema';
import { isThemeNameAvailable } from '../themes/custom';
import type { RenderEnv } from '../markdown/env';
import { CodeEditor, type CodeEditorHandle } from './CodeEditor';
import { SlideCanvas } from './SlideCanvas';
import { SlideFrame } from './SlideFrame';
import { Modal } from './Modal';

interface ThemeCodeModalProps {
  initialTheme: DeckTheme;
  mode: 'create' | 'edit';
  existingCustomThemes: DeckTheme[];
  deck: Deck;
  slide: Slide | undefined;
  renderEnv: RenderEnv;
  baseWidth: number;
  baseHeight: number;
  onClose: () => void;
  onApplyDraft: (theme: DeckTheme) => void;
  onSave: (theme: DeckTheme) => void;
  onSaveAsNew: (theme: DeckTheme) => void;
}

export function ThemeCodeModal({
  initialTheme,
  mode,
  existingCustomThemes,
  deck,
  slide,
  renderEnv,
  baseWidth,
  baseHeight,
  onClose,
  onApplyDraft,
  onSave,
  onSaveAsNew,
}: ThemeCodeModalProps) {
  const [code, setCode] = useState(() => JSON.stringify(initialTheme, null, 2));
  const [previewTheme, setPreviewTheme] = useState<DeckTheme>(initialTheme);
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const parsed = useMemo(() => parseThemeJson(code), [code]);

  useEffect(() => {
    if (parsed.ok) setPreviewTheme(parsed.theme);
  }, [parsed]);

  const errors: ThemeValidationError[] = parsed.ok
    ? []
    : parsed.errors.map((error) => describeThemeJsonError(code, error));

  if (parsed.ok && parsed.theme.id !== initialTheme.id) {
    errors.push({
      path: 'id',
      message: 'id 为只读元数据，不能在编辑器中修改。',
    });
  }

  if (
    parsed.ok &&
    !isThemeNameAvailable(parsed.theme.name, existingCustomThemes, {
      allowExistingCustomId: initialTheme.id,
    })
  ) {
    errors.push({
      path: 'name',
      message: '主题名与内置主题或现有自定义主题冲突，请换一个名称。',
    });
  }

  const canApply = errors.length === 0 && parsed.ok;

  const formatCode = (): void => {
    if (!parsed.ok) return;
    setCode(JSON.stringify(parsed.theme, null, 2));
  };

  return (
    <Modal
      title="高级：编辑主题 JSON"
      subtitle="主题是可校验的语义化 JSON，不是任意 CSS/JS。可视化表单与本编辑器使用同一模型和未保存状态。"
      onClose={onClose}
      className="theme-editor-modal"
      footer={
        <>
          <button type="button" className="btn btn--soft" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn--soft"
            disabled={!canApply}
            onClick={() => {
              if (parsed.ok && errors.length === 0) onApplyDraft(parsed.theme);
            }}
            title="把代码修改带回可视化表单，暂不写入主题库"
          >
            应用到表单
          </button>
          {mode === 'edit' ? (
            <button
              type="button"
              className="btn btn--soft"
              disabled={!canApply}
              onClick={() => {
                if (parsed.ok && errors.length === 0) onSaveAsNew(parsed.theme);
              }}
            >
              另存为新主题
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canApply}
            onClick={() => {
              if (parsed.ok && errors.length === 0) onSave(parsed.theme);
            }}
          >
            保存主题
          </button>
        </>
      }
    >
      <div className="theme-editor-grid">
        <div className="theme-editor-code-column">
          <div className="theme-editor-toolbar">
            <div>
              <span className="eyebrow">主题代码 · 高级</span>
              <span className="theme-editor-filename">.theme.json</span>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={formatCode}
              disabled={!parsed.ok}
            >
              格式化 JSON
            </button>
          </div>
          <div className="theme-editor-code">
            <CodeEditor
              ref={editorRef}
              value={code}
              onChange={setCode}
              language="json"
              ariaLabel="主题 JSON 代码编辑器"
            />
          </div>
          <div className="theme-editor-footerline">
            <span>id / format / schemaVersion 只读；名称、字体与样式字段可编辑。</span>
            <span>{errors.length === 0 ? 'JSON 有效' : `${errors.length} 个问题`}</span>
          </div>
        </div>

        <aside className="theme-editor-preview-column">
          <div className="theme-editor-toolbar">
            <div>
              <span className="eyebrow">实时预览</span>
              <span className="theme-editor-filename">{previewTheme.name}</span>
            </div>
            <span className={`pill ${errors.length > 0 ? 'pill--warning' : 'pill--quiet'}`}>
              {errors.length > 0 ? '代码暂不可保存' : '已验证'}
            </span>
          </div>
          <div className="theme-editor-preview-stage">
            {slide ? (
              <SlideFrame baseWidth={baseWidth} baseHeight={baseHeight} fit="contain">
                <SlideCanvas
                  deck={deck}
                  slide={slide}
                  theme={previewTheme}
                  baseWidth={baseWidth}
                  baseHeight={baseHeight}
                  renderEnv={renderEnv}
                />
              </SlideFrame>
            ) : (
              <div className="theme-preview-empty">当前没有可预览的幻灯片。</div>
            )}
          </div>

          <div className="theme-editor-errors" aria-live="polite">
            {errors.length === 0 ? (
              <p className="theme-editor-ok">JSON 通过校验。</p>
            ) : (
              <ul>
                {errors.slice(0, 20).map((error, index) => (
                  <li key={`${error.path}-${index}`}>
                    <button
                      type="button"
                      className="theme-error-link"
                      onClick={() => {
                        if (error.path === '$') editorRef.current?.focus();
                        else editorRef.current?.focus();
                      }}
                      title="聚焦代码编辑器"
                    >
                      <code>{error.path}</code>
                    </button>
                    <span>{error.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!parsed.ok ? (
            <p className="theme-editor-last-valid">
              当前 JSON 无效，预览暂保留上一次有效的主题结果。
            </p>
          ) : null}
        </aside>
      </div>
    </Modal>
  );
}
