import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import type {
  MarkdownIt as MarkdownItType,
  StateInline,
  Token,
} from 'markdown-it';
import { mathPlugin } from './mathPlugin';

export interface FootnoteDefinition {
  label: string;
  /** Raw definition block, including the [^label]: line and continuation. */
  source: string;
  slideIndex: number;
  /** Zero-based slide-local line index of the definition start. */
  line: number;
}

export interface FootnoteDocumentWarning {
  code: string;
  message: string;
  severity: 'warning';
  slideIndex?: number;
  line?: number;
}

export interface PreparedFootnotes {
  cleaned: string[];
  /** Slide-local definition line ranges used to blank definitions in body too. */
  ranges: Array<Array<[number, number]>>;
  definitions: FootnoteDefinition[];
  definitionsSource: string;
  numbers: Record<string, number>;
  warnings: FootnoteDocumentWarning[];
  /** Whether each slide's body renders any footnote (reference or inline). */
  usedBySlide: boolean[];
}

interface FootnoteTokenMeta {
  id?: number;
  label?: string;
}

interface ScanEnv {
  footnotes?: {
    refs?: Record<string, number>;
    list?: Array<{ label?: string; count?: number }>;
  };
  footnoteLabels?: Set<string>;
  dsUnresolvedFootnotes?: string[];
}

interface DefinitionBlock {
  label: string;
  tokens: Token[];
}

function createScanEngine(): MarkdownItType {
  const md = new MarkdownIt({
    html: true,
    breaks: true,
    linkify: true,
    typographer: false,
  });
  md.use(footnote);
  md.use(mathPlugin);
  md.core.ruler.disable('footnote_tail');
  md.inline.ruler.after(
    'footnote_ref',
    'ds_footnote_unresolved',
    (state: StateInline, silent: boolean) => {
      if (state.src[state.pos] !== '[') return false;
      if (state.src[state.pos + 1] !== '^') return false;
      let end = state.pos + 2;
      while (end < state.posMax) {
        const char = state.src[end];
        if (char === ' ' || char === '\n') return false;
        if (char === ']') break;
        end += 1;
      }
      if (end >= state.posMax || end === state.pos + 2) return false;
      const label = state.src.slice(state.pos + 2, end);
      const env = state.env as ScanEnv;
      if (env.footnoteLabels && !env.footnoteLabels.has(label)) {
        if (!silent) {
          if (!env.dsUnresolvedFootnotes) env.dsUnresolvedFootnotes = [];
          if (!env.dsUnresolvedFootnotes.includes(label)) {
            env.dsUnresolvedFootnotes.push(label);
          }
        }
        return false;
      }
      return false;
    },
  );
  return md;
}

const scanMd = createScanEngine();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function definitionLinePattern(label: string): RegExp {
  return new RegExp(`^ {0,3}\\[\\^${escapeRegExp(label)}\\]:`);
}

function findDefinitionStart(
  lines: string[],
  label: string,
  fromLine: number,
  hints: number[],
): number {
  const pattern = definitionLinePattern(label);
  const firstHint = hints.length > 0 ? Math.min(...hints) : undefined;
  if (firstHint !== undefined) {
    for (let line = Math.min(firstHint, lines.length - 1); line >= fromLine; line -= 1) {
      if (pattern.test(lines[line])) return line;
    }
  }
  for (let line = fromLine; line < lines.length; line += 1) {
    if (pattern.test(lines[line])) return line;
  }
  return -1;
}

function tokenMapBounds(tokens: Token[]): { start?: number; end?: number } {
  let start: number | undefined;
  let end: number | undefined;
  for (const token of tokens) {
    if (!token.map) continue;
    const tokenStart = token.map[0];
    const tokenEnd = token.map[1];
    if (!Number.isFinite(tokenStart) || !Number.isFinite(tokenEnd)) continue;
    start = start === undefined ? tokenStart : Math.min(start, tokenStart);
    end = end === undefined ? tokenEnd : Math.max(end, tokenEnd);
  }
  return { start, end };
}

function collectDefinitionBlocks(tokens: Token[]): DefinitionBlock[] {
  const blocks: DefinitionBlock[] = [];
  let currentLabel: string | null = null;
  let currentTokens: Token[] = [];
  for (const token of tokens) {
    if (token.type === 'footnote_reference_open') {
      currentLabel = (token.meta as FootnoteTokenMeta | undefined)?.label ?? null;
      currentTokens = [];
      continue;
    }
    if (token.type === 'footnote_reference_close') {
      if (currentLabel !== null) {
        blocks.push({ label: currentLabel, tokens: currentTokens });
      }
      currentLabel = null;
      currentTokens = [];
      continue;
    }
    if (currentLabel !== null) currentTokens.push(token);
  }
  return blocks;
}

function parseSlideForDefinitions(source: string): DefinitionBlock[] {
  const env: ScanEnv = {};
  const tokens = scanMd.parse(source, env as never);
  return collectDefinitionBlocks(tokens);
}

