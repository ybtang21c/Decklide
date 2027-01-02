import { load as parseYaml } from 'js-yaml';
import { isSafeThemeColor } from '../themes/schema';
import {
  formatCodeHighlightMarker,
  formatColumnMarker,
  formatEndColumnsMarker,
  formatSourceListNumberingMarker,
  isLayoutMarkerLine,
} from './layoutMarkers';
import { parseCodeHighlightSpec } from './codeHighlight';
import {
  blankSourceRanges,
  prepareFootnotes,
} from '../markdown/footnoteDocument';
import {
  collectFootnoteAnchorLinkTargets,
  collectInlineAnchorLinkTargets,
  prepareAnchors,
} from '../markdown/anchorDocument';
import {
  assignSlideIds,
  normalizeSlideSceneBody,
} from './slideIdentity';
import {
  DEFAULT_DECK_SETTINGS,
  normalizeAspectRatio,
} from './types';
import type {
  AspectRatio,
  BuildListsMode,
  BuildMode,
  Deck,
  DeckAlignment,
  DeckSettings,
  DeckWarning,
  Slide,
  SlideSettings,
  SlideStyleOverride,
} from './types';

const ASPECT_RATIO_VALIDATION_MESSAGE =
  'aspect-ratio 必须是正整数 W:H（1:4 到 4:1，例如 16:9、3:4、21:9），不支持小数';

const GLOBAL_COMMAND_KEYS = new Set([
  'title',
  'language',
  'theme',
  'autoscale',
  'build-lists',
  'builds',
  'slidenumbers',
  'slidecount',
  'footer',
  'aspect-ratio',
  'background-image',
  'image-corner-radius',
]);

const GLOBAL_KEY_ORDER = [
  'title',
  'language',
  'theme',
  'autoscale',
  'build-lists',
  'builds',
  'slidenumbers',
  'slidecount',
  'footer',
  'aspect-ratio',
  'background-image',
  'image-corner-radius',
] as const;

type GlobalKey = (typeof GLOBAL_KEY_ORDER)[number];

type GlobalPatch = {
  title?: string;
  language?: string;
  themeName?: string;
  themeSwatch?: number;
  autoscale?: boolean;
  buildLists?: BuildListsMode;
  builds?: BuildMode;
  slideNumbers?: boolean;
  slideCount?: boolean;
  footer?: string;
  aspectRatio?: AspectRatio;
  backgroundImage?: string;
  imageCornerRadius?: number;
};

interface CommandParseResult {
  command: string;
  value?: string;
}

interface MetadataHeaderResult {
  consumedLines: number;
  settings: DeckSettings;
  warnings: DeckWarning[];
  protectedLines: Set<number>;
}

interface Segment {
  lines: string[];
  startLine: number;
  endLine: number;
}

interface CommentScanState {
  inComment: boolean;
}

interface CommentScanResult {
  text: string;
  hadComment: boolean;
  nestedComment?: boolean;
}

interface FenceInfo {
  char: '`' | '~';
  length: number;
}

