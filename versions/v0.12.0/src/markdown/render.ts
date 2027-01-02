import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import taskLists from 'markdown-it-task-lists';
import type { MarkdownIt as MarkdownItType, Token } from 'markdown-it';
import type { BuildListsMode, BuildMode } from '../deck/types';
import { addRenderWarning } from './env';
import {
  activeCodeLines,
  codeLinesFromContent,
} from '../deck/codeHighlight';
import type { CodeHighlightSpec } from '../deck/codeHighlight';
import { renderFocusedCodeLines } from './codeLines';
import { renderTokenAttributes } from './attrs';
import type { RenderEnv, RenderWarning } from './env';
import { highlightCode } from './highlight';
import { mathPlugin } from './mathPlugin';
import { mediaPlugin } from './mediaPlugin';
import { styleContainers } from './stylePlugin';
import { buildPlanPlugin } from './buildPlugin';
import { columnsPlugin } from './columnPlugin';
import { sourceListNumberingPlugin } from './sourceListPlugin';
import { tableWidthsPlugin } from './tableWidths';
import { rawHtmlPlugin } from './rawHtml';
import { taskListCheckboxPlugin } from './taskListCheckboxPlugin';

export interface RenderResult {
  html: string;
  warnings: RenderWarning[];
  buildSteps: number;
}

const md = new MarkdownIt({
  html: true,
  breaks: true,
  linkify: true,
  typographer: false,
});

md.use(rawHtmlPlugin);
md.use(footnote);

// markdown-it-footnote numbers within one render call. Decklide resolves
// definitions document-wide, so keep its layout while using the global first-
// reference number and a per-slide DOM id prefix.
md.renderer.rules.footnote_anchor_name = (tokens, index, _options, env) => {
  const token = tokens[index];
  const macro = token.meta as { id?: number; label?: string } | undefined;
  const renderEnv = env as RenderEnv | undefined;
  const slideKey = renderEnv?.footnoteSlideId ?? 'slide';
  const label = macro?.label;
  const globalNumber =
    label && renderEnv?.footnoteNumbers
      ? renderEnv.footnoteNumbers[label]
      : undefined;
  const number =
    globalNumber !== undefined
      ? globalNumber
      : Number(macro?.id ?? 0) + 1;
  return label
    ? `${slideKey}-n${number}`
    : `${slideKey}-inline-${number}`;
};

// The generated <ol> resets per page; mark each item with the document-wide
// number so a page that only cites footnote #2 does not display a local "1.".
md.renderer.rules.footnote_open = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const macro = token.meta as
    | { id?: number; label?: string; subId?: number }
    | undefined;
  const renderEnv = env as RenderEnv | undefined;
  const label = macro?.label;
  const globalNumber =
    label && renderEnv?.footnoteNumbers
      ? renderEnv.footnoteNumbers[label]
      : undefined;
  const anchorName =
    md.renderer.rules.footnote_anchor_name?.(tokens, index, options, env, self) ??
    `fn${index}`;
  const suffix =
    Number(macro?.subId ?? 0) > 0 ? `:${macro?.subId}` : '';
  const value =
    globalNumber !== undefined ? ` value="${globalNumber}"` : '';
  return `<li id="fn${anchorName}${suffix}" class="footnote-item"${value}>`;
};

md.renderer.rules.footnote_caption = (tokens, index, _options, env) => {
  const token = tokens[index];
  const macro = token.meta as
    | { id?: number; label?: string; subId?: number }
    | undefined;
  const renderEnv = env as RenderEnv | undefined;
  const label = macro?.label;
  const globalNumber =
    label && renderEnv?.footnoteNumbers
      ? renderEnv.footnoteNumbers[label]
      : undefined;
  let display = String(globalNumber ?? Number(macro?.id ?? 0) + 1);
  if (Number(macro?.subId ?? 0) > 0) display += `:${macro?.subId}`;
  return `[${display}]`;
};

