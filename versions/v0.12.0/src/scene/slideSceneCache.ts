import type { RenderWarning } from '../markdown/env';

/**
 * A prepared slide scene is the final rendered result after Markdown parsing,
 * MathJax typesetting and auto-scale measurement. It is intentionally kept
 * outside React so switching between grid, single-slide, presentation and
 * presenter views can reuse it without re-running the expensive pipeline.
 */
export interface SlideSceneSidePads {
  left: number | null;
  right: number | null;
}

export interface SlideSceneSnapshot {
  /** `.ds-markdown` innerHTML after MathJax, fitting and build-state cleanup. */
  markdownHtml: string;
  /** `.ds-footer` innerHTML after MathJax; null when the slide has no footer. */
  footerHtml: string | null;
  /** The final `--ds-fit` value applied to the content area. */
  fit: number;
  overflow: boolean;
  warnings: RenderWarning[];
  buildSteps: number;
  sidePads: SlideSceneSidePads;
  /**
   * Slide.warningBaseLine used when warnings were produced. Visual content is
   * independent of this offset; cached warning line numbers are shifted by
   * the delta when the same page moves without changing its content.
   */
  warningBaseLine: number;
}

const MAX_SCENE_ENTRIES = 160;
const scenes = new Map<string, SlideSceneSnapshot>();
const objectIds = new WeakMap<object, number>();
let nextObjectId = 1;

/**
 * Stable per-object identity for cache keys. It is used for the theme, render
 * environment and font snapshot; slide content, footnote/anchor dependencies
 * and source line offsets are keyed separately by slideSceneKey so a reparse
 * alone does not invalidate every scene.
 */
export function sceneObjectId(value: object | null | undefined): number {
  if (!value) return 0;
  const existing = objectIds.get(value);
  if (existing !== undefined) return existing;
  const id = nextObjectId;
  nextObjectId += 1;
  objectIds.set(value, id);
  return id;
}

export function getSlideScene(key: string): SlideSceneSnapshot | undefined {
  const entry = scenes.get(key);
  if (!entry) return undefined;
  // Refresh insertion order for a small LRU-style bound.
  scenes.delete(key);
  scenes.set(key, entry);
  return entry;
}

export function putSlideScene(key: string, entry: SlideSceneSnapshot): void {
  scenes.delete(key);
  scenes.set(key, entry);
  while (scenes.size > MAX_SCENE_ENTRIES) {
    const oldest = scenes.keys().next().value;
    if (oldest === undefined) break;
    scenes.delete(oldest);
  }
}

export function clearSlideSceneCache(): void {
  scenes.clear();
}

/** Exposed for cache-focused tests and diagnostics. */
export function slideSceneCacheSize(): number {
  return scenes.size;
}