interface ParsedSlideSegment {
  slide: Slide;
  warnings: DeckWarning[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBlank(line: string): boolean {
  return line.trim() === '';
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if (first === last && (first === '"' || first === "'")) {
      const inner = trimmed.slice(1, -1);
      if (first === '"') {
        try {
          return JSON.parse(trimmed) as string;
        } catch {
          return inner;
        }
      }
      return inner.replaceAll("''", "'");
    }
  }
  return trimmed;
}

export function parseThemeSelection(
  raw: string,
): { name: string; swatch?: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let main = trimmed;
  let swatch: number | undefined;

  const completelyQuoted =
    trimmed.length >= 2 &&
    trimmed[0] === trimmed[trimmed.length - 1] &&
    (trimmed[0] === '"' || trimmed[0] === "'");

  if (!completelyQuoted) {
    const match = /^(.*),\s*(\d+)\s*$/.exec(trimmed);
    if (match) {
      main = match[1].trim();
      swatch = Number(match[2]);
    }
  }

  const name = stripOuterQuotes(main);
  if (!name) return null;
  if (swatch !== undefined && (!Number.isInteger(swatch) || swatch < 1)) {
    return null;
  }
  return { name, swatch };
}

function parseBooleanString(value: string): boolean | undefined {
  const normalized = stripOuterQuotes(value).toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return undefined;
}

function parseFiniteNumber(value: string): number | undefined {
  const normalized = stripOuterQuotes(value).trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return undefined;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : undefined;
}

function parseBuildModeString(value: string): BuildMode | undefined {
  const normalized = stripOuterQuotes(value).toLowerCase();
  if (normalized === 'true' || normalized === 'all') return 'all';
  if (normalized === 'false') return false;
  if (normalized === 'notfirst' || normalized === 'not_first' || normalized === 'not-first') {
    return 'notFirst';
  }
  return undefined;
}

function warning(
  code: string,
  message: string,
  options: Partial<Omit<DeckWarning, 'code' | 'message'>> = {},
): DeckWarning {
  return {
    code,
    message,
    severity: options.severity ?? 'warning',
    ...options,
  };
}

function decodeStringValue(
  key: GlobalKey,
  raw: string,
): { patch?: GlobalPatch; canonical?: string; error?: string } {
  const value = stripOuterQuotes(raw);
  switch (key) {
    case 'title':
      if (!value) return { error: 'title 不能为空' };
      return { patch: { title: value }, canonical: value };
    case 'language':
      if (!value) return { error: 'language 不能为空' };
      return { patch: { language: value }, canonical: value };
    case 'footer':
      if (!value) return { error: 'footer 不能为空' };
      return { patch: { footer: value }, canonical: value };
    case 'theme': {
      const selection = parseThemeSelection(raw);
      if (!selection) return { error: 'theme 必须为 "<name>" 或 "<name>, <swatch>"' };
      return {
        patch: {
          themeName: selection.name,
          themeSwatch: selection.swatch,
        },
        canonical: `${selection.name.toLowerCase()}|${selection.swatch ?? ''}`,
      };
    }
    case 'aspect-ratio': {
      const normalized = normalizeAspectRatio(value);
      if (!normalized) {
        return { error: ASPECT_RATIO_VALIDATION_MESSAGE };
      }
      return { patch: { aspectRatio: normalized }, canonical: normalized };
    }
    case 'autoscale': {
      const parsed = parseBooleanString(raw);
      if (parsed === undefined) return { error: 'autoscale 必须是 true 或 false' };
      return { patch: { autoscale: parsed }, canonical: String(parsed) };
    }
    case 'slidenumbers': {
      const parsed = parseBooleanString(raw);
      if (parsed === undefined) return { error: 'slidenumbers 必须是 true 或 false' };
      return { patch: { slideNumbers: parsed }, canonical: String(parsed) };
    }
    case 'slidecount': {
      const parsed = parseBooleanString(raw);
      if (parsed === undefined) return { error: 'slidecount 必须是 true 或 false' };
      return { patch: { slideCount: parsed }, canonical: String(parsed) };
    }
    case 'build-lists': {
      const parsed = parseBuildModeString(raw);
      if (parsed === undefined) {
        return { error: 'build-lists 必须是 true、false、all 或 notFirst' };
      }
      return { patch: { buildLists: parsed }, canonical: String(parsed) };
    }
    case 'builds': {
      const parsed = parseBuildModeString(raw);
      if (parsed === undefined) {
        return { error: 'builds 必须是 true、false、all 或 notFirst' };
      }
      return { patch: { builds: parsed }, canonical: String(parsed) };
    }
    case 'background-image':
      if (!value) return { error: 'background-image 不能为空' };
      return { patch: { backgroundImage: value }, canonical: value };
    case 'image-corner-radius': {
      const parsed = parseFiniteNumber(raw);
      if (parsed === undefined || parsed < 0) {
        return { error: 'image-corner-radius 必须是非负数' };
      }
      return { patch: { imageCornerRadius: parsed }, canonical: String(parsed) };
    }
    default:
      return { error: '未知的全局设置' };
  }
}

function parseYamlGlobalValue(
  key: GlobalKey,
  raw: unknown,
  line: number,
): { patch?: GlobalPatch; canonical?: string; warning?: DeckWarning } {
  switch (key) {
    case 'title':
    case 'language':
    case 'footer': {
      if (typeof raw !== 'string') {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            `${key} 必须是字符串，已忽略该 YAML 值`,
            { line },
          ),
        };
      }
      if (!raw.trim()) {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            `${key} 不能为空，已忽略该 YAML 值`,
            { line },
          ),
        };
      }
      if (key === 'title') {
        return { patch: { title: raw }, canonical: raw };
      }
      if (key === 'language') {
        return { patch: { language: raw }, canonical: raw };
      }
      return { patch: { footer: raw }, canonical: raw };
    }
    case 'theme': {
      if (typeof raw !== 'string') {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            'theme 必须是字符串，已忽略该 YAML 值',
            { line },
          ),
        };
      }
      const selection = parseThemeSelection(raw);
      if (!selection) {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            'theme 必须为 "<name>" 或 "<name>, <swatch>"，已忽略该 YAML 值',
            { line },
          ),
        };
      }
      return {
        patch: { themeName: selection.name, themeSwatch: selection.swatch },
        canonical: `${selection.name.toLowerCase()}|${selection.swatch ?? ''}`,
      };
    }
    case 'autoscale':
    case 'slidenumbers':
    case 'slidecount': {
      if (typeof raw !== 'boolean') {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            `${key} 必须是布尔值，已忽略该 YAML 值`,
            { line },
          ),
        };
      }
      if (key === 'autoscale') {
        return { patch: { autoscale: raw }, canonical: String(raw) };
      }
      if (key === 'slidenumbers') {
        return { patch: { slideNumbers: raw }, canonical: String(raw) };
      }
      return { patch: { slideCount: raw }, canonical: String(raw) };
    }
    case 'build-lists': {
      if (typeof raw === 'boolean') {
        const value: BuildListsMode = raw ? 'all' : false;
        return { patch: { buildLists: value }, canonical: String(value) };
      }
      if (typeof raw === 'string') {
        const value = parseBuildModeString(raw);
        if (value !== undefined) {
          return { patch: { buildLists: value }, canonical: String(value) };
        }
      }
      return {
        warning: warning(
          'INVALID_GLOBAL_SETTING',
          'build-lists 必须是 true、false、all 或 notFirst，已忽略该 YAML 值',
          { line },
        ),
      };
    }
    case 'builds': {
      if (typeof raw === 'boolean') {
        const value: BuildMode = raw ? 'all' : false;
        return { patch: { builds: value }, canonical: String(value) };
      }
      if (typeof raw === 'string') {
        const value = parseBuildModeString(raw);
        if (value !== undefined) {
          return { patch: { builds: value }, canonical: String(value) };
        }
      }
      return {
        warning: warning(
          'INVALID_GLOBAL_SETTING',
          'builds 必须是 true、false、all 或 notFirst，已忽略该 YAML 值',
          { line },
        ),
      };
    }
    case 'aspect-ratio': {
      const normalized = typeof raw === 'string' ? normalizeAspectRatio(raw) : null;
      if (!normalized) {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            `${ASPECT_RATIO_VALIDATION_MESSAGE}，已忽略该 YAML 值`,
            { line },
          ),
        };
      }
      return { patch: { aspectRatio: normalized }, canonical: normalized };
    }
    case 'background-image': {
      if (typeof raw !== 'string' || !raw.trim()) {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            'background-image 必须是非空字符串，已忽略该 YAML 值',
            { line },
          ),
        };
      }
      const value = raw.trim();
      return { patch: { backgroundImage: value }, canonical: value };
    }
    case 'image-corner-radius': {
      const numeric =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'string'
            ? parseFiniteNumber(raw)
            : undefined;
      if (numeric === undefined || !Number.isFinite(numeric) || numeric < 0) {
        return {
          warning: warning(
            'INVALID_GLOBAL_SETTING',
            'image-corner-radius 必须是非负数，已忽略该 YAML 值',
            { line },
          ),
        };
      }
      return { patch: { imageCornerRadius: numeric }, canonical: String(numeric) };
    }
    default:
      return {};
  }
}

