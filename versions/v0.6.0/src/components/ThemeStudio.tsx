import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, RefObject } from 'react';
import {
  Code,
  Download,
  FileUp,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DeckTheme,
  LocalFontRef,
  ThemeAlignment,
  ThemeFontStyle,
  ThemeLetterCase,
  ThemeUnderline,
  ThemeValidationError,
} from '../themes/schema';
import {
  cloneTheme,
  FONT_MANIFEST,
} from '../themes/schema';
import type { ResolvedTheme } from '../themes/custom';
import type { ThemeDraft } from '../types/viewer';
import { useFontRuntime } from '../fonts/useFontRuntime';
import { resolveLocalFontCssFamily } from '../fonts/runtime';
import { FontLibraryPanel } from './FontLibraryPanel';

interface ThemeStudioProps {
  draft: ThemeDraft | null;
  effectiveResolved: ResolvedTheme;
  sourceResolved: ResolvedTheme;
  customThemes: DeckTheme[];
  importedThemeIds?: string[];
  errors: ThemeValidationError[];
  hasPreview: boolean;
  onDraftChange: (theme: DeckTheme) => void;
  onSave: () => void;
  onSaveAsNew: () => void;
  onDiscard: () => void;
  onCopyBuiltin: () => void;
  onOpenCode: () => void;
  onRestoreSource: () => void;
  onEditCustom: (theme: DeckTheme) => void;
  onPreviewCustom: (theme: DeckTheme) => void;
  onExportTheme: (theme: DeckTheme) => void;
  onDeleteTheme: (theme: DeckTheme) => void;
  onImportJson: (file: File) => void;
  onImportDstheme: (file: File) => void;
}

type TextStyleKey =
  | 'text'
  | 'textStrong'
  | 'textEmphasis'
  | 'header'
  | 'quote'
  | 'quoteAuthor'
  | 'link'
  | 'list'
  | 'footer'
  | 'slideNumber';

interface SectionDef {
  id: string;
  label: string;
  styleKey?: string;
}

const SECTIONS: SectionDef[] = [
  { id: 'fonts', label: '字体' },
  { id: 'background', label: '背景', styleKey: 'background' },
  { id: 'text', label: '正文', styleKey: 'text' },
  { id: 'textStrong', label: '加粗', styleKey: 'textStrong' },
  { id: 'textEmphasis', label: '强调', styleKey: 'textEmphasis' },
  { id: 'header', label: '标题', styleKey: 'header' },
  { id: 'quote', label: '引用', styleKey: 'quote' },
  { id: 'quoteAuthor', label: '引用作者', styleKey: 'quoteAuthor' },
  { id: 'link', label: '链接', styleKey: 'link' },
  { id: 'list', label: '列表', styleKey: 'list' },
  { id: 'math', label: '公式', styleKey: 'math' },
  { id: 'footer', label: '页脚', styleKey: 'footer' },
  { id: 'slideNumber', label: '页码', styleKey: 'slideNumber' },
];

const TEXT_STYLE_KEYS: TextStyleKey[] = [
  'text',
  'textStrong',
  'textEmphasis',
  'header',
  'quote',
  'quoteAuthor',
  'link',
  'list',
  'footer',
  'slideNumber',
];

const FONT_ROLE_LABELS: Record<string, string> = {
  body: '正文字体',
  bodyCjk: '正文中文回退',
  math: '数学字体',
  mathCjk: '数学中文回退',
  code: '代码字体',
  header: '标题字体',
  headerCjk: '标题中文回退',
  link: '链接字体',
  quote: '引用字体',
  quoteAuthor: '引用作者字体',
};

const REQUIRED_FONT_ROLES = ['body', 'bodyCjk', 'math', 'mathCjk', 'code'];
const OPTIONAL_FONT_ROLES = ['header', 'headerCjk', 'link', 'quote', 'quoteAuthor'];

const FIELD_LABELS: Record<string, string> = {
  font: '字体角色',
  fontWeight: '字重',
  fontStyle: '字型',
  color: '颜色',
  alignment: '对齐',
  lineHeight: '行高（倍率）',
  textScale: '字号倍率',
  letterCase: '字母大小写',
  underline: '下划线',
  bulletCharacter: '列表符号',
  bulletColor: '符号颜色',
  bulletIndent: '符号缩进',
  orderedBulletIndent: '有序列表缩进',
};

