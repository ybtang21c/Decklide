import type { Deck, Slide } from './types';
import type { RenderEnv, RenderWarning } from '../markdown/env';
import { renderMarkdown } from '../markdown/render';
import type { ViewerIssue } from '../types/viewer';

export interface SlideRenderWarning extends RenderWarning {
  slideIndex: number;
}

/** Offline dependency warnings are independent of the online-allow switch. */
export function analyzeSlide(slide: Slide, env: RenderEnv): RenderWarning[] {
  return renderMarkdown(slide.renderBody ?? slide.body, {
    ...env,
    remoteImagesAllowed: false,
    lineOffset: slide.startLine,
  }).warnings;
}

function warningKey(item: {
  code: string;
  message: string;
  line?: number;
  slideIndex?: number;
}): string {
  return `${item.slideIndex ?? ''}|${item.line ?? ''}|${item.code}|${item.message}`;
}

export function dedupeWarnings<T extends {
  code: string;
  message: string;
  line?: number;
  column?: number;
  slideIndex?: number;
  severity?: string;
}>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const key = warningKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function collectIssues(
  deck: Deck,
  slideWarnings: SlideRenderWarning[],
  themeWarning: string | undefined,
  notice: string | null,
  allowRemoteImages: boolean,
): ViewerIssue[] {
  const deckIssues: ViewerIssue[] = deck.warnings.map((warning) => ({
    ...warning,
    origin: 'deck',
  }));
  const renderIssues: ViewerIssue[] = slideWarnings
    .filter((warning) => !(allowRemoteImages && warning.code === 'MEDIA_REMOTE_BLOCKED'))
    .map((warning) => ({
      ...warning,
      severity: 'warning' as const,
      origin: 'render',
    }));
  const themeIssues: ViewerIssue[] = themeWarning
    ? [
        {
          code: 'THEME_MAPPING',
          message: themeWarning,
          severity: 'warning',
          origin: 'theme',
        },
      ]
    : [];
  const runtimeIssues: ViewerIssue[] = notice
    ? [
        {
          code: 'SOURCE_THEME_CHANGED',
          message: notice,
          severity: 'warning',
          origin: 'runtime',
        },
      ]
    : [];
  const issues = dedupeWarnings([
    ...deckIssues,
    ...renderIssues,
    ...themeIssues,
    ...runtimeIssues,
  ]);
  return issues.sort((a, b) => {
    const slideA = a.slideIndex ?? -1;
    const slideB = b.slideIndex ?? -1;
    if (slideA !== slideB) return slideA - slideB;
    return (a.line ?? 0) - (b.line ?? 0);
  });
}