function applyPatch(target: DeckSettings, patch: GlobalPatch): void {
  if ('title' in patch) target.title = patch.title;
  if ('language' in patch) target.language = patch.language;
  if ('themeName' in patch) target.themeName = patch.themeName;
  if ('themeSwatch' in patch) target.themeSwatch = patch.themeSwatch;
  if ('autoscale' in patch) target.autoscale = patch.autoscale ?? target.autoscale;
  if ('buildLists' in patch) target.buildLists = patch.buildLists ?? target.buildLists;
  if ('builds' in patch) target.builds = patch.builds ?? target.builds;
  if ('slideNumbers' in patch) target.slideNumbers = patch.slideNumbers ?? target.slideNumbers;
  if ('slideCount' in patch) target.slideCount = patch.slideCount ?? target.slideCount;
  if ('footer' in patch) target.footer = patch.footer;
  if ('aspectRatio' in patch) target.aspectRatio = patch.aspectRatio ?? target.aspectRatio;
  if ('backgroundImage' in patch) target.backgroundImage = patch.backgroundImage;
  if ('imageCornerRadius' in patch) target.imageCornerRadius = patch.imageCornerRadius;
}

function parseMetadataHeader(lines: string[]): MetadataHeaderResult {
  const warnings: DeckWarning[] = [];
  const protectedLines = new Set<number>();
  let yamlPatch: GlobalPatch = {};
  let yamlCanonical = new Map<GlobalKey, string>();
  let yamlPresent = new Set<GlobalKey>();
  const commandPatch: GlobalPatch = {};
  const commandCanonical = new Map<GlobalKey, string>();
  const commandLines = new Map<GlobalKey, number>();
  let consumedLines = 0;
  let yamlConsumed = false;

  const headerLoop = (() => {
    let index = 0;
    while (index < lines.length) {
      const line = lines[index];
      if (isBlank(line)) {
        index += 1;
        continue;
      }

      if (!yamlConsumed && line.trim() === '---') {
        let close = index + 1;
        while (close < lines.length && lines[close].trim() !== '---') {
          close += 1;
        }
        if (close >= lines.length) {
          warnings.push(
            warning(
              'YAML_UNCLOSED',
              'YAML frontmatter 候选块没有闭合的 ---；已按普通内容保留',
              { line: index + 1, severity: 'error' },
            ),
          );
          protectedLines.add(index);
          break;
        }

        const inner = lines.slice(index + 1, close).join('\n');
        let parsed: unknown;
        try {
          parsed = parseYaml(inner);
        } catch (error) {
          warnings.push(
            warning(
              'YAML_SYNTAX_ERROR',
              `YAML frontmatter 解析失败：${error instanceof Error ? error.message : String(error)}`,
              { line: index + 1, severity: 'error' },
            ),
          );
          protectedLines.add(index);
          protectedLines.add(close);
          break;
        }

        if (parsed === undefined || parsed === null) {
          parsed = {};
        }
        if (!isRecord(parsed)) {
          warnings.push(
            warning(
              'YAML_NOT_MAPPING',
              'YAML frontmatter 不是 mapping；已按普通内容保留',
              { line: index + 1, severity: 'error' },
            ),
          );
          protectedLines.add(index);
          protectedLines.add(close);
          break;
        }

        yamlConsumed = true;
        for (const key of GLOBAL_KEY_ORDER) {
          if (!(key in parsed)) continue;
          const valueLine = findYamlKeyLine(lines, index, close, key) ?? index;
          const result = parseYamlGlobalValue(key, parsed[key], valueLine + 1);
          if (result.warning) {
            warnings.push(result.warning);
            continue;
          }
          if (result.patch) {
            Object.assign(yamlPatch, result.patch);
            yamlPresent.add(key);
            yamlCanonical.set(key, result.canonical ?? JSON.stringify(result.patch));
          }
        }
        index = close + 1;
        continue;
      }

      const match = /^([A-Za-z][A-Za-z0-9-]*):(.*)$/.exec(line);
      if (match && GLOBAL_COMMAND_KEYS.has(match[1] as GlobalKey)) {
        const key = match[1] as GlobalKey;
        const raw = match[2].trim();
        const decoded = decodeStringValue(key, raw);
        if (decoded.error) {
          warnings.push(
            warning('INVALID_GLOBAL_SETTING', decoded.error, {
              line: index + 1,
            }),
          );
        } else if (decoded.patch) {
          Object.assign(commandPatch, decoded.patch);
          commandCanonical.set(key, decoded.canonical ?? JSON.stringify(decoded.patch));
          commandLines.set(key, index + 1);
        }
        index += 1;
        continue;
      }

      break;
    }
    return index;
  })();

  consumedLines = headerLoop;

  for (const key of GLOBAL_KEY_ORDER) {
    if (!yamlPresent.has(key) || !commandCanonical.has(key)) continue;
    const y = yamlCanonical.get(key);
    const c = commandCanonical.get(key);
    if (y !== c) {
      warnings.push(
        warning(
          'GLOBAL_SETTING_CONFLICT',
          `全局设置 ${key} 同时出现在 YAML 与旧式命令中；按 Deckset 行为采用旧式命令。`,
          { line: commandLines.get(key) },
        ),
      );
    }
  }

  const settings: DeckSettings = { ...DEFAULT_DECK_SETTINGS };
  applyPatch(settings, yamlPatch);
  applyPatch(settings, commandPatch);

  return {
    consumedLines,
    settings,
    warnings,
    protectedLines,
  };
}