const ALIGN_OPTIONS: Array<{ value: ThemeAlignment; label: string }> = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中' },
  { value: 'right', label: '右对齐' },
];
const FONT_STYLE_OPTIONS: Array<{ value: ThemeFontStyle; label: string }> = [
  { value: 'normal', label: '正常' },
  { value: 'italic', label: '斜体' },
];
const LETTER_CASE_OPTIONS: Array<{ value: ThemeLetterCase; label: string }> = [
  { value: 'default', label: '保持原文' },
  { value: 'upper', label: '全部大写' },
  { value: 'title', label: '标题大小写' },
];
const UNDERLINE_OPTIONS: Array<{ value: ThemeUnderline; label: string }> = [
  { value: 'none', label: '无' },
  { value: 'single', label: '单线' },
  { value: 'thick', label: '粗线' },
  { value: 'double', label: '双线' },
];

function colorToPicker(value: string): string {
  const hex = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/i.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (context) {
        context.fillStyle = '#000000';
        context.fillStyle = hex;
        const result = context.fillStyle;
        if (/^#[0-9a-f]{6}$/i.test(result)) return result;
      }
    } catch {
      // A non-hex color cannot be represented by input[type=color].
    }
  }
  return '#000000';
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  error,
}: {
  label: string;
  value: number | undefined;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  error?: string;
}) {
  return (
    <label className="dp-field">
      <span className="dp-field-label">{label}</span>
      <input
        className="dp-input"
        type="number"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const raw = event.target.value;
          onChange(raw === '' ? Number.NaN : Number(raw));
        }}
      />
      {error ? <span className="dp-field-error">{error}</span> : null}
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <label className="dp-field">
      <span className="dp-field-label">{label}</span>
      <span className="dp-color-field">
        <input
          type="color"
          className="dp-color-picker"
          value={colorToPicker(value)}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`${label}取色器`}
        />
        <input
          className="dp-input dp-color-text"
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
      </span>
      {error ? <span className="dp-field-error">{error}</span> : null}
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
  error,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <label className="dp-field">
      <span className="dp-field-label">{label}</span>
      <select
        className="dp-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? <span className="dp-field-error">{error}</span> : null}
    </label>
  );
}

