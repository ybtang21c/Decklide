import type { MarkdownIt as MarkdownItType, Token } from 'markdown-it';
import type { BuildListsMode, BuildMode } from '../deck/types';
import {
  codeHighlightSpecFits,
  codeLinesFromContent,
  parseCodeHighlightSpec,
} from '../deck/codeHighlight';
import type { CodeHighlightSpec } from '../deck/codeHighlight';
import { addRenderWarning } from './env';
import type { RenderEnv } from './env';
import { rawHtmlIsAnchorOnly } from './rawHtml';

interface PendingHighlight {
  spec: CodeHighlightSpec;
  token: Token;
}

interface CodeHighlightMeta {
  specs: CodeHighlightSpec[];
  extraSteps: number[];
}

type PlannedEvent =
  | {
      kind: 'unit';
      token: Token;
      children: PlannedEvent[];
    }
  | {
      kind: 'media';
      token: Token;
      children: PlannedEvent[];
    }
  | {
      kind: 'code-extra';
      token: Token;
      specIndex: number;
      children: PlannedEvent[];
    };

type EffectiveMode = 'builds' | 'build-lists' | 'none';

function codeMarkerSpec(token: Token): string | null {
  if (token.type !== 'ds_layout_marker') return null;
  const meta = token.meta as { type?: string; spec?: unknown } | undefined;
  if (meta?.type !== 'code-highlight' || typeof meta.spec !== 'string') return null;
  return meta.spec;
}

function markerLine(token: Token): number | undefined {
  return token.map ? token.map[0] + 1 : undefined;
}

function isHeadingToken(token: Token): boolean {
  return token.type === 'heading_open';
}

function mediaOnlyImages(inline: Token | undefined): Token[] | null {
  if (!inline || inline.type !== 'inline' || !inline.children?.length) return null;
  const images: Token[] = [];
  for (const child of inline.children) {
    if (child.type === 'image') {
      images.push(child);
      continue;
    }
    if (child.type === 'softbreak' || child.type === 'hardbreak') continue;
    if (child.type === 'text' && child.content.trim() === '') continue;
    return null;
  }
  return images.length > 0 ? images : null;
}

/**
 * Footnote definitions are source blocks until markdown-it-footnote's tail
 * rule consumes them. Depending on plugin order this rule can see either the
 * definition tokens or the generated footnote block; both are static content
 * and must never become build units.
 */
function footnoteIgnoredTokens(tokens: Token[]): Set<Token> {
  const ignored = new Set<Token>();
  let definitionDepth = 0;
  let blockDepth = 0;
  for (const token of tokens) {
    if (token.type === 'footnote_reference_open') {
      definitionDepth += 1;
      ignored.add(token);
      continue;
    }
    if (token.type === 'footnote_reference_close') {
      definitionDepth = Math.max(0, definitionDepth - 1);
      ignored.add(token);
      continue;
    }
    if (token.type === 'footnote_block_open') {
      blockDepth += 1;
      ignored.add(token);
      continue;
    }
    if (token.type === 'footnote_block_close') {
      blockDepth = Math.max(0, blockDepth - 1);
      ignored.add(token);
      continue;
    }
    if (definitionDepth > 0 || blockDepth > 0) ignored.add(token);
  }
  return ignored;
}

function paragraphInline(tokens: Token[], openIndex: number): Token | undefined {
  for (let index = openIndex + 1; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type === 'paragraph_close') return undefined;
    if (token.type === 'inline') return token;
  }
  return undefined;
}

function anchorOnlyInline(inline: Token | undefined): boolean {
  if (!inline || inline.type !== 'inline' || !inline.children?.length) return false;
  let html = '';
  for (const child of inline.children) {
    if (child.type === 'html_inline') {
      html += child.content;
      continue;
    }
    if (child.type === 'softbreak' || child.type === 'hardbreak') {
      html += '\n';
      continue;
    }
    if (child.type === 'text') {
      if (child.content.trim() !== '') return false;
      html += child.content;
      continue;
    }
    return false;
  }
  return rawHtmlIsAnchorOnly(html);
}

function effectiveMode(env: RenderEnv): EffectiveMode {
  const builds = env.builds ?? false;
  const buildLists = env.buildLists ?? false;
  if (builds) return 'builds';
  if (buildLists) return 'build-lists';
  return 'none';
}