// Render each page's referenced footnotes in document-wide number order while
// retaining the definition list structure produced by markdown-it-footnote.
md.core.ruler.after('footnote_tail', 'ds_footnote_order', (state) => {
  const env = state.env as RenderEnv;
  const numbers = env.footnoteNumbers;
  if (!numbers) return true;
  const input = state.tokens;
  const output: Token[] = [];
  let index = 0;
  while (index < input.length) {
    const token = input[index];
    if (token.type !== 'footnote_block_open') {
      output.push(token);
      index += 1;
      continue;
    }
    output.push(token);
    index += 1;
    const items: Token[][] = [];
    let current: Token[] | null = null;
    let blockClose: Token | null = null;
    while (index < input.length) {
      const inner = input[index];
      if (inner.type === 'footnote_open') {
        current = [inner];
        index += 1;
        continue;
      }
      if (current) {
        current.push(inner);
        if (inner.type === 'footnote_close') {
          items.push(current);
          current = null;
        }
        index += 1;
        continue;
      }
      if (inner.type === 'footnote_block_close') {
        blockClose = inner;
        index += 1;
        break;
      }
      output.push(inner);
      index += 1;
    }
    items.sort((left, right) => {
      const leftLabel = (left[0]?.meta as { label?: string } | undefined)?.label;
      const rightLabel = (right[0]?.meta as { label?: string } | undefined)?.label;
      const leftNumber = leftLabel ? numbers[leftLabel] : undefined;
      const rightNumber = rightLabel ? numbers[rightLabel] : undefined;
      return (
        (leftNumber ?? Number.MAX_SAFE_INTEGER) -
        (rightNumber ?? Number.MAX_SAFE_INTEGER)
      );
    });
    for (const item of items) output.push(...item);
    if (blockClose) output.push(blockClose);
  }
  state.tokens = output;
  return true;
});

md.use(taskLists, { enabled: false });
md.use(taskListCheckboxPlugin);
md.use(styleContainers);
md.use(mathPlugin);
md.use(mediaPlugin);
md.use(tableWidthsPlugin);
md.use(buildPlanPlugin);
md.use(sourceListNumberingPlugin);
md.use(columnsPlugin);

md.renderer.rules.fence = (tokens, index) => {
  const token = tokens[index];
  const info = token.info ? md.utils.unescapeAll(token.info).trim() : '';
  const language = info.split(/\s+/g)[0] ?? '';
  const raw = token.content;
  const meta = token.meta as
    | {
        dsCodeHighlight?: {
          specs: CodeHighlightSpec[];
          extraSteps: number[];
        };
      }
    | undefined;
  const codeHighlight = meta?.dsCodeHighlight;
  const hasHighlight = Boolean(codeHighlight && codeHighlight.specs.length > 0);
  const extraAttributes: Record<string, string | undefined> = {
    class: hasHighlight ? 'ds-code ds-code--focused' : 'ds-code',
    'data-language': language || undefined,
  };
  if (hasHighlight && codeHighlight) {
    extraAttributes['data-ds-code-specs'] = JSON.stringify(codeHighlight.specs);
    extraAttributes['data-ds-code-extra-steps'] = JSON.stringify(
      codeHighlight.extraSteps,
    );
  }
  const attributes = renderTokenAttributes(
    token,
    md.utils.escapeHtml,
    extraAttributes,
  );

  if (hasHighlight && codeHighlight) {
    const lines = codeLinesFromContent(raw);
    const sourceText = lines.join('\n');
    const highlighted = language
      ? highlightCode(sourceText, language) ?? md.utils.escapeHtml(sourceText)
      : md.utils.escapeHtml(sourceText);
    // The server-rendered default is the final state. Build steps update the
    // active-line classes through the same data attributes without changing
    // DOM structure or layout.
    const finalState = codeHighlight.specs[codeHighlight.specs.length - 1];
    const activeLines = activeCodeLines(finalState, lines.length);
    const focused = renderFocusedCodeLines(highlighted, activeLines);
    return `<pre${attributes}><code class="hljs">${focused}</code></pre>`;
  }

  const highlighted = language
    ? highlightCode(raw, language) ?? md.utils.escapeHtml(raw)
    : md.utils.escapeHtml(raw);
  return `<pre${attributes}><code class="hljs">${highlighted}</code></pre>`;
};

function classifyHref(href: string): 'internal' | 'external' | 'relative' | 'blocked' {
  const trimmed = href.trim();
  if (!trimmed) return 'blocked';
  if (trimmed.startsWith('#')) return 'internal';
  if (/^(?:https?:|mailto:)/i.test(trimmed)) return 'external';
  if (trimmed.startsWith('//')) return 'external';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return 'blocked';
  return 'relative';
}

function removeAttribute(token: Token, name: string): void {
  if (!token.attrs) return;
  token.attrs = token.attrs.filter(([key]) => key !== name);
}