function findYamlKeyLine(
  lines: string[],
  start: number,
  end: number,
  key: string,
): number | undefined {
  for (let index = start + 1; index < end; index += 1) {
    if (new RegExp(`^\\s*${key}\\s*:`).test(lines[index])) return index;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Protected line scanning
// ---------------------------------------------------------------------------

function fenceOpening(line: string): FenceInfo | null {
  const match = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match) return null;
  const marker = match[2];
  const char = marker[0] as '`' | '~';
  if (char === '`' && match[3].includes('`')) return null;
  return { char, length: marker.length };
}

function fenceClosing(line: string, fence: FenceInfo): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed[0] !== fence.char) return false;
  const chars = trimmed[0] === '`' ? '`' : '~';
  let length = 0;
  while (length < trimmed.length && trimmed[length] === chars) length += 1;
  if (length < fence.length) return false;
  return trimmed.slice(length).trim() === '';
}

function startsDisplayMath(line: string): 'open' | 'single' | 'none' {
  const trimmed = line.trim();
  if (!trimmed.startsWith('$$')) return 'none';
  if (trimmed === '$$') return 'open';
  const rest = trimmed.slice(2);
  if (rest.includes('$$')) return 'single';
  return 'open';
}

function closesDisplayMath(line: string): boolean {
  return line.includes('$$');
}

/**
 * Remove HTML comments from a line and update the cross-line comment state.
 * Inline code spans are copied verbatim so they are not mistaken for comments.
 */
function scanCommentsInLine(
  line: string,
  state: CommentScanState,
): CommentScanResult {
  let output = '';
  let index = 0;
  let hadComment = state.inComment;
  let nestedComment = false;
  let codeRun = 0;

  const append = (text: string): void => {
    output += text;
  };

  while (index < line.length) {
    if (state.inComment) {
      if (line.startsWith('-->', index)) {
        state.inComment = false;
        append(' ');
        index += 3;
      } else if (line.startsWith('<!--', index)) {
        nestedComment = true;
        index += 4;
      } else {
        index += 1;
      }
      continue;
    }

    if (codeRun > 0) {
      if (line[index] === '`') {
        let run = 0;
        while (line[index + run] === '`') run += 1;
        append(line.slice(index, index + run));
        if (run === codeRun) codeRun = 0;
        index += run;
      } else {
        append(line[index]);
        index += 1;
      }
      continue;
    }

    if (line[index] === '`') {
      let run = 0;
      while (line[index + run] === '`') run += 1;
      codeRun = run;
      append(line.slice(index, index + run));
      index += run;
      continue;
    }

    if (line.startsWith('<!--', index)) {
      state.inComment = true;
      hadComment = true;
      if (output.length > 0 && !/\s$/.test(output)) append(' ');
      index += 4;
      continue;
    }

    if (line.startsWith('-->', index)) {
      // A stray closing delimiter is not a comment opener; keep it literal.
      append(line.slice(index, index + 3));
      index += 3;
      continue;
    }

    append(line[index]);
    index += 1;
  }

  return {
    text: output.replace(/[ \t]+$/g, ''),
    hadComment,
    nestedComment,
  };
}

function isIndentedCode(line: string): boolean {
  return /^(?: {4}|\t)/.test(line);
}

// ---------------------------------------------------------------------------
// Page splitting
// ---------------------------------------------------------------------------

function isPageSeparator(line: string): boolean {
  return /^ {0,3}---\s*$/.test(line);
}