function extractDefinitions(
  source: string,
  slideIndex: number,
): {
  ranges: Array<[number, number]>;
  definitions: FootnoteDefinition[];
  warnings: FootnoteDocumentWarning[];
} {
  const lines = source.split('\n');
  const blocks = parseSlideForDefinitions(source);
  const ranges: Array<[number, number]> = [];
  const definitions: FootnoteDefinition[] = [];
  const warnings: FootnoteDocumentWarning[] = [];
  let cursor = 0;

  for (const block of blocks) {
    const bounds = tokenMapBounds(block.tokens);
    const hints = bounds.start === undefined ? [] : [bounds.start];
    let start = findDefinitionStart(lines, block.label, cursor, hints);
    if (start === -1) {
      warnings.push({
        code: 'FOOTNOTE_DEFINITION_UNRESOLVED_LOCATION',
        message: `无法定位脚注定义 [^${block.label}] 的源码行；该定义未参与脚注解析。`,
        severity: 'warning',
        slideIndex,
      });
      continue;
    }
    const end = Math.max(start + 1, bounds.end ?? start + 1);
    const safeEnd = Math.min(Math.max(end, start + 1), lines.length);
    const definitionLines = lines.slice(start, safeEnd);
    const firstLine = definitionLines[0] ?? '';
    if (!definitionLinePattern(block.label).test(firstLine)) {
      warnings.push({
        code: 'FOOTNOTE_DEFINITION_UNRESOLVED_LOCATION',
        message: `脚注定义 [^${block.label}] 的源码范围位置异常；该定义未参与脚注解析。`,
        severity: 'warning',
        slideIndex,
        line: start + 1,
      });
      cursor = safeEnd;
      continue;
    }
    ranges.push([start, safeEnd]);
    definitions.push({
      label: block.label,
      source: definitionLines.join('\n'),
      slideIndex,
      line: start,
    });
    cursor = safeEnd;
  }

  return { ranges, definitions, warnings };
}

export function blankSourceRanges(
  source: string,
  ranges: Array<[number, number]>,
): string {
  if (ranges.length === 0) return source;
  const lines = source.split('\n');
  for (const [start, end] of ranges) {
    for (let line = start; line < end && line < lines.length; line += 1) {
      lines[line] = '';
    }
  }
  return lines.join('\n');
}

function scanReferenceOrder(
  source: string,
  labels: Set<string>,
): { labels: string[]; unresolved: string[]; used: boolean } {
  const env: ScanEnv = {
    footnotes: {
      refs: Object.fromEntries([...labels].map((label) => [`:${label}`, -1])),
    },
    footnoteLabels: labels,
    dsUnresolvedFootnotes: [],
  };
  scanMd.parse(source, env as never);
  const labelsInOrder = (env.footnotes?.list ?? [])
    .map((item) => item.label)
    .filter((label): label is string => typeof label === 'string' && label.length > 0);
  return {
    labels: labelsInOrder,
    unresolved: env.dsUnresolvedFootnotes ?? [],
    // Inline footnotes (^[...]) appear in the list without a label. They still
    // render footnote content and may contain links, so the slide depends on
    // the document footnote/anchor environment.
    used: (env.footnotes?.list?.length ?? 0) > 0,
  };
}

/**
 * Extracts footnote definitions from all slides, removes their source lines
 * (preserving line counts), computes document-wide first-reference numbering,
 * and reports duplicates/unresolved references.
 */
export function prepareFootnotes(
  slideSources: Array<{ source: string; slideIndex: number }>,
): PreparedFootnotes {
  const perSlide = slideSources.map(({ source, slideIndex }) => {
    const extracted = extractDefinitions(source, slideIndex);
    return {
      slideIndex,
      original: source,
      cleaned: blankSourceRanges(source, extracted.ranges),
      ranges: extracted.ranges,
      definitions: extracted.definitions,
      warnings: extracted.warnings,
    };
  });

  const seenLabels = new Set<string>();
  const definitions: FootnoteDefinition[] = [];
  const warnings: FootnoteDocumentWarning[] = [...perSlide.flatMap((item) => item.warnings)];
  for (const slide of perSlide) {
    for (const definition of slide.definitions) {
      if (seenLabels.has(definition.label)) {
        warnings.push({
          code: 'FOOTNOTE_DUPLICATE_LABEL',
          message: `脚注标签 [^${definition.label}] 在文档中重复定义；保留首次定义，后续定义未参与渲染。`,
          severity: 'warning',
          slideIndex: definition.slideIndex,
          line: definition.line + 1,
        });
        continue;
      }
      seenLabels.add(definition.label);
      definitions.push(definition);
    }
  }

  const numbers: Record<string, number> = {};
  const usedBySlide = perSlide.map(() => false);
  let nextNumber = 1;
  perSlide.forEach((slide, index) => {
    const result = scanReferenceOrder(slide.cleaned, seenLabels);
    if (result.used || result.unresolved.length > 0) {
      usedBySlide[index] = true;
    }
    for (const label of result.labels) {
      if (numbers[label] === undefined) {
        numbers[label] = nextNumber;
        nextNumber += 1;
      }
    }
    for (const label of result.unresolved) {
      warnings.push({
        code: 'FOOTNOTE_REFERENCE_UNRESOLVED',
        message: `脚注引用 [^${label}] 没有找到对应定义；按原文保留。`,
        severity: 'warning',
        slideIndex: slide.slideIndex,
      });
    }
  });

  const definitionsSource = definitions
    .map((definition) => definition.source)
    .join('\n\n');

  return {
    cleaned: perSlide.map((item) => item.cleaned),
    ranges: perSlide.map((item) => item.ranges),
    definitions,
    definitionsSource,
    numbers,
    warnings,
    usedBySlide,
  };
}