md.renderer.rules.link_open = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const href = String(token.attrGet('href') ?? '');
  const kind = classifyHref(href);
  const renderEnv = env as RenderEnv | undefined;

  if (kind === 'blocked') {
    removeAttribute(token, 'href');
    token.attrJoin('class', 'ds-link-blocked');
    token.attrSet('title', '链接已被安全策略拦截');
    token.attrSet('aria-disabled', 'true');
    addRenderWarning(
      renderEnv,
      'LINK_PROTOCOL_BLOCKED',
      `链接协议不受支持，已移除可执行目标：${href}`,
    );
  } else if (kind === 'external') {
    token.attrSet('target', '_blank');
    token.attrSet('rel', 'noopener noreferrer');
    token.attrJoin('class', 'ds-external-link');
  } else if (kind === 'internal' && renderEnv?.anchorTargets) {
    let targetId = href.slice(1);
    try {
      targetId = decodeURIComponent(targetId);
    } catch {
      // Keep the raw fragment when it is not valid percent-encoding.
    }
    const targetSlide = renderEnv.anchorTargets[targetId];
    if (targetSlide === undefined) {
      removeAttribute(token, 'href');
      token.attrJoin('class', 'ds-link-blocked');
      token.attrSet('title', '文档锚点不存在或重复定义');
      token.attrSet('aria-disabled', 'true');
    } else {
      // The target slide index is deliberately not stored in the cached HTML:
      // structural edits may move the target without changing the link's
      // validity. Slides defer navigation to the current deck's anchor map.
      token.attrJoin('class', 'ds-anchor-link');
      token.attrSet('data-ds-anchor-id', targetId);
    }
  }
  return self.renderToken(tokens, index, options);
};

md.core.ruler.after('inline', 'ds_fit_headings', (state) => {
  const tokens = state.tokens;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type !== 'heading_open') continue;
    const inline = tokens[index + 1];
    if (!inline || inline.type !== 'inline' || !inline.children) continue;
    const first = inline.children[0];
    if (!first || first.type !== 'text') continue;
    if (!/^\[fit\]\s+/i.test(first.content)) continue;
    first.content = first.content.replace(/^\[fit\]\s+/i, '');
    inline.content = inline.content.replace(/^\[fit\]\s+/i, '');
    token.attrJoin('class', 'ds-fit');
  }
  return true;
});

/**
 * Inject the deck-wide `background-image` command into each slide body after
 * build planning. This keeps the global image out of the build sequence while
 * still using the same media resolution, warnings and image-filter rendering.
 */
md.core.ruler.push('ds_global_background', (state) => {
  const env = state.env as RenderEnv | undefined;
  const source = env?.globalBackgroundImage?.trim();
  if (!env || !source || !env.slideBodyRender) return true;

  const open = new state.Token('paragraph_open', 'p', 1);
  open.block = true;
  open.level = 0;

  const inline = new state.Token('inline', '', 0);
  inline.block = true;
  inline.level = 1;
  inline.content = '';
  inline.children = [];

  const image = new state.Token('image', 'img', 0);
  image.attrs = [
    ['src', source],
    ['alt', ''],
  ];
  image.content = '';
  image.level = 2;
  image.meta = { dsGlobalBackground: true };
  inline.children.push(image);

  const close = new state.Token('paragraph_close', 'p', -1);
  close.block = true;
  close.level = 0;

  state.tokens = [open, inline, close, ...state.tokens];
  return true;
});

function createEnv(env: RenderEnv | undefined): {
  env: RenderEnv;
  warnings: RenderWarning[];
} {
  const warnings = env?.warnings ?? [];
  return {
    warnings,
    env: {
      ...env,
      warnings,
      buildStepCount: 0,
      htmlTagStack: [],
    },
  };
}

function finalizeHtmlWarnings(env: RenderEnv): void {
  const stack = env.htmlTagStack;
  if (!stack || stack.length === 0) return;
  env.warnings?.push({
    code: 'HTML_TAG_UNCLOSED',
    message: `原始 HTML 标签未匹配结束：${stack.map((name) => `<${name}>`).join('、')}；浏览器会在元素边界自动闭合。`,
  });
}

export function renderMarkdown(
  source: string,
  options: RenderEnv = {},
): RenderResult {
  const { env, warnings } = createEnv(options);
  env.slideBodyRender = true;
  const renderSource =
    options.footnoteDefinitions && options.footnoteDefinitions.trim()
      ? `${source}\n\n${options.footnoteDefinitions}`
      : source;
  const html = md.render(renderSource, env as never);
  finalizeHtmlWarnings(env);
  return { html, warnings, buildSteps: env.buildStepCount ?? 0 };
}

export function renderInlineMarkdown(
  source: string,
  options: RenderEnv = {},
): RenderResult {
  const { env, warnings } = createEnv(options);
  env.slideBodyRender = false;
  const html = md.renderInline(source, env as never);
  finalizeHtmlWarnings(env);
  return { html, warnings, buildSteps: 0 };
}

export function getSlideBuildStepCount(
  source: string,
  builds: BuildMode,
  buildLists: BuildListsMode,
): number {
  const env: RenderEnv = {
    warnings: [],
    builds,
    buildLists,
    buildStep: 'final',
    buildStepCount: 0,
  };
  md.parse(source, env as never);
  return env.buildStepCount ?? 0;
}

export function exposeMarkdownItForTests(): MarkdownItType {
  return md;
}