function splitBodyIntoSegments(
  bodyLines: string[],
  bodyStartLine: number,
  protectedLines: Set<number>,
): Segment[] {
  const segments: Segment[] = [];
  let currentLines: string[] = [];
  let currentStart = bodyStartLine;
  let fence: FenceInfo | null = null;
  let commentState: CommentScanState = { inComment: false };
  let mathOpen = false;
  let seenSeparator = false;

  const pushCurrent = (includeEmpty: boolean): void => {
    const hasContent = currentLines.some((line) => line.trim() !== '');
    if (hasContent || includeEmpty) {
      segments.push({
        lines: currentLines,
        startLine: currentStart,
        endLine: currentStart + currentLines.length - 1,
      });
    }
  };

  for (let index = 0; index < bodyLines.length; index += 1) {
    const line = bodyLines[index];
    const absoluteLine = bodyStartLine + index;
    const previousBlank =
      index === 0 || bodyLines[index - 1].trim() === '';
    const nextBlank =
      index === bodyLines.length - 1 || bodyLines[index + 1].trim() === '';

    const clear = !fence && !commentState.inComment && !mathOpen;
    if (
      clear &&
      !protectedLines.has(absoluteLine) &&
      isPageSeparator(line) &&
      previousBlank &&
      nextBlank
    ) {
      pushCurrent(seenSeparator);
      currentLines = [];
      currentStart = absoluteLine + 1;
      seenSeparator = true;
      continue;
    }

    currentLines.push(line);

    if (fence) {
      if (fenceClosing(line, fence)) fence = null;
      continue;
    }

    if (commentState.inComment) {
      scanCommentsInLine(line, commentState);
      continue;
    }

    if (mathOpen) {
      if (closesDisplayMath(line)) mathOpen = false;
      continue;
    }

    if (!isIndentedCode(line)) {
      const opening = fenceOpening(line);
      if (opening) {
        fence = opening;
        continue;
      }
      if (startsDisplayMath(line) === 'open') {
        mathOpen = true;
        continue;
      }
      scanCommentsInLine(line, commentState);
    }
  }

  pushCurrent(false);

  if (segments.length === 0) {
    segments.push({
      lines: [],
      startLine: bodyStartLine,
      endLine: bodyStartLine - 1,
    });
  }

  return segments;
}

// ---------------------------------------------------------------------------
// Slide commands
// ---------------------------------------------------------------------------

function parseCommandLine(line: string): CommandParseResult | null {
  if (!line.startsWith('[.')) return null;
  const trimmedRight = line.replace(/[ \t]+$/g, '');
  if (!trimmedRight.endsWith(']')) return null;
  const inner = trimmedRight.slice(2, -1);
  const match = /^([^\s:\]]+)(?:\s*:\s*([\s\S]*))?$/.exec(inner);
  if (!match) return null;
  return { command: match[1], value: match[2] };
}

