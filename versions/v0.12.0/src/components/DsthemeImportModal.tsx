import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Info } from 'lucide-react';
import { Modal } from './Modal';
import { isThemeNameAvailable } from '../themes/custom';
import { validateThemeObject } from '../themes/schema';
import type { DeckTheme } from '../themes/schema';
import type { DsthemeReport } from '../themes/dstheme';

interface DsthemeImportModalProps {
  report: DsthemeReport;
  existingThemes: DeckTheme[];
  existingThemeId: string | null;
  existingThemeName: string | null;
  onClose: () => void;
  onConfirm: (result: { mode: 'new' | 'replace'; name: string }) => void;
}

function countLabel(count: number, noun: string): string {
  return `${count} ${noun}`;
}

function ReportList({
  title,
  items,
  empty,
  initiallyOpen = false,
}: {
  title: string;
  items: string[];
  empty: string;
  initiallyOpen?: boolean;
}) {
  return (
    <details className="ds-import-section" open={initiallyOpen}>
      <summary>
        <span>{title}</span>
        <span className="ds-import-count">{items.length}</span>
      </summary>
      {items.length > 0 ? (
        <ul className="ds-import-list">
          {items.map((item, index) => (
            <li key={`${title}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="ds-import-empty">{empty}</p>
      )}
    </details>
  );
}

function fontReasonLabel(reason: string): string {
  if (reason === 'mapped') return '映射到内置字体';
  if (reason === 'unknown-family-fallback') return '未知字体，按角色回退';
  if (reason === 'missing-family-fallback') return '缺少字体，按角色回退';
  return reason;
}

export function DsthemeImportModal({
  report,
  existingThemes,
  existingThemeId,
  existingThemeName,
  onClose,
  onConfirm,
}: DsthemeImportModalProps) {
  const canReplace = Boolean(existingThemeId && existingThemeName);
  const initialMode: 'new' | 'replace' = canReplace ? 'replace' : 'new';
  const [mode, setMode] = useState<'new' | 'replace'>(initialMode);
  const [name, setName] = useState(
    initialMode === 'replace' && existingThemeName
      ? existingThemeName
      : report.theme?.name ?? report.sourceName,
  );

  useEffect(() => {
    setMode(canReplace ? 'replace' : 'new');
    setName(
      canReplace && existingThemeName
        ? existingThemeName
        : report.theme?.name ?? report.sourceName,
    );
  }, [canReplace, existingThemeName, report]);

  const trimmedName = name.trim();
  const candidateTheme: DeckTheme | null = useMemo(
    () => (report.theme ? { ...report.theme, name: trimmedName } : null),
    [report.theme, trimmedName],
  );
  const validation = useMemo(
    () => (candidateTheme ? validateThemeObject(candidateTheme) : null),
    [candidateTheme],
  );
  const nameConflict =
    mode === 'new' &&
    trimmedName.length > 0 &&
    !isThemeNameAvailable(trimmedName, existingThemes);
  const nameError =
    mode === 'new'
      ? nameConflict
        ? '该名称与现有内置、映射或自定义主题重名，请改名后再保存。'
        : validation && !validation.ok
          ? validation.errors.find((error) => error.path === 'name')?.message ?? null
          : null
      : null;
  const canSave =
    report.errors.length === 0 &&
    Boolean(report.theme) &&
    validation?.ok === true &&
    (mode === 'replace' ? canReplace : !nameConflict);

  const baseSourceLabel = `${report.baseTheme.sourceIdentifier ?? '未提供'} / ${
    report.baseTheme.sourceVariant ?? '未提供'
  }`;
  const baseMappedLabel = `${report.baseTheme.mappedFamily} · ${
    report.baseTheme.mappedSwatch
  } / ${report.baseTheme.mappedThemeName}`;

  const footer = (
    <>
      <button type="button" className="dp-button" onClick={onClose}>
        取消
      </button>
      <button
        type="button"
        className="dp-button dp-button--primary"
        onClick={() => onConfirm({ mode, name: trimmedName })}
        disabled={!canSave}
      >
        {mode === 'replace' && existingThemeName
          ? `替换“${existingThemeName}”`
          : '保存到主题库'}
      </button>
    </>
  );

  return (
    <Modal
      title="导入 .dstheme"
      subtitle={`${report.fileName} · 保存前请检查映射报告`}
      onClose={onClose}
      footer={footer}
      className="ds-import-modal"
    >
      {report.errors.length > 0 ? (
        <div className="ds-import-intro">
          <p>此文件未通过 .dstheme 转换，请检查下面的错误；没有生成可保存的主题。</p>
        </div>
      ) : (
        <div className="ds-import-intro">
          <p>
            此文件已转换为 Decklide 自定义主题；保存后只写入浏览器本地主题库，不写回
            .dstheme，也不改写 Markdown 源文件。
          </p>
          <p className="ds-import-legal">
            有限单向导入：不导出 .dstheme，不复制 Deckset 的内置主题、字体、图标或模板，也不代表官方兼容认证。
          </p>
        </div>
      )}

      {report.errors.length > 0 ? (
        <div className="ds-import-errors" role="alert">
          <div className="ds-import-errors-head">
            <AlertTriangle size={16} />
            <strong>文件无法转换</strong>
          </div>
          <ul>
            {report.errors.map((error, index) => (
              <li key={`error-${index}`}>{error}</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className="ds-import-summary">
            <div>
              <span>基础主题映射</span>
              <strong>{baseSourceLabel}</strong>
              <small>{baseMappedLabel}</small>
            </div>
            <div>
              <span>来源名称 / identifier</span>
              <strong>{report.sourceName || '未提供'}</strong>
              <small>{report.sourceIdentifier ?? '未提供 identifier'}</small>
            </div>
          </div>

          {report.unsupported.length > 0 ? (
            <div className="ds-import-notice">
              <div className="ds-import-notice-head">
                <Info size={15} />
                <strong>未完整映射</strong>
              </div>
              <ul>
                {report.unsupported.map((item, index) => (
                  <li key={`unsupported-${index}`}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="ds-import-settings">
            {canReplace ? (
              <div className="ds-import-mode" role="radiogroup" aria-label="导入方式">
                <label className="ds-import-radio">
                  <input
                    type="radio"
                    name="dstheme-import-mode"
                    checked={mode === 'replace'}
                    onChange={() => {
                      setMode('replace');
                      if (existingThemeName) setName(existingThemeName);
                    }}
                  />
                  <span>
                    <strong>替换现有导入主题</strong>
                    <small>
                      保留“{existingThemeName}”这个库内名称和 ID，用本次映射结果更新它。
                    </small>
                  </span>
                </label>
                <label className="ds-import-radio">
                  <input
                    type="radio"
                    name="dstheme-import-mode"
                    checked={mode === 'new'}
                    onChange={() => setMode('new')}
                  />
                  <span>
                    <strong>另存为新主题</strong>
                    <small>生成新的 ID；因为名称冲突，必须填写一个新的主题名称。</small>
                  </span>
                </label>
              </div>
            ) : null}
            {mode === 'new' ? (
              <label className="ds-import-name-field">
                <span>导入后的主题名称</span>
                <input
                  className={`dp-input${nameError ? ' has-error' : ''}`}
                  value={name}
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? 'dstheme-name-error' : undefined}
                  autoComplete="off"
                />
                {nameError ? (
                  <small id="dstheme-name-error" className="ds-import-field-error">
                    {nameError}
                  </small>
                ) : (
                  <small>名称在所有内置、映射和自定义主题中必须唯一。</small>
                )}
              </label>
            ) : (
              <p className="ds-import-replace-note">
                将替换现有主题“{existingThemeName}”，保留其名称和 ID；其他自定义主题不受影响。
              </p>
            )}
          </div>

          <div className="ds-import-report">
            <div className="ds-import-report-head">
              <span className="dp-section-eyebrow">IMPORT REPORT</span>
              <strong>映射报告</strong>
            </div>
            <ReportList
              title="已映射字段"
              items={report.mapped}
              empty="没有识别到可映射字段。"
              initiallyOpen
            />
            <ReportList
              title="使用基础主题补齐"
              items={report.defaults}
              empty="没有额外的默认补齐。"
            />
            <details className="ds-import-section" open>
              <summary>
                <span>本机字体匹配</span>
                <span className="ds-import-count">{report.localFontMatches.length}</span>
              </summary>
              {report.localFontMatches.length > 0 ? (
                <ul className="ds-import-font-list">
                  {report.localFontMatches.map((item, index) => (
                    <li key={`local-font-${index}`}>
                      <span className="ds-import-font-style">
                        {item.styleKey} · {item.role}
                      </span>
                      <span className="ds-import-font-pair">
                        {item.source}
                        <ArrowRight size={12} />
                        {item.family}
                      </span>
                      <small>
                        本机字体优先；不可用时回退到“{item.fallback}”
                      </small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ds-import-empty">
                  未使用本机字体（需先在字体设置中显式授权；本机未匹配时使用内置回退）。
                </p>
              )}
            </details>
            <details className="ds-import-section" open>
                <summary>
                  <span>字体替换</span>
                  <span className="ds-import-count">{report.fontSubstitutions.length}</span>
                </summary>
                {report.fontSubstitutions.length > 0 ? (
                  <ul className="ds-import-font-list">
                    {report.fontSubstitutions.map((item, index) => (
                      <li key={`font-${index}`}>
                        <span className="ds-import-font-style">
                          {item.styleKey} · {item.role}
                        </span>
                        <span className="ds-import-font-pair">
                          {item.source}
                          <ArrowRight size={12} />
                          {item.target}
                        </span>
                        <small>{fontReasonLabel(item.reason)}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ds-import-empty">未检测到需要替换的字体。</p>
                )}
            </details>
            <ReportList
              title="忽略的字段"
              items={report.ignored}
              empty="没有忽略字段。"
            />
            <ReportList
              title="未知/不支持内容"
              items={report.unsupported}
              empty="没有额外的未知内容。"
            />
            <ReportList
              title="质量警告"
              items={report.warnings}
              empty="没有质量警告。"
            />
          </div>

          <div className="ds-import-footer-note">
            <CheckCircle2 size={14} />
            <span>
              本机字体仅在已授权且可确定匹配时记录引用；未匹配时使用随应用分发的内置回退。字体文件不会被复制或打包。
            </span>
          </div>
        </>
      )}
    </Modal>
  );
}
