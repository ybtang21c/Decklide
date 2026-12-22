export interface RenderWarning {
  code: string;
  message: string;
  line?: number;
  slideIndex?: number;
}

import type { BuildListsMode, BuildMode } from '../deck/types';
import type { MediaIntrinsicInfo } from '../media/intrinsic';

export type BuildStep = number | 'final';

export interface RenderEnv {
  resolveAsset?: (src: string) => string | undefined;
  /**
   * 100% logical dimensions for a media source (DPI-aware where available).
   * Used by explicit percentage sizes; absent values fall back to the
   * browser's natural pixel size at 72 DPI.
   */
  resolveMediaInfo?: (src: string) => MediaIntrinsicInfo | undefined;
  /** Resolve an inline/container font token through the shared P1 registry. */
  resolveFontStack?: (family: string) => string | undefined;
  remoteImagesAllowed?: boolean;
  /** Explicit app preference allowing autoscale below the default 55% floor. */
  allowDeepAutoscale?: boolean;
  /** Called for every remote image/video reference encountered while rendering. */
  onRemoteMedia?: (kind: 'image' | 'video', source: string) => void;
  /** A known local PDF rendering failure, resolved from the asset list. */
  resolveMediaFailure?: (src: string) => { code: string; message: string } | undefined;
  /** Called for local PDF references while collecting deck-wide reference data. */
  onLocalPdf?: (source: string) => void;
  /** Deck-wide `background-image` command, injected into slide-body renders. */
  globalBackgroundImage?: string;
  /** True when a slide body has content other than full-background media. */
  hasForegroundContent?: boolean;
  /** Marks a renderMarkdown call as a slide-body render eligible for global-image injection. */
  slideBodyRender?: boolean;
  warnings?: RenderWarning[];
  /** Slide-local offset used only for human-readable warning line numbers. */
  lineOffset?: number;
  buildLists?: BuildListsMode;
  builds?: BuildMode;
  buildStep?: BuildStep;
  buildStepCount?: number;
  /** Deduplicated document-wide footnote definitions appended at render time. */
  footnoteDefinitions?: string;
  /** Document-wide footnote label -> first-reference number. */
  footnoteNumbers?: Record<string, number>;
  /** Stable slide key used to keep generated footnote DOM ids unique. */
  footnoteSlideId?: string;
  /** Unique document anchor id -> target slide index. */
  anchorTargets?: Record<string, number>;
  /** Per-render stack for balancing whitelisted raw HTML tags. */
  htmlTagStack?: string[];
}

export function addRenderWarning(
  env: RenderEnv | undefined,
  code: string,
  message: string,
  line?: number,
): void {
  if (!env?.warnings) return;
  const offset = env.lineOffset;
  const absoluteLine =
    line !== undefined && offset !== undefined ? line + offset : line;
  const duplicate = env.warnings.some(
    (item) => item.code === code && item.message === message && item.line === absoluteLine,
  );
  if (duplicate) return;
  env.warnings.push({
    code,
    message,
    line: absoluteLine,
  });
}
