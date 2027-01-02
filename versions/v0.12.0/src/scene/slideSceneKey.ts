import type { Deck, Slide, SlideSettings } from '../deck/types';
import type { RenderEnv, RenderWarning } from '../markdown/env';
import type { DeckTheme } from '../themes/schema';
import type { FontRuntimeSnapshot } from '../fonts/runtime';
import { sceneObjectId } from './slideSceneCache';

export const SLIDE_SCENE_CACHE_VERSION = 2;

/**
 * A cached scene's visual content does not depend on source line numbers, but
 * warning line numbers do. Shift them when a content-identical page moves.
 */
export function shiftWarningLines(
  warnings: RenderWarning[],
  lineDelta: number,
): RenderWarning[] {
  if (lineDelta === 0) return warnings;
  return warnings.map((warning) =>
    warning.line === undefined
      ? warning
      : { ...warning, line: warning.line + lineDelta },
  );
}

function stableValueKey(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableValueKey(item)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableValueKey(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function slideSettingsKey(settings: SlideSettings): string {
  const {
    slideNumbers: _slideNumbers,
    slideCount: _slideCount,
    ...sceneSettings
  } = settings;
  return stableValueKey(sceneSettings);
}

export interface SlideSceneKeyInput {
  deck: Deck;
  slide: Slide;
  theme: DeckTheme;
  renderEnv?: RenderEnv;
  fontRuntime: FontRuntimeSnapshot;
  footerText: string | undefined;
  autoscale: boolean;
  minAutoscale: number;
  baseWidth: number;
  baseHeight: number;
}

/**
 * Build a stable render-cache key from the page's actual render inputs, not
 * from transient Deck/Slide object identities. A reparse that leaves a page's
 * visible input and dependencies unchanged therefore keeps the same key.
 */
export function buildSlideSceneKey(input: SlideSceneKeyInput): string {
  const {
    deck,
    slide,
    theme,
    renderEnv,
    fontRuntime,
    footerText,
    autoscale,
    minAutoscale,
    baseWidth,
    baseHeight,
  } = input;

  const footnoteDependency = slide.usesFootnotes
    ? [deck.footnoteDefinitions, stableValueKey(deck.footnoteNumbers)]
    : null;
  const anchorDependency = slide.anchorLinkTargets.map(
    (target) => [target, deck.anchorTargets[target] !== undefined] as const,
  );

  return JSON.stringify([
    SLIDE_SCENE_CACHE_VERSION,
    slide.id,
    slide.sceneBody,
    slideSettingsKey(slide.settings),
    slide.usesFootnotes ? 1 : 0,
    anchorDependency,
    footnoteDependency,
    theme ? sceneObjectId(theme) : 0,
    renderEnv ? sceneObjectId(renderEnv) : 0,
    sceneObjectId(fontRuntime),
    baseWidth,
    baseHeight,
    autoscale ? 1 : 0,
    minAutoscale,
    footerText ?? '',
    deck.settings.backgroundImage ?? '',
    slide.settings.builds ?? deck.settings.builds ?? '',
    slide.settings.buildLists ?? deck.settings.buildLists ?? '',
  ]);
}