function flattenEvents(events: PlannedEvent[]): PlannedEvent[] {
  const output: PlannedEvent[] = [];
  for (const event of events) {
    output.push(event);
    if (event.children.length > 0) {
      output.push(...flattenEvents(event.children));
    }
  }
  return output;
}

function setTokenStep(token: Token, step: number): void {
  token.attrSet('data-ds-build-step', String(step));
}

/**
 * Plans and marks the build sequence for one slide.
 *
 * The rendered HTML always contains the final content. Build state is applied
 * later by visibility-only DOM updates (see SlideCanvas), so autoscale and
 * geometry can be measured once against the final state and never change when
 * advancing or retreating a build step. Code-highlight commands add extra
 * steps without their own DOM units.
 */
export function buildPlanPlugin(md: MarkdownItType): void {
  md.core.ruler.after('inline', 'ds_build_plan', (state) => {
    const env = state.env as RenderEnv;
    const mode = effectiveMode(env);
    const pending: PendingHighlight[] = [];
    const dropped = new Set<Token>();
    const specsByFence = new Map<Token, CodeHighlightSpec[]>();

    const invalidatePending = (message: string): void => {
      for (const item of pending) {
        dropped.add(item.token);
        addRenderWarning(env, 'CODE_HIGHLIGHT', message, markerLine(item.token));
      }
      pending.length = 0;
    };

    // Pair consecutive [.code-highlight] commands with the next fence. The
    // commands are removed before block planning below.
    for (const token of state.tokens) {
      const markerSpec = codeMarkerSpec(token);
      if (markerSpec !== null) {
        dropped.add(token);
        const parsed = parseCodeHighlightSpec(markerSpec);
        if (!parsed.spec) {
          addRenderWarning(
            env,
            'CODE_HIGHLIGHT',
            parsed.error ?? '代码高亮命令值无效。',
            markerLine(token),
          );
          continue;
        }
        pending.push({ spec: parsed.spec, token });
        continue;
      }

      if (token.type === 'fence') {
        if (pending.length === 0) continue;
        const fenceLevel = token.level;
        const wrongLevel = pending.some((item) => item.token.level !== fenceLevel);
        const lineCount = codeLinesFromContent(token.content).length;
        const validSpecs: CodeHighlightSpec[] = [];
        for (const item of pending) {
          dropped.add(item.token);
          if (wrongLevel) {
            addRenderWarning(
              env,
              'CODE_HIGHLIGHT',
              '代码高亮命令与目标围栏不在同一容器层级；该组命令已忽略。',
              markerLine(item.token),
            );
            continue;
          }
          if (codeHighlightSpecFits(item.spec, lineCount)) {
            validSpecs.push(item.spec);
          } else {
            addRenderWarning(
              env,
              'CODE_HIGHLIGHT',
              `代码高亮范围超出代码块行数（共 ${lineCount} 行）；该步骤已忽略。`,
              markerLine(item.token),
            );
          }
        }
        if (validSpecs.length > 0 && !wrongLevel) {
          specsByFence.set(token, validSpecs);
        }
        pending.length = 0;
        continue;
      }

      if (pending.length > 0) {
        invalidatePending(
          '代码高亮命令必须紧邻目标围栏代码块（仅允许空行或其他高亮命令）；已忽略这些命令。',
        );
      }
    }
    if (pending.length > 0) {
      invalidatePending('代码高亮命令后没有目标围栏代码块；已忽略这些命令。');
    }

    const tokens = state.tokens.filter((token) => {
      if (dropped.has(token)) return false;
      if (codeMarkerSpec(token) !== null) return false;
      return true;
    });

    const ignoredFootnotes = footnoteIgnoredTokens(tokens);
    const mainTitleToken =
      mode === 'builds'
        ? tokens.find(
            (token) => !ignoredFootnotes.has(token) && isHeadingToken(token),
          ) ?? null
        : null;

    const events: PlannedEvent[] = [];
    const listStack: Array<{ token: Token; event: PlannedEvent | null }> = [];
    let footnoteDepth = 0;

    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      if (ignoredFootnotes.has(token)) continue;

      if (token.type === 'footnote_block_open') {
        footnoteDepth += 1;
        continue;
      }
      if (token.type === 'footnote_block_close') {
        footnoteDepth = Math.max(0, footnoteDepth - 1);
        continue;
      }
      if (footnoteDepth > 0) continue;

      if (token.type === 'ds_layout_marker') continue;

      if (token.type === 'list_item_open') {
        let event: PlannedEvent | null = null;
        if (mode !== 'none') {
          event = { kind: 'unit', token, children: [] };
          events.push(event);
        }
        listStack.push({ token, event });
        continue;
      }
      if (token.type === 'list_item_close') {
        listStack.pop();
        continue;
      }

      const owner = listStack.length > 0 ? listStack[listStack.length - 1].event : null;
      const insideList = listStack.length > 0;

      if (token.type === 'fence') {
        const specs = specsByFence.get(token) ?? [];
        let fenceUnit: PlannedEvent | null = null;
        if (mode === 'builds' && !insideList) {
          fenceUnit = { kind: 'unit', token, children: [] };
          events.push(fenceUnit);
        } else if (mode === 'builds' && insideList) {
          fenceUnit = null;
        }
        const stepTarget = insideList ? owner : fenceUnit;
        for (let specIndex = 1; specIndex < specs.length; specIndex += 1) {
          const extra: PlannedEvent = {
            kind: 'code-extra',
            token,
            specIndex,
            children: [],
          };
          if (stepTarget) {
            stepTarget.children.push(extra);
          } else {
            events.push(extra);
          }
        }
        continue;
      }

      if (token.type === 'code_block') {
        if (mode === 'builds' && !insideList) {
          events.push({ kind: 'unit', token, children: [] });
        }
        continue;
      }

      if (token.type === 'paragraph_open') {
        if (mode !== 'builds' || insideList) continue;
        const inline = paragraphInline(tokens, index);
        if (anchorOnlyInline(inline)) continue;
        const media = mediaOnlyImages(inline);
        if (media) {
          for (const image of media) {
            events.push({ kind: 'media', token: image, children: [] });
          }
        } else {
          events.push({ kind: 'unit', token, children: [] });
        }
        continue;
      }

      if (token.type === 'heading_open') {
        if (
          mode === 'builds' &&
          !insideList &&
          token !== mainTitleToken
        ) {
          events.push({ kind: 'unit', token, children: [] });
        }
        continue;
      }

      if (
        token.type === 'table_open' ||
        token.type === 'ds_math_block' ||
        token.type === 'html_block' ||
        token.type === 'hr'
      ) {
        if (
          mode === 'builds' &&
          !insideList &&
          !(token.type === 'html_block' && rawHtmlIsAnchorOnly(token.content))
        ) {
          events.push({ kind: 'unit', token, children: [] });
        }
      }
    }

    const flattened = flattenEvents(events);
    const activeMode = env.builds ? env.builds : env.buildLists ?? false;
    const initialUnit =
      mode !== 'none' && activeMode === 'notFirst'
        ? flattened.find((event) => event.kind === 'unit' || event.kind === 'media') ?? null
        : null;

    const codeStepByFence = new Map<Token, CodeHighlightMeta>();
    for (const [fence, specs] of specsByFence) {
      codeStepByFence.set(fence, { specs, extraSteps: [] });
    }

    let nextStep = 1;
    let totalSteps = 0;
    for (const event of flattened) {
      const step = event === initialUnit ? 0 : nextStep++;
      if (event.kind === 'code-extra') {
        const meta = codeStepByFence.get(event.token);
        if (meta) {
          meta.extraSteps[event.specIndex - 1] = step;
        }
      } else {
        setTokenStep(event.token, step);
      }
      if (step > totalSteps) totalSteps = step;
    }

    for (const [fence, meta] of codeStepByFence) {
      const existing = fence.meta && typeof fence.meta === 'object' ? fence.meta : {};
      fence.meta = {
        ...(existing as Record<string, unknown>),
        dsCodeHighlight: meta,
      };
    }

    env.buildStepCount = totalSteps;
    state.tokens = tokens;
    return true;
  });
}

// Backwards-compatible export used by older imports.
export const buildListsPlugin = buildPlanPlugin;