function splitTopLevelFields(value: string): string[] {
  const fields: string[] = [];
  let current = '';
  let depth = 0;
  let quote: '"' | "'" | null = null;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (quote) {
      current += char;
      if (char === '\\' && index + 1 < value.length) {
        current += value[index + 1];
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') {
      depth += 1;
      current += char;
      continue;
    }
    if (char === ')') {
      depth = Math.max(0, depth - 1);
      current += char;
      continue;
    }
    if (char === ',' && depth === 0) {
      fields.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim() || value.trim()) fields.push(current.trim());
  return fields.filter((field) => field.length > 0);
}

export interface StyleFieldParseResult {
  style: SlideStyleOverride;
  warnings: string[];
}

/**
 * Parse the Deckset style-field syntax used by [.text] and [.header].
 * Current P0 applies color, alignment(...) and text-scale(...); other recognised
 * fields are reported but intentionally ignored.
 */
export function parseSlideStyleFields(value: string): StyleFieldParseResult {
  const style: SlideStyleOverride = {};
  const warnings: string[] = [];
  const fields = splitTopLevelFields(value);

  for (const rawField of fields) {
    const field = rawField.trim();
    if (!field) continue;
    const unquoted = stripOuterQuotes(field);

    if (isSafeThemeColor(unquoted)) {
      style.color = unquoted.trim();
      continue;
    }

    const alignmentMatch = /^alignment\s*\(\s*(left|center|right)\s*\)$/.exec(field);
    if (alignmentMatch) {
      style.alignment = alignmentMatch[1] as DeckAlignment;
      continue;
    }

    const textScaleMatch = /^text-scale\s*\(\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\)$/.exec(field);
    if (textScaleMatch) {
      const number = Number(textScaleMatch[1]);
      if (Number.isFinite(number) && number >= 0.25 && number <= 10) {
        style.textScale = number;
      } else {
        warnings.push(`text-scale 超出 0.25–10 范围：${textScaleMatch[1]}`);
      }
      continue;
    }

    if (/^line-height\s*\(/.test(field)) {
      warnings.push('line-height 已识别，但当前 P0 暂不应用该覆盖');
      continue;
    }
    if (/^kern\s*\(/.test(field)) {
      warnings.push('kern 已识别，但当前 P0 暂不应用该覆盖');
      continue;
    }
    if (/^capitalization\s*\(/.test(field)) {
      warnings.push('capitalization 已识别，但当前 P0 暂不应用该覆盖');
      continue;
    }
    if (field.includes('(') || field.includes(')')) {
      warnings.push(`未知样式字段：${field}`);
      continue;
    }

    // A bare field that is not a colour or a known function is treated as a
    // font name by the grammar. It is parsed but not applied in the current P0.
    warnings.push(`字体覆盖已识别，但当前 P0 暂不应用：${field}`);
  }

  return { style, warnings };
}

function parseBooleanCommand(
  value: string | undefined,
  defaultValue: boolean,
): boolean | undefined {
  if (value === undefined) return defaultValue;
  return parseBooleanString(value);
}

interface AppliedSlideCommand {
  settings: SlideSettings;
  warnings: Array<{ code: string; message: string }>;
}

function applySlideCommand(
  command: CommandParseResult,
  settings: SlideSettings,
): AppliedSlideCommand {
  const warnings: Array<{ code: string; message: string }> = [];
  switch (command.command) {
    case 'footer': {
      if (!command.value || !command.value.trim()) {
        warnings.push({ code: 'INVALID_COMMAND', message: '[.footer] 需要一个值' });
      } else {
        settings.footer = command.value.trim();
      }
      break;
    }
    case 'hide-footer':
      settings.footer = null;
      break;
    case 'slidenumbers': {
      const value = parseBooleanCommand(command.value, true);
      if (value === undefined) {
        warnings.push({ code: 'INVALID_COMMAND', message: 'slidenumbers 需要 true/false' });
      } else {
        settings.slideNumbers = value;
      }
      break;
    }
    case 'slidecount': {
      const value = parseBooleanCommand(command.value, true);
      if (value === undefined) {
        warnings.push({ code: 'INVALID_COMMAND', message: 'slidecount 需要 true/false' });
      } else {
        settings.slideCount = value;
      }
      break;
    }
    case 'autoscale': {
      const value = parseBooleanCommand(command.value, true);
      if (value === undefined) {
        warnings.push({ code: 'INVALID_COMMAND', message: 'autoscale 需要 true/false' });
      } else {
        settings.autoscale = value;
      }
      break;
    }
    case 'background-color': {
      const raw = command.value?.trim();
      if (raw && isSafeThemeColor(raw)) {
        settings.background = raw;
      } else {
        warnings.push({ code: 'INVALID_COMMAND', message: 'background-color 需要安全颜色值' });
      }
      break;
    }
    case 'header':
    case 'text': {
      if (!command.value?.trim()) {
        warnings.push({ code: 'INVALID_COMMAND', message: `[.${command.command}] 需要样式字段` });
        break;
      }
      const parsed = parseSlideStyleFields(command.value);
      for (const message of parsed.warnings) {
        warnings.push({ code: 'UNSUPPORTED_STYLE_FIELD', message });
      }
      const existing = settings[command.command] ?? {};
      settings[command.command] = { ...existing, ...parsed.style };
      break;
    }
    case 'build-lists': {
      const value =
        command.value === undefined ? 'all' : parseBuildModeString(command.value);
      if (value === undefined) {
        warnings.push({ code: 'INVALID_COMMAND', message: 'build-lists 需要 true/false/all/notFirst' });
      } else {
        settings.buildLists = value;
      }
      break;
    }
    case 'builds': {
      const value =
        command.value === undefined ? 'all' : parseBuildModeString(command.value);
      if (value === undefined) {
        warnings.push({ code: 'INVALID_COMMAND', message: 'builds 需要 true/false/all/notFirst' });
      } else {
        settings.builds = value;
      }
      break;
    }
    default:
      warnings.push({
        code: 'UNKNOWN_COMMAND',
        message: `未知命令 [.${command.command}]；已从渲染中移除，源文本保留。`,
      });
  }
  return { settings, warnings };
}

// ---------------------------------------------------------------------------
// Slide processing
// ---------------------------------------------------------------------------

function extractTitle(body: string): string {
  const lines = body.split('\n');
  let fence: FenceInfo | null = null;
  for (const line of lines) {
    if (fence) {
      if (fenceClosing(line, fence)) fence = null;
      continue;
    }
    const opening = fenceOpening(line);
    if (opening) {
      fence = opening;
      continue;
    }
    const heading = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      return heading[1]
        .replace(/^\[fit\]\s*/i, '')
        .replace(/[*_`~]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }
  }
  return '';
}

function cleanNoteParagraph(lines: string[]): string {
  return lines
    .map((line, index) =>
      index === 0 ? line.trimStart().replace(/^\^\s?/, '') : line,
    )
    .join('\n')
    .trim();
}

function extractNotes(lines: string[]): {
  visibleLines: string[];
  notes: string[];
} {
  const visibleLines: string[] = [];
  const notes: string[] = [];
  let inFence: FenceInfo | null = null;
  let currentNote: string[] = [];
  let accumulatingNote = false;
  let previousBlank = true;

  const flushNote = (): void => {
    if (accumulatingNote) {
      const note = cleanNoteParagraph(currentNote);
      if (note) notes.push(note);
      currentNote = [];
      accumulatingNote = false;
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (inFence) {
      visibleLines.push(line);
      if (fenceClosing(line, inFence)) inFence = null;
      previousBlank = false;
      continue;
    }

    const opening = fenceOpening(line);
    if (opening) {
      flushNote();
      inFence = opening;
      visibleLines.push(line);
      previousBlank = false;
      continue;
    }

    if (accumulatingNote) {
      if (isBlank(line)) {
        flushNote();
        visibleLines.push('');
        previousBlank = true;
      } else {
        currentNote.push(line);
        visibleLines.push('');
        previousBlank = false;
      }
      continue;
    }

    if (!isIndentedCode(line) && previousBlank && line.trimStart().startsWith('^')) {
      accumulatingNote = true;
      currentNote = [line];
      visibleLines.push('');
      previousBlank = false;
      continue;
    }

    visibleLines.push(line);
    previousBlank = isBlank(line);
  }
  flushNote();

  return { visibleLines, notes };
}

function parseColumnWidth(
  value: string | undefined,
): { width: number; warning?: string } {
  if (value === undefined || value.trim() === '') return { width: 1 };
  const match = /^width\(\s*(\d+)\s*\)$/.exec(value.trim());
  if (!match) {
    return {
      width: 1,
      warning: '[.column] 的 width(n) 格式无效；已使用默认宽度 1。',
    };
  }
  const width = Number(match[1]);
  if (!Number.isInteger(width) || width < 1) {
    return {
      width: 1,
      warning: '[.column] 的宽度必须是正整数；已使用默认宽度 1。',
    };
  }
  if (width > 20) {
    return {
      width: 20,
      warning: '[.column] 的宽度超过建议上限 20；已限制为 20。',
    };
  }
  return { width };
}

function processSlideSegment(
  segment: Segment,
  slideIndex: number,
): ParsedSlideSegment {
  const warnings: DeckWarning[] = [];
  const settings: SlideSettings = {};
  const visibleLines: string[] = [];
  let fence: FenceInfo | null = null;
  let commentState: CommentScanState = { inComment: false };
  let mathOpen = false;
  let hadComment = false;
  let columnGroupOpen = false;

  for (let localIndex = 0; localIndex < segment.lines.length; localIndex += 1) {
    const line = segment.lines[localIndex];
    const absoluteLine = segment.startLine + localIndex;
    const lineNumber = absoluteLine + 1;

    if (fence) {
      visibleLines.push(line);
      if (fenceClosing(line, fence)) fence = null;
      continue;
    }

    if (commentState.inComment) {
      const result = scanCommentsInLine(line, commentState);
      if (result.hadComment) hadComment = true;
      if (result.nestedComment) {
        warnings.push(
          warning('NESTED_COMMENT', 'HTML 注释中出现嵌套的 <!--，已按首个 --> 结束处理。', {
            slideIndex,
            line: lineNumber,
          }),
        );
      }
      visibleLines.push(result.text);
      continue;
    }

    if (mathOpen) {
      visibleLines.push(line);
      if (closesDisplayMath(line)) mathOpen = false;
      continue;
    }

    if (isIndentedCode(line)) {
      visibleLines.push(line);
      continue;
    }

    const opening = fenceOpening(line);
    if (opening) {
      fence = opening;
      visibleLines.push(line);
      continue;
    }

    const command = parseCommandLine(line);
    if (command) {
      if (command.command === 'column') {
        const parsedWidth = parseColumnWidth(command.value);
        if (parsedWidth.warning) {
          warnings.push(
            warning('INVALID_COMMAND', parsedWidth.warning, {
              slideIndex,
              line: lineNumber,
            }),
          );
        }
        visibleLines.push(formatColumnMarker(parsedWidth.width));
        columnGroupOpen = true;
        continue;
      }
      if (command.command === 'use-source-list-numbering') {
        if (command.value !== undefined && command.value.trim() !== '') {
          warnings.push(
            warning(
              'INVALID_COMMAND',
              '[.use-source-list-numbering] 不接受值；已忽略该命令。',
              { slideIndex, line: lineNumber },
            ),
          );
          visibleLines.push('');
        } else {
          visibleLines.push(formatSourceListNumberingMarker());
        }
        continue;
      }
      if (command.command === 'code-highlight') {
        const parsedHighlight = parseCodeHighlightSpec(command.value);
        if (!parsedHighlight.spec || !parsedHighlight.normalized) {
          warnings.push(
            warning(
              'INVALID_COMMAND',
              parsedHighlight.error ?? '[.code-highlight] 的值无效。',
              { slideIndex, line: lineNumber },
            ),
          );
          visibleLines.push('');
        } else {
          visibleLines.push(formatCodeHighlightMarker(parsedHighlight.normalized));
        }
        continue;
      }
      if (command.command === 'end-columns') {
        if (!columnGroupOpen) {
          warnings.push(
            warning('INVALID_COMMAND', '[.end-columns] 不在有效分栏区内；已忽略。', {
              slideIndex,
              line: lineNumber,
            }),
          );
          visibleLines.push('');
        } else {
          visibleLines.push(formatEndColumnsMarker());
          columnGroupOpen = false;
        }
        continue;
      }
      const applied = applySlideCommand(command, settings);
      for (const item of applied.warnings) {
        warnings.push(
          warning(item.code, item.message, {
            slideIndex,
            line: lineNumber,
          }),
        );
      }
      // Keep line count stable so later source maps stay aligned.
      visibleLines.push('');
      continue;
    }

    if (startsDisplayMath(line) === 'open') {
      mathOpen = true;
      visibleLines.push(line);
      continue;
    }

    const scanned = scanCommentsInLine(line, commentState);
    if (scanned.hadComment) hadComment = true;
    if (scanned.nestedComment) {
      warnings.push(
        warning('NESTED_COMMENT', 'HTML 注释中出现嵌套的 <!--，已按首个 --> 结束处理。', {
          slideIndex,
          line: lineNumber,
        }),
      );
    }
    visibleLines.push(scanned.text);
  }

  if (commentState.inComment) {
    warnings.push(
      warning('UNCLOSED_COMMENT', 'HTML 注释未闭合；其余内容已按注释隐藏', {
        slideIndex,
        line: segment.startLine + 1,
        severity: 'error',
      }),
    );
  }

  if (commentState.inComment) {
    // An unclosed comment consumes the remainder of the slide. Don't let
    // note extraction or hidden detection bring that content back.
    commentState = { inComment: false };
  }

  const notesResult = extractNotes(visibleLines);
  const body = notesResult.visibleLines
    .map((line) => (isLayoutMarkerLine(line) ? '' : line))
    .join('\n');
  const renderBody = notesResult.visibleLines.join('\n');
  const hidden = hadComment && body.trim() === '';
  const title = extractTitle(body);

  const rawSource = segment.lines.join('\n');
  const parsed: ParsedSlideSegment = {
    slide: {
      index: slideIndex,
      id: '',
      source: rawSource,
      body,
      renderBody,
      sceneBody: '',
      warningBaseLine: segment.startLine,
      startLine: segment.startLine,
      endLine: segment.endLine,
      title,
      notes: notesResult.notes.join('\n\n'),
      hidden,
      settings,
      ordinal: null,
      usesFootnotes: false,
      anchorLinkTargets: [],
    },
    warnings,
  };
  return parsed;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function parseDeck(source: string): Deck {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  const header = parseMetadataHeader(lines);
  const bodyLines = lines.slice(header.consumedLines);
  const segments = splitBodyIntoSegments(
    bodyLines,
    header.consumedLines,
    header.protectedLines,
  );

  const warnings: DeckWarning[] = [...header.warnings];
  const slides: Slide[] = [];

  segments.forEach((segment, slideIndex) => {
    const parsed = processSlideSegment(segment, slideIndex);
    slides.push(parsed.slide);
    warnings.push(...parsed.warnings);
  });

  // Footnotes are document-wide, while slide sources are split per page.
  // Remove definitions from each page (preserving line counts) and store one
  // deduplicated definition set/number map for the renderer.
  const footnotes = prepareFootnotes(
    slides.map((slide) => ({
      source: slide.renderBody,
      slideIndex: slide.index,
    })),
  );
  slides.forEach((slide, index) => {
    slide.renderBody = footnotes.cleaned[index] ?? slide.renderBody;
    slide.body = blankSourceRanges(
      slide.body,
      footnotes.ranges[index] ?? [],
    );
    slide.title = extractTitle(slide.body);
    slide.usesFootnotes = footnotes.usedBySlide[index] ?? false;
    const normalized = normalizeSlideSceneBody(slide.renderBody);
    slide.sceneBody = normalized.text;
    slide.warningBaseLine = slide.startLine + normalized.leadingBlankLines;
  });
  warnings.push(...footnotes.warnings);
  assignSlideIds(slides);

  const anchors = prepareAnchors(
    slides.map((slide) => ({
      slideIndex: slide.index,
      source: slide.renderBody,
      hidden: slide.hidden,
    })),
  );
  warnings.push(...anchors.warnings);

  // Footer links are rendered with the slide, but are not part of the body's
  // anchor scan. Footnote bodies and only the referenced global footnote
  // definitions can also contribute links. Include all of those targets so a
  // page invalidates when only a footer/footnote link target changes.
  const footerTargetsCache = new Map<string, string[]>();
  slides.forEach((slide, index) => {
    const footerSource =
      slide.settings.footer === null
        ? undefined
        : slide.settings.footer ?? header.settings.footer;
    let footerTargets: string[] = [];
    if (footerSource && footerSource.trim()) {
      const cached = footerTargetsCache.get(footerSource);
      if (cached) {
        footerTargets = cached;
      } else {
        footerTargets = collectInlineAnchorLinkTargets(footerSource);
        footerTargetsCache.set(footerSource, footerTargets);
      }
    }
    const bodyTargets = anchors.linkTargetsBySlide[index] ?? [];
    const footnoteTargets = slide.usesFootnotes
      ? collectFootnoteAnchorLinkTargets(
          slide.renderBody,
          footnotes.definitionsSource,
        )
      : [];
    slide.anchorLinkTargets = [
      ...new Set([...bodyTargets, ...footerTargets, ...footnoteTargets]),
    ].sort();
  });

  let visibleCount = 0;
  for (const slide of slides) {
    if (!slide.hidden) {
      visibleCount += 1;
      slide.ordinal = visibleCount;
    }
  }

  return {
    source,
    settings: header.settings,
    slides,
    warnings,
    visibleCount,
    footnoteDefinitions: footnotes.definitionsSource,
    footnoteNumbers: footnotes.numbers,
    anchorTargets: anchors.targets,
  };
}

export function formatThemeValue(name: string, swatch?: number): string {
  return swatch ? `${name}, ${swatch}` : name;
}
