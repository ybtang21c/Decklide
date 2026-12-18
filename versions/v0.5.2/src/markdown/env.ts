export interface RenderWarning {
  code: string;
  message: string;
  line?: number;
  slideIndex?: number;
}

import type { BuildListsMode, BuildMode } from '../deck/types';

export type BuildStep = number | 'final';

export interface RenderEnv {
  resolveAsset?: (src: string) => string | undefined;
  /** Resolve an inline/container font token through the shared P1 registry. */
  resolveFontStack?: (family: string) => string | undefined;
  remoteImagesAllowed?: boolean;
  /** Called for every remote image/video reference encountered while rendering. */
  onRemoteMedia?: (kind: 'image' | 'video', source: string) => void;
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
