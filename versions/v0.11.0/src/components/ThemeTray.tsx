import { useEffect, useRef } from 'react';
import { Pencil, RotateCcw, X } from 'lucide-react';
import { BUILTIN_FAMILIES } from '../themes/builtins';
import type { BuiltinThemeEntry } from '../themes/builtins';
import type { ResolvedTheme } from '../themes/custom';
import type { DeckTheme } from '../themes/schema';

interface ThemeTrayProps {
  sourceTheme: ResolvedTheme;
  effectiveTheme: ResolvedTheme;
  hasPreview: boolean;
  customThemes: DeckTheme[];
  onPreviewBuiltin: (entry: BuiltinThemeEntry) => void;
  onPreviewCustom: (theme: DeckTheme) => void;
  onRestoreSource: () => void;
  onOpenEditor: () => void;
  onClose: () => void;
}

function themeGradient(theme: DeckTheme): string {
  return `linear-gradient(135deg, ${theme.styles.background.color} 0 58%, ${theme.styles.header.color} 58% 100%)`;
}

export function ThemeTray({
  sourceTheme,
  effectiveTheme,
  hasPreview,
  customThemes,
  onPreviewBuiltin,
  onPreviewCustom,
  onRestoreSource,
  onOpenEditor,
  onClose,
}: ThemeTrayProps) {
  const trayRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    trayRef.current?.querySelector<HTMLElement>('.dp-theme-swatch')?.focus({ preventScroll: true });
  }, []);

  const activeBuiltinKey =
    effectiveTheme.kind === 'builtin' || effectiveTheme.kind === 'fallback'
      ? effectiveTheme.builtin?.key
      : undefined;
  const activeCustomId =
    effectiveTheme.kind === 'custom' ? effectiveTheme.custom?.id : undefined;

  return (
    <section ref={trayRef} className="dp-theme-tray" role="dialog" aria-label="主题" data-testid="theme-tray" data-aux-root>
      <header className="dp-theme-tray-head">
        <div>
          <span className="dp-section-eyebrow">主题</span>
          <div className="dp-theme-status">
            <span>源主题：{sourceTheme.label}</span>
            {hasPreview ? (
              <span className="dp-theme-preview-label">正在预览：{effectiveTheme.label}</span>
            ) : null}
          </div>
        </div>
        <div className="dp-theme-tray-actions">
          <button
            type="button"
            className="dp-small-button"
            onClick={onRestoreSource}
            disabled={!hasPreview}
            title="恢复为源文件中的主题"
          >
            <RotateCcw size={14} />
            恢复源主题
          </button>
          <button type="button" className="dp-small-button dp-small-button--primary" onClick={onOpenEditor}>
            <Pencil size={14} />
            编辑主题
          </button>
          <button type="button" className="dp-icon-button" onClick={onClose} aria-label="关闭主题面板" title="关闭（Esc）">
            <X size={17} />
          </button>
        </div>
      </header>

      <div className="dp-theme-tray-scroll">
        <div className="dp-theme-family-grid">
          {BUILTIN_FAMILIES.map((family) => {
            const familyActive = family.variants.some((entry) => entry.key === activeBuiltinKey);
            return (
              <section
                key={family.family}
                className={`dp-theme-family${familyActive ? ' is-active' : ''}`}
              >
                <div className="dp-theme-family-title">
                  <strong>{family.family}</strong>
                  <span>{family.variants.find((entry) => entry.key === activeBuiltinKey)?.variantLabel ?? '3 个配色'}</span>
                </div>
                <div className="dp-theme-swatch-row" role="group" aria-label={`${family.family} 配色`}>
                  {family.variants.map((entry) => {
                    const active = entry.key === activeBuiltinKey;
                    return (
                      <button
                        type="button"
                        key={entry.key}
                        className={`dp-theme-swatch${active ? ' is-active' : ''}`}
                        style={{ background: themeGradient(entry.theme) }}
                        onClick={() => onPreviewBuiltin(entry)}
                        aria-label={`预览主题 ${family.family} ${entry.variantLabel}`}
                        aria-pressed={active}
                        title={`${family.family} · ${entry.variantLabel}`}
                      />
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div className="dp-theme-custom-block">
          <div className="dp-theme-custom-heading">
            <span className="dp-section-eyebrow">自定义主题</span>
            <span className="dp-muted-text">{customThemes.length ? `${customThemes.length} 套` : '还没有'}</span>
          </div>
          {customThemes.length ? (
            <div className="dp-theme-custom-list">
              {customThemes.map((theme) => {
                const active = theme.id === activeCustomId;
                return (
                  <button
                    type="button"
                    key={theme.id}
                    className={`dp-theme-custom-card${active ? ' is-active' : ''}`}
                    onClick={() => onPreviewCustom(theme)}
                    aria-pressed={active}
                    title={`预览自定义主题 ${theme.name}`}
                  >
                    <span
                      className="dp-theme-custom-preview"
                      style={{ background: themeGradient(theme) }}
                      aria-hidden="true"
                    />
                    <span className="dp-theme-custom-name">{theme.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="dp-theme-empty">
              在“设置 → 主题”中复制内置主题，或导入主题后即可在这里预览。
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