export function ThemeStudio({
  draft,
  effectiveResolved,
  sourceResolved,
  customThemes,
  importedThemeIds = [],
  errors,
  hasPreview,
  onDraftChange,
  onSave,
  onSaveAsNew,
  onDiscard,
  onCopyBuiltin,
  onOpenCode,
  onRestoreSource,
  onEditCustom,
  onPreviewCustom,
  onExportTheme,
  onDeleteTheme,
  onImportJson,
  onImportDstheme,
}: ThemeStudioProps) {
  const [activeSection, setActiveSection] = useState<string>('background');
  const fontRuntime = useFontRuntime();
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const dsthemeInputRef = useRef<HTMLInputElement | null>(null);
  const libraryRef = useRef<HTMLDetailsElement | null>(null);

  const theme = draft?.theme ?? effectiveResolved.theme;
  const isBuiltin = effectiveResolved.kind !== 'custom';
  const activeId = draft?.theme.id ?? effectiveResolved.theme.id;

  useEffect(() => {
    setActiveSection('background');
  }, [activeId]);

  const errorsByPath = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const error of errors) {
      const list = map.get(error.path) ?? [];
      list.push(error.message);
      map.set(error.path, list);
    }
    return map;
  }, [errors]);

  const errorsFor = (path: string): string | undefined =>
    errorsByPath.get(path)?.[0];

  const errorsUnder = (prefix: string): ThemeValidationError[] =>
    errors.filter((error) => error.path === prefix || error.path.startsWith(`${prefix}.`));

  const updateTheme = (mutator: (next: DeckTheme) => void): void => {
    const next = cloneTheme(theme);
    mutator(next);
    onDraftChange(next);
  };

  const updateStyleValue = (styleKey: string, field: string, value: string | number): void => {
    updateTheme((next) => {
      const styles = next.styles as unknown as Record<string, Record<string, unknown>>;
      const target = styles[styleKey];
      if (target) target[field] = value;
    });
  };

  const updateFont = (role: string, family: string): void => {
    updateTheme((next) => {
      next.fonts[role] = family;
    });
  };

  const addFontRole = (role: string): void => {
    updateTheme((next) => {
      if (!(role in next.fonts)) next.fonts[role] = next.fonts.body;
    });
  };

  const localFontKey = (role: string): string => {
    const ref = theme.localFonts?.[role];
    if (!ref) return '';
    return `${ref.source}:${ref.source === 'system' ? ref.family : ref.fontId}`;
  };

  const updateLocalFont = (role: string, value: string): void => {
    updateTheme((next) => {
      if (!value) {
        if (next.localFonts) {
          const rest = { ...next.localFonts };
          delete rest[role];
          if (Object.keys(rest).length === 0) delete next.localFonts;
          else next.localFonts = rest;
        }
        return;
      }
      if (value.startsWith('system:')) {
        const family = value.slice('system:'.length);
        const info = fontRuntime.systemFonts.find((font) => font.family === family);
        const ref: LocalFontRef = {
          source: 'system',
          family,
          ...(info?.postscriptName ? { postscriptName: info.postscriptName } : {}),
          ...(info?.style ? { style: info.style } : {}),
        };
        next.localFonts = { ...(next.localFonts ?? {}), [role]: ref };
        next.schemaVersion = 2;
        return;
      }
      if (value.startsWith('library:')) {
        const fontId = value.slice('library:'.length);
        const info = fontRuntime.importedFonts.find((font) => font.id === fontId);
        const previous = next.localFonts?.[role];
        const ref: LocalFontRef = {
          source: 'library',
          fontId,
          ...(info?.family
            ? { family: info.family }
            : previous?.source === 'library' && previous.fontId === fontId && previous.family
              ? { family: previous.family }
              : {}),
          ...(info?.style
            ? { style: info.style }
            : previous?.source === 'library' && previous.fontId === fontId && previous.style
              ? { style: previous.style }
              : {}),
        };
        next.localFonts = { ...(next.localFonts ?? {}), [role]: ref };
        next.schemaVersion = 2;
      }
    });
  };

  const localFontOptions = (role: string): Array<{ value: string; label: string }> => {
    const options: Array<{ value: string; label: string }> = [
      { value: '', label: '使用内置回退（不覆盖）' },
      ...fontRuntime.systemFonts.map((font) => ({
        value: `system:${font.family}`,
        label: `本机 · ${font.family}${font.style ? ` · ${font.style}` : ''}`,
      })),
      ...fontRuntime.importedFonts.map((font) => ({
        value: `library:${font.id}`,
        label: `导入 · ${font.family}${font.style ? ` · ${font.style}` : ''}${
          fontRuntime.loadedImportedFontIds.includes(font.id) ? '' : '（不可用）'
        }`,
      })),
    ];
    const ref = theme.localFonts?.[role];
    if (ref) {
      const key = `${ref.source}:${ref.source === 'system' ? ref.family : ref.fontId}`;
      if (!options.some((option) => option.value === key)) {
        options.push({
          value: key,
          label:
            ref.source === 'system'
              ? `本机 · ${ref.family}（未授权/不可用）`
              : `导入 · ${ref.family ?? ref.fontId}（库中不存在）`,
        });
      }
    }
    return options;
  };

  const styleTabClass = (section: SectionDef): string => {
    const active = activeSection === section.id;
    const hasErrors = section.id === 'fonts'
      ? errorsUnder('fonts').length > 0 || errorsUnder('localFonts').length > 0
      : section.styleKey
        ? errorsUnder(`styles.${section.styleKey}`).length > 0
        : false;
    return `dp-style-tab${active ? ' is-active' : ''}${hasErrors ? ' has-errors' : ''}`;
  };


  const renderTextStyle = (styleKey: TextStyleKey) => {
    const style = theme.styles[styleKey];
    const fontRoles = Object.keys(theme.fonts);
    return (
      <div className="dp-field-grid">
        <SelectField
          label="字体角色"
          value={style.font}
          options={fontRoles.map((role) => ({
            value: role,
            label: `${FONT_ROLE_LABELS[role] ?? role}（${role}）`,
          }))}
          onChange={(next) => updateStyleValue(styleKey, 'font', next)}
          error={errorsFor(`styles.${styleKey}.font`)}
        />
        <NumberField
          label="字重"
          value={style.fontWeight}
          min={100}
          max={900}
          step={100}
          onChange={(next) => updateStyleValue(styleKey, 'fontWeight', next)}
          error={errorsFor(`styles.${styleKey}.fontWeight`)}
        />
        <SelectField
          label="字型"
          value={style.fontStyle}
          options={FONT_STYLE_OPTIONS}
          onChange={(next) => updateStyleValue(styleKey, 'fontStyle', next)}
          error={errorsFor(`styles.${styleKey}.fontStyle`)}
        />
        <ColorField
          label="颜色"
          value={style.color}
          onChange={(next) => updateStyleValue(styleKey, 'color', next)}
          error={errorsFor(`styles.${styleKey}.color`)}
        />
        <SelectField
          label="对齐"
          value={style.alignment}
          options={ALIGN_OPTIONS}
          onChange={(next) => updateStyleValue(styleKey, 'alignment', next)}
          error={errorsFor(`styles.${styleKey}.alignment`)}
        />
        <NumberField
          label="行高（倍率）"
          value={style.lineHeight}
          min={0.5}
          max={5}
          step={0.05}
          onChange={(next) => updateStyleValue(styleKey, 'lineHeight', next)}
          error={errorsFor(`styles.${styleKey}.lineHeight`)}
        />
        <NumberField
          label="字号倍率"
          value={style.textScale}
          min={0.25}
          max={10}
          step={0.05}
          onChange={(next) => updateStyleValue(styleKey, 'textScale', next)}
          error={errorsFor(`styles.${styleKey}.textScale`)}
        />
        <SelectField
          label="字母大小写"
          value={style.letterCase}
          options={LETTER_CASE_OPTIONS}
          onChange={(next) => updateStyleValue(styleKey, 'letterCase', next)}
          error={errorsFor(`styles.${styleKey}.letterCase`)}
        />
        {styleKey === 'link' ? (
          <SelectField
            label="下划线"
            value={theme.styles.link.underline}
            options={UNDERLINE_OPTIONS}
            onChange={(next) => updateStyleValue('link', 'underline', next)}
            error={errorsFor('styles.link.underline')}
          />
        ) : null}
        {styleKey === 'list' ? (
          <>
            <label className="dp-field">
              <span className="dp-field-label">列表符号</span>
              <input
                className="dp-input"
                value={theme.styles.list.bulletCharacter}
                onChange={(event) => updateStyleValue('list', 'bulletCharacter', event.target.value)}
              />
              {errorsFor('styles.list.bulletCharacter') ? (
                <span className="dp-field-error">{errorsFor('styles.list.bulletCharacter')}</span>
              ) : null}
            </label>
            <ColorField
              label="符号颜色"
              value={theme.styles.list.bulletColor}
              onChange={(next) => updateStyleValue('list', 'bulletColor', next)}
              error={errorsFor('styles.list.bulletColor')}
            />
            <NumberField
              label="符号缩进"
              value={theme.styles.list.bulletIndent}
              min={0}
              max={200}
              step={1}
              onChange={(next) => updateStyleValue('list', 'bulletIndent', next)}
              error={errorsFor('styles.list.bulletIndent')}
            />
            <NumberField
              label="有序列表缩进"
              value={theme.styles.list.orderedBulletIndent}
              min={0}
              max={200}
              step={1}
              onChange={(next) => updateStyleValue('list', 'orderedBulletIndent', next)}
              error={errorsFor('styles.list.orderedBulletIndent')}
            />
          </>
        ) : null}
      </div>
    );
  };

  const renderMathStyle = () => {
    const math = theme.styles.math;
    return (
      <div className="dp-field-grid">
        <ColorField
          label="颜色"
          value={math.color}
          onChange={(next) => updateStyleValue('math', 'color', next)}
          error={errorsFor('styles.math.color')}
        />
        <SelectField
          label="对齐"
          value={math.alignment}
          options={ALIGN_OPTIONS}
          onChange={(next) => updateStyleValue('math', 'alignment', next)}
          error={errorsFor('styles.math.alignment')}
        />
        <NumberField
          label="行高（倍率）"
          value={math.lineHeight}
          min={0.5}
          max={5}
          step={0.05}
          onChange={(next) => updateStyleValue('math', 'lineHeight', next)}
          error={errorsFor('styles.math.lineHeight')}
        />
        <NumberField
          label="字号倍率"
          value={math.textScale}
          min={0.25}
          max={10}
          step={0.05}
          onChange={(next) => updateStyleValue('math', 'textScale', next)}
          error={errorsFor('styles.math.textScale')}
        />
      </div>
    );
  };

  const renderFonts = () => {
    const roles = [
      ...REQUIRED_FONT_ROLES.filter((role) => role in theme.fonts),
      ...Object.keys(theme.fonts).filter((role) => !REQUIRED_FONT_ROLES.includes(role)),
    ];
    const missingOptional = OPTIONAL_FONT_ROLES.filter((role) => !(role in theme.fonts));
    return (
      <div className="dp-font-list">
        <details className="dp-font-library-collapsible">
          <summary>本机字体授权与导入字体库</summary>
          <FontLibraryPanel compact />
        </details>
        {roles.map((role) => {
          const localRef = theme.localFonts?.[role];
          const localAvailable =
            !localRef || resolveLocalFontCssFamily(localRef, fontRuntime) !== null;
          return (
            <div className="dp-font-role" data-font-role={role} key={role}>
              <div className="dp-font-role-heading">
                <span>
                  {FONT_ROLE_LABELS[role] ?? role}
                  <code>{role}</code>
                </span>
              </div>
              <label className="dp-field">
                <span className="dp-field-label">内置回退字体</span>
                <select
                  className="dp-input"
                  value={theme.fonts[role] ?? ''}
                  onChange={(event) => updateFont(role, event.target.value)}
                >
                  {FONT_MANIFEST.map((font) => (
                    <option key={font.family} value={font.family}>
                      {font.label} · {font.description}
                    </option>
                  ))}
                </select>
                {errorsFor(`fonts.${role}`) ? (
                  <span className="dp-field-error">{errorsFor(`fonts.${role}`)}</span>
                ) : null}
              </label>
              <label className="dp-field">
                <span className="dp-field-label">本机 / 导入字体覆盖（P1）</span>
                <select
                  className="dp-input"
                  value={localFontKey(role)}
                  onChange={(event) => updateLocalFont(role, event.target.value)}
                >
                  {localFontOptions(role).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {!localAvailable ? (
                  <span className="dp-field-hint">
                    当前本机/导入字体不可用；运行时将回退到上面的内置字体，不修改主题引用。
                  </span>
                ) : null}
                {errorsFor(`localFonts.${role}`) ? (
                  <span className="dp-field-error">{errorsFor(`localFonts.${role}`)}</span>
                ) : null}
              </label>
            </div>
          );
        })}
        {missingOptional.length > 0 ? (
          <div className="dp-font-add">
            <span className="dp-field-label">补充可选字体角色</span>
            <div className="dp-chip-row">
              {missingOptional.map((role) => (
                <button
                  type="button"
                  className="dp-small-button"
                  key={role}
                  onClick={() => addFontRole(role)}
                >
                  + {FONT_ROLE_LABELS[role] ?? role}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <p className="dp-muted-text dp-small-print">
          选择本机或导入字体后主题会升级为 schemaVersion 2。主题文件只保存字体引用，不保存字体文件或绝对路径；
          删除全部覆盖后仍保留 v2，只有用户在代码编辑器中明确修改版本才降回 v1。
        </p>
      </div>
    );
  };

  const renderActiveSection = () => {
    if (activeSection === 'fonts') return renderFonts();
    if (activeSection === 'background') {
      return (
        <ColorField
          label="背景颜色"
          value={theme.styles.background.color}
          onChange={(next) => updateStyleValue('background', 'color', next)}
          error={errorsFor('styles.background.color')}
        />
      );
    }
    if (activeSection === 'math') return renderMathStyle();
    if (TEXT_STYLE_KEYS.includes(activeSection as TextStyleKey)) {
      return renderTextStyle(activeSection as TextStyleKey);
    }
    return null;
  };

  const activeErrors =
    activeSection === 'fonts'
      ? [...errorsUnder('fonts'), ...errorsUnder('localFonts')]
      : errorsUnder(`styles.${activeSection}`);
  const generalErrors = errors.filter(
    (error) =>
      !error.path.startsWith('styles.') &&
      !error.path.startsWith('fonts') &&
      !error.path.startsWith('localFonts'),
  );

  return (
    <div className="dp-theme-studio">
      <div className="dp-theme-studio-heading">
        <div>
          <span className="dp-section-eyebrow">主题</span>
          <h2>{theme.name || '未命名主题'}</h2>
          <p className="dp-muted-text">
            源主题：{sourceResolved.label}
            {hasPreview ? ` · 正在预览：${draft?.theme.name ?? effectiveResolved.label}` : ''}
          </p>
        </div>
        {hasPreview ? (
          <button type="button" className="dp-small-button" onClick={onRestoreSource} title="恢复为源文件中的主题">
            <RotateCcw size={14} />
            恢复源主题
          </button>
        ) : null}
      </div>

      {isBuiltin ? (
        <>
          <div className="dp-builtin-note">
            <span className="dp-builtin-badge">内置主题 · 只读</span>
            <p>内置主题不可直接修改。复制为自定义主题后，可以在本页用可视化控件编辑，或切到高级 JSON 编辑器。</p>
            <button type="button" className="dp-button dp-button--primary" onClick={onCopyBuiltin}>
              复制为自定义主题
            </button>
          </div>
          <ThemeLibrary
            customThemes={customThemes}
            importedThemeIds={importedThemeIds}
            activeThemeId={undefined}
            onEdit={onEditCustom}
            onPreview={onPreviewCustom}
            onExport={onExportTheme}
            onDelete={onDeleteTheme}
            onImportJson={() => jsonInputRef.current?.click()}
            onImportDstheme={() => dsthemeInputRef.current?.click()}
            libraryRef={libraryRef}
          />
        </>
      ) : draft ? (
        <>
          <div className="dp-theme-actions">
            <button
              type="button"
              className="dp-button dp-button--primary"
              onClick={onSave}
              disabled={errors.length > 0}
            >
              <Save size={15} />
              保存
            </button>
            <button type="button" className="dp-button" onClick={onOpenCode}>
              <Code size={15} />
              高级 JSON
            </button>
            <button type="button" className="dp-button" onClick={onSaveAsNew} disabled={errors.length > 0}>
              <Download size={15} />
              另存为
            </button>
            <button type="button" className="dp-button dp-button--quiet" onClick={onDiscard}>
              放弃
            </button>
          </div>

          <label className="dp-field">
            <span className="dp-field-label">主题名称</span>
            <input
              className="dp-input"
              value={draft.theme.name}
              maxLength={80}
              onChange={(event) => {
                const next = cloneTheme(theme);
                next.name = event.target.value;
                onDraftChange(next);
              }}
              aria-invalid={Boolean(errorsFor('name'))}
            />
            {errorsFor('name') ? <span className="dp-field-error">{errorsFor('name')}</span> : null}
          </label>

          {errors.length > 0 ? (
            <div className="dp-error-summary" role="alert">
              <strong>{errors.length} 个字段需要修正</strong>
              <ul>
                {errors.slice(0, 6).map((error, index) => (
                  <li key={`${error.path}-${index}`}>
                    <code>{error.path}</code> {error.message}
                  </li>
                ))}
                {errors.length > 6 ? <li>还有 {errors.length - 6} 个问题。</li> : null}
              </ul>
            </div>
          ) : null}

          <div className="dp-style-tabs" role="tablist" aria-label="主题样式分类">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                role="tab"
                aria-selected={activeSection === section.id}
                className={styleTabClass(section)}
                onClick={() => setActiveSection(section.id)}
              >
                {section.label}
              </button>
            ))}
          </div>

          <div className="dp-style-panel" role="tabpanel">
            {activeErrors.length === 0 ? null : (
              <div className="dp-error-summary dp-error-summary--inline" role="status">
                {activeErrors.map((error, index) => (
                  <div key={`${error.path}-${index}`}>
                    <code>{error.path}</code> {error.message}
                  </div>
                ))}
              </div>
            )}
            {activeSection === 'fonts' ? renderFonts() : renderActiveSection()}
          </div>

          {generalErrors.length > 0 ? (
            <div className="dp-error-summary dp-error-summary--inline">
              {generalErrors.map((error, index) => (
                <div key={`${error.path}-${index}`}>
                  <code>{error.path}</code> {error.message}
                </div>
              ))}
            </div>
          ) : null}

          <ThemeLibrary
            customThemes={customThemes}
            importedThemeIds={importedThemeIds}
            activeThemeId={draft.originalId ?? undefined}
            onEdit={onEditCustom}
            onPreview={onPreviewCustom}
            onExport={onExportTheme}
            onDelete={onDeleteTheme}
            onImportJson={() => jsonInputRef.current?.click()}
            onImportDstheme={() => dsthemeInputRef.current?.click()}
            libraryRef={libraryRef}
          />
        </>
      ) : (
        <p className="dp-muted-text">请选择一个主题。</p>
      )}

      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,.theme.json,application/json"
        hidden
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const file = event.target.files?.[0];
          if (file) onImportJson(file);
          event.target.value = '';
        }}
      />
      <input
        ref={dsthemeInputRef}
        type="file"
        accept=".dstheme"
        hidden
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const file = event.target.files?.[0];
          if (file) onImportDstheme(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}

interface ThemeLibraryProps {
  customThemes: DeckTheme[];
  importedThemeIds?: string[];
  activeThemeId?: string;
  onEdit: (theme: DeckTheme) => void;
  onPreview: (theme: DeckTheme) => void;
  onExport: (theme: DeckTheme) => void;
  onDelete: (theme: DeckTheme) => void;
  onImportJson: () => void;
  onImportDstheme: () => void;
  libraryRef: RefObject<HTMLDetailsElement | null>;
}

function ThemeLibrary({
  customThemes,
  importedThemeIds = [],
  activeThemeId,
  onEdit,
  onPreview,
  onExport,
  onDelete,
  onImportJson,
  onImportDstheme,
  libraryRef,
}: ThemeLibraryProps) {
  return (
    <details className="dp-theme-library" ref={libraryRef}>
      <summary>
        主题库与导入
        <span className="dp-muted-text"> · {customThemes.length} 个自定义主题</span>
      </summary>
      <div className="dp-theme-library-body">
        <div className="dp-library-actions">
          <button type="button" className="dp-small-button" onClick={() => onImportJson()}>
            <Upload size={14} />
            导入 .theme.json
          </button>
          <button type="button" className="dp-small-button" onClick={() => onImportDstheme()}>
            <FileUp size={14} />
            导入 .dstheme
          </button>
        </div>
        {customThemes.length === 0 ? (
          <p className="dp-muted-text">还没有自定义主题。复制内置主题，或导入一个主题文件。</p>
        ) : (
          <ul className="dp-library-list">
            {customThemes.map((theme) => {
              const active = theme.id === activeThemeId;
              return (
                <li key={theme.id} className={active ? 'is-active' : undefined}>
                  <button
                    type="button"
                    className="dp-library-select"
                    onClick={() => onPreview(theme)}
                    title={`预览 ${theme.name}`}
                  >
                    <span
                      className="dp-library-swatch"
                      style={{ backgroundColor: theme.styles.background.color }}
                      aria-hidden="true"
                    />
                    <span className="dp-library-name">{theme.name}</span>
                    {importedThemeIds.includes(theme.id) ? (
                      <span className="dp-library-imported" title="从 .dstheme 单向导入">
                        导入
                      </span>
                    ) : null}
                  </button>
                  <span className="dp-library-actions-inline">
                    <button
                      type="button"
                      className="dp-icon-button dp-icon-button--small"
                      onClick={() => onEdit(theme)}
                      aria-label={`编辑 ${theme.name}`}
                      title="编辑"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="dp-icon-button dp-icon-button--small"
                      onClick={() => onExport(theme)}
                      aria-label={`导出 ${theme.name}`}
                      title="导出 JSON"
                    >
                      <Download size={14} />
                    </button>
                    <button
                      type="button"
                      className="dp-icon-button dp-icon-button--small dp-icon-button--danger"
                      onClick={() => onDelete(theme)}
                      aria-label={`删除 ${theme.name}`}
                      title="删除"
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
