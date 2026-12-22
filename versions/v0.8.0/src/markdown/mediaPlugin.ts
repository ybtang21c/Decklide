import type { MarkdownIt as MarkdownItType, Token } from 'markdown-it';
import { addRenderWarning } from './env';
import type { RenderEnv } from './env';
import { isRemoteMediaSource } from '../remote/url';
import { isPdfSource, isRemotePdfSource } from '../pdf/source';
import type { MediaIntrinsicInfo } from '../media/intrinsic';

type MediaPlacement = 'background' | 'inline';
type MediaSide = 'left' | 'right' | null;
type MediaSize = 'auto' | 'fill' | 'fit' | 'percent';
type MediaIntent = 'informative' | 'decorative';
type MediaPreset = 'bn' | 'vivid' | 'noir' | 'chrome' | 'fade';
type ThemeControl = 'filtered' | 'original';

type MediaFilterName =
  | 'saturation'
  | 'blur'
  | 'contrast'
  | 'brightness'
  | 'exposure'
  | 'vignette'
  | 'sepia'
  | 'sharpen';

const FILTER_NAMES: MediaFilterName[] = [
  'saturation',
  'blur',
  'contrast',
  'brightness',
  'exposure',
  'vignette',
  'sepia',
  'sharpen',
];

const FILTER_RANGES: Record<MediaFilterName, readonly [number, number]> = {
  saturation: [0, 2],
  blur: [0, 1],
  contrast: [0, 2],
  brightness: [-1, 1],
  exposure: [-2, 2],
  vignette: [-1, 1],
  sepia: [0, 1],
  sharpen: [0, 1],
};

const PRESET_ORDER: MediaPreset[] = ['bn', 'vivid', 'noir', 'chrome', 'fade'];

interface MediaFilterValues {
  saturation?: number;
  blur?: number;
  contrast?: number;
  brightness?: number;
  exposure?: number;
  vignette?: number;
  sepia?: number;
  sharpen?: number;
}

export interface MediaOptions {
  placement: MediaPlacement;
  side: MediaSide;
  size: MediaSize;
  /** Deckset percentage scale of the image's original logical size. */
  scalePercent?: number;
  alt?: string;
  /** Effective accessibility intent after applying Deckset defaults. */
  decorative: boolean;
  themeControl?: ThemeControl;
  presets: MediaPreset[];
  filters: MediaFilterValues;
  alpha?: number;
  cornerRadius?: number;
}

interface MediaWarning {
  code: string;
  message: string;
}

interface MediaRowMeta {
  columns: number;
  start: boolean;
  end: boolean;
}

interface MediaTokenMeta {
  dsMediaRow?: MediaRowMeta;
  dsInlineFlow?: boolean;
  dsGlobalBackground?: boolean;
  dsColumnHasText?: boolean;
}

interface MediaGroupMeta {
  kind: 'inline' | 'background' | 'split';
  count: number;
  columns?: number;
}

const FILTER_RANGE_TEXT: Record<MediaFilterName, string> = {
  saturation: '0–2',
  blur: '0–1',
  contrast: '0–2',
  brightness: '-1–1',
  exposure: '-2–2',
  vignette: '-1–1',
  sepia: '0–1',
  sharpen: '0–1',
};

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if (first === last && (first === '"' || first === "'")) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function tokenizeMediaArgs(input: string): {
  tokens: string[];
  errors: string[];
} {
  const tokens: string[] = [];
  const errors: string[] = [];
  let index = 0;

  while (index < input.length) {
    while (index < input.length && (/\s/.test(input[index]) || input[index] === ',')) {
      index += 1;
    }
    if (index >= input.length) break;

    const start = index;
    let depth = 0;
    let quote: '"' | "'" | null = null;
    while (index < input.length) {
      const char = input[index];
      if (char === '\\') {
        index += 2;
        continue;
      }
      if (quote) {
        if (char === quote) quote = null;
        index += 1;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        index += 1;
        continue;
      }
      if (char === '(') depth += 1;
      else if (char === ')') {
        if (depth === 0) {
          errors.push('媒体选项出现多余的右括号');
        } else {
          depth -= 1;
        }
      }
      if (depth === 0 && (/\s/.test(char) || char === ',')) break;
      index += 1;
    }
    if (quote) errors.push('媒体选项中的引号未闭合');
    if (depth > 0) errors.push('媒体选项中的括号未闭合');
    const token = input.slice(start, index).trim();
    if (token) tokens.push(token);
  }

  return { tokens, errors };
}

function parseNumeric(value: string): number | undefined {
  const normalized = stripQuotes(value).trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return undefined;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : undefined;
}

function clampFilterValue(
  name: MediaFilterName,
  value: number,
  token: string,
  warnings: MediaWarning[],
): number {
  const [min, max] = FILTER_RANGES[name];
  if (value < min || value > max) {
    const clamped = Math.min(max, Math.max(min, value));
    warnings.push({
      code: 'MEDIA_FILTER',
      message: `${token} 超出范围 ${FILTER_RANGE_TEXT[name]}，已钳制为 ${clamped}。`,
    });
    return clamped;
  }
  return value;
}

function isFilterName(value: string): value is MediaFilterName {
  return (FILTER_NAMES as string[]).includes(value);
}

export function parseMediaOptions(content: string): {
  options: MediaOptions;
  warnings: MediaWarning[];
} {
  const { tokens, errors } = tokenizeMediaArgs(content);
  const warnings: MediaWarning[] = errors.map((message) => ({
    code: 'MEDIA_OPTIONS',
    message,
  }));

  let placement: MediaPlacement = 'background';
  let side: MediaSide = null;
  let size: MediaSize = 'auto';
  let sizeExplicit = false;
  let scalePercent: number | undefined;
  let alt: string | undefined;
  let altSeen = 0;
  let intent: MediaIntent | undefined;
  let intentSeen = 0;
  let themeControl: ThemeControl | undefined;
  let themeControlSeen = 0;
  const presetSet = new Set<MediaPreset>();
  const filters: MediaFilterValues = {};
  let alpha: number | undefined;
  let alphaSeen = 0;
  let cornerRadius: number | undefined;
  let cornerSeen = 0;
  let placementSeen = 0;
  let sideSeen = 0;
  let sizeSeen = 0;

  for (const token of tokens) {
    if (token === 'background' || token === 'inline') {
      placement = token;
      placementSeen += 1;
      continue;
    }
    if (token === 'left' || token === 'right') {
      side = token;
      sideSeen += 1;
      continue;
    }
    if (token === 'fit' || token === 'fill') {
      size = token;
      sizeExplicit = true;
      scalePercent = undefined;
      sizeSeen += 1;
      continue;
    }
    if (token === 'informative' || token === 'decorative') {
      intent = token;
      intentSeen += 1;
      continue;
    }
    if (token === 'filtered' || token === 'original') {
      themeControl = token;
      themeControlSeen += 1;
      continue;
    }
    const percent = /^([0-9]+)%$/.exec(token);
    if (percent) {
      const number = Number(percent[1]);
      if (number < 1 || number > 1000) {
        warnings.push({
          code: 'MEDIA_OPTIONS',
          message: `媒体百分比超出 1–1000：${token}`,
        });
      } else {
        scalePercent = number;
        size = 'percent';
        sizeExplicit = true;
        sizeSeen += 1;
      }
      continue;
    }
    if (token.startsWith('alt(') && token.endsWith(')')) {
      alt = stripQuotes(token.slice(4, -1));
      altSeen += 1;
      continue;
    }
    if (token === 'bw' || token === 'bn') {
      presetSet.add('bn');
      continue;
    }
    if (
      token === 'vivid' ||
      token === 'noir' ||
      token === 'chrome' ||
      token === 'fade'
    ) {
      presetSet.add(token);
      continue;
    }
    const functionMatch = /^([a-z][a-z0-9-]*)\((.*)\)$/.exec(token);
    if (functionMatch) {
      const name = functionMatch[1];
      const rawValue = functionMatch[2].trim();
      if (name === 'alpha') {
        const value = parseNumeric(rawValue);
        if (value === undefined) {
          warnings.push({
            code: 'MEDIA_FILTER',
            message: `alpha 参数无效：${token}`,
          });
        } else {
          if (alphaSeen > 0) {
            warnings.push({
              code: 'MEDIA_FILTER',
              message: '同一媒体重复 alpha(...)，采用最后一个。',
            });
          }
          let alphaValue = value;
          if (value < 0 || value > 1) {
            alphaValue = Math.min(1, Math.max(0, value));
            warnings.push({
              code: 'MEDIA_FILTER',
              message: `${token} 超出范围 0–1，已钳制为 ${alphaValue}。`,
            });
          }
          alpha = alphaValue;
          alphaSeen += 1;
        }
        continue;
      }
      if (name === 'corner-radius') {
        const value = parseNumeric(rawValue);
        if (value === undefined || value < 0) {
          warnings.push({
            code: 'MEDIA_FILTER',
            message: `corner-radius 参数无效：${token}`,
          });
        } else {
          if (cornerSeen > 0) {
            warnings.push({
              code: 'MEDIA_FILTER',
              message: '同一媒体重复 corner-radius(...)，采用最后一个。',
            });
          }
          cornerRadius = value;
          cornerSeen += 1;
        }
        continue;
      }
      if (isFilterName(name)) {
        const value = parseNumeric(rawValue);
        if (value === undefined) {
          warnings.push({
            code: 'MEDIA_FILTER',
            message: `媒体滤镜参数无效：${token}`,
          });
        } else {
          if (filters[name] !== undefined) {
            warnings.push({
              code: 'MEDIA_FILTER',
              message: `同一媒体重复 ${name}(...)，采用最后一个。`,
            });
          }
          filters[name] = clampFilterValue(name, value, token, warnings);
        }
        continue;
      }
    }
    warnings.push({
      code: 'MEDIA_OPTIONS',
      message: `未知媒体选项：${token}`,
    });
  }

  if (placementSeen > 1) {
    warnings.push({
      code: 'MEDIA_OPTIONS',
      message: '同一媒体出现多个布局选项，采用最后一个。',
    });
  }
  if (sideSeen > 1) {
    warnings.push({
      code: 'MEDIA_OPTIONS',
      message: '同一媒体出现多个 left/right 选项，采用最后一个。',
    });
  }
  if (sizeSeen > 1) {
    warnings.push({
      code: 'MEDIA_OPTIONS',
      message: '同一媒体出现多个尺寸选项，采用最后一个。',
    });
  }
  if (altSeen > 1) {
    warnings.push({
      code: 'MEDIA_OPTIONS',
      message: '同一媒体出现多个 alt(...)，采用最后一个。',
    });
  }
  if (intentSeen > 1) {
    warnings.push({
      code: 'MEDIA_ACCESSIBILITY',
      message: '同一媒体出现多个 informative/decorative 意图修饰，采用最后一个。',
    });
  }
  if (themeControlSeen > 1) {
    warnings.push({
      code: 'MEDIA_FILTER',
      message: '同一媒体出现多个 filtered/original 控制，采用最后一个。',
    });
  }

  if (!sizeExplicit) {
    size = placement === 'inline' ? 'auto' : 'fill';
  }

  let decorative: boolean;
  if (intent === 'decorative') decorative = true;
  else if (intent === 'informative') decorative = false;
  else if (altSeen > 0) decorative = false;
  else decorative = placement !== 'inline';

  if (decorative && altSeen > 0) {
    warnings.push({
      code: 'MEDIA_ACCESSIBILITY',
      message:
        'decorative 与 alt(...) 同时出现；有效意图为 decorative，alt 描述不向辅助技术公开。',
    });
  }
  if (!decorative && (altSeen === 0 || !alt?.trim())) {
    warnings.push({
      code: 'MEDIA_ACCESSIBILITY',
      message: '信息性图片缺少 alt(...) 描述。',
    });
  }

  return {
    options: {
      placement,
      side,
      size,
      scalePercent,
      alt,
      decorative,
      themeControl,
      presets: PRESET_ORDER.filter((preset) => presetSet.has(preset)),
      filters,
      alpha,
      cornerRadius,
    },
    warnings,
  };
}

function hasExplicitImageFilters(options: MediaOptions): boolean {
  return (
    options.presets.length > 0 ||
    Object.values(options.filters).some((value) => value !== undefined)
  );
}

function cssNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
}

function buildCssFilter(options: MediaOptions): string | undefined {
  const ops: string[] = [];
  const explicitSaturation = options.filters.saturation;

  for (const preset of options.presets) {
    if (preset === 'bn') {
      if (explicitSaturation === undefined) ops.push('grayscale(1)');
    } else if (preset === 'vivid') {
      if (explicitSaturation === undefined) ops.push('saturate(1.3)');
      ops.push('contrast(1.1)');
    } else if (preset === 'noir') {
      ops.push('grayscale(1)', 'contrast(1.35)', 'brightness(0.85)');
    } else if (preset === 'chrome') {
      ops.push('saturate(1.25)', 'contrast(1.15)', 'brightness(1.06)');
    } else if (preset === 'fade') {
      ops.push('saturate(0.75)', 'contrast(0.85)', 'brightness(1.08)');
    }
  }

  const { brightness, contrast, exposure, sepia, blur, sharpen } = options.filters;
  if (exposure !== undefined) {
    ops.push(`brightness(${cssNumber(2 ** exposure)})`);
  }
  if (brightness !== undefined) {
    ops.push(`brightness(${cssNumber(1 + brightness)})`);
  }
  if (contrast !== undefined) {
    ops.push(`contrast(${cssNumber(contrast)})`);
  }
  if (explicitSaturation !== undefined) {
    ops.push(`saturate(${cssNumber(explicitSaturation)})`);
  }
  if (sepia !== undefined) {
    ops.push(`sepia(${cssNumber(sepia)})`);
  }
  if (blur !== undefined) {
    // Deckset normalizes blur to 0–1; use a fixed slide-space radius here.
    ops.push(`blur(${cssNumber(blur * 12)}px)`);
  }
  if (sharpen !== undefined) {
    // CSS has no native luminance-sharpen filter. This contrast lift is the
    // documented browser approximation until the reference run can set it.
    ops.push(`contrast(${cssNumber(1 + sharpen * 0.25)})`);
  }

  return ops.length > 0 ? ops.join(' ') : undefined;
}

function resolveThemeFilterState(
  options: MediaOptions,
  env: RenderEnv | undefined,
  isVideo: boolean,
  columnHasText?: boolean,
): 'auto' | 'filtered' | 'explicit' | 'off' | undefined {
  if (isVideo) return undefined;
  if (hasExplicitImageFilters(options)) return 'explicit';
  if (options.themeControl === 'original') return 'off';
  if (options.themeControl === 'filtered') return 'filtered';
  const autoFilterActive =
    typeof columnHasText === 'boolean'
      ? columnHasText
      : env?.hasForegroundContent === true;
  if (
    options.placement === 'background' &&
    options.side === null &&
    autoFilterActive
  ) {
    return 'auto';
  }
  return undefined;
}

function mediaTokenMeta(token: Token): MediaTokenMeta {
  return (
    (token.meta && typeof token.meta === 'object'
      ? token.meta
      : {}) as MediaTokenMeta
  );
}

function baseMediaClasses(
  options: MediaOptions,
  isVideo: boolean,
  meta: MediaTokenMeta,
): string[] {
  const classes = ['ds-media'];
  if (options.placement === 'inline') {
    classes.push('ds-media--inline');
    if (options.side) classes.push(`ds-media--align-${options.side}`);
  } else if (options.side) {
    classes.push(`ds-media--${options.side}`);
  } else {
    classes.push('ds-media--background');
  }
  classes.push(`ds-media--${options.size}`);
  if (isVideo) classes.push('ds-media--video');
  if (options.placement === 'inline' && meta.dsInlineFlow) {
    classes.push('ds-media--inline-flow');
  }
  if (meta.dsGlobalBackground) classes.push('ds-media--global-background');
  return classes;
}

function hasExplicitScheme(source: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(source);
}

function isVideoSource(source: string): boolean {
  const withoutQuery = source.split(/[?#]/, 1)[0]?.toLowerCase() ?? source.toLowerCase();
  return /\.(?:mp4|webm|ogv|mov|m4v)$/i.test(withoutQuery);
}

function videoMimeType(source: string): string | undefined {
  const withoutQuery = source.split(/[?#]/, 1)[0]?.toLowerCase() ?? source.toLowerCase();
  if (/\.(?:mp4|m4v)$/.test(withoutQuery)) return 'video/mp4';
  if (/\.webm$/.test(withoutQuery)) return 'video/webm';
  if (/\.ogv$/.test(withoutQuery)) return 'video/ogg';
  if (/\.mov$/.test(withoutQuery)) return 'video/quicktime';
  return undefined;
}

function videoBaseName(source: string): string {
  const withoutQuery = source.split(/[?#]/, 1)[0] ?? source;
  const parts = withoutQuery.split('/');
  return parts[parts.length - 1] || source;
}

function videoCanPlayInBrowser(source: string): boolean | null {
  if (typeof document === 'undefined') return null;
  const mime = videoMimeType(source);
  if (!mime) return null;
  try {
    return document.createElement('video').canPlayType(mime) !== '';
  } catch {
    return null;
  }
}

function renderMediaHtml(
  md: MarkdownItType,
  token: Token,
  env: RenderEnv | undefined,
  options: MediaOptions,
  warnings: MediaWarning[],
): string {
  const escape = md.utils.escapeHtml;
  const source = String(token.attrGet('src') ?? '');
  const titleValue = token.attrGet('title');
  const title = titleValue === null ? undefined : String(titleValue);

  for (const item of warnings) {
    addRenderWarning(env, item.code, item.message);
  }

  const isVideo = isVideoSource(source);
  const meta = mediaTokenMeta(token);
  const baseClasses = baseMediaClasses(options, isVideo, meta);
  const baseStyleParts: string[] = [];
  let intrinsicInfo: MediaIntrinsicInfo | undefined;
  let intrinsicScaledWidth: number | undefined;
  let intrinsicScaledHeight: number | undefined;
  if (options.scalePercent !== undefined) {
    intrinsicInfo = env?.resolveMediaInfo?.(source);
    baseStyleParts.push(`--ds-media-scale: ${cssNumber(options.scalePercent / 100)}`);
    if (
      intrinsicInfo &&
      Number.isFinite(intrinsicInfo.width) &&
      Number.isFinite(intrinsicInfo.height) &&
      intrinsicInfo.width > 0 &&
      intrinsicInfo.height > 0
    ) {
      intrinsicScaledWidth = (intrinsicInfo.width * options.scalePercent) / 100;
      intrinsicScaledHeight = (intrinsicInfo.height * options.scalePercent) / 100;
      baseStyleParts.push(
        `--ds-media-scaled-width: ${cssNumber(intrinsicScaledWidth)}px`,
      );
      baseStyleParts.push(
        `--ds-media-scaled-height: ${cssNumber(intrinsicScaledHeight)}px`,
      );
      baseClasses.push('ds-media--percent-sized');
    } else {
      baseClasses.push('ds-media--percent-fallback');
    }
  }
  // Explicit percentages size the media itself. The wrapper remains the
  // placement slot (full slide / half slide / inline row cell) and clips any
  // overflow. Inline images inside a text line deliberately keep their
  // text-line-height fitting behavior instead of becoming flex media frames.
  const percentGeometryParts: string[] = [];
  if (options.scalePercent !== undefined && !meta.dsInlineFlow) {
    if (intrinsicScaledWidth !== undefined && intrinsicScaledHeight !== undefined) {
      percentGeometryParts.push(
        `width: ${cssNumber(intrinsicScaledWidth)}px`,
        `height: ${cssNumber(intrinsicScaledHeight)}px`,
      );
    } else {
      const scale = options.scalePercent / 100;
      percentGeometryParts.push(
        'width: auto',
        'height: auto',
        `transform: scale(${cssNumber(scale)})`,
        'transform-origin: center',
      );
    }
    percentGeometryParts.push(
      'flex: 0 0 auto',
      'max-width: none',
      'max-height: none',
      'object-fit: contain',
    );
  }
  if (!isVideo) {
    if (options.alpha !== undefined) {
      baseStyleParts.push(`--ds-media-alpha: ${cssNumber(options.alpha)}`);
    }
    if (options.cornerRadius !== undefined) {
      baseStyleParts.push(`--ds-media-corner-radius: ${cssNumber(options.cornerRadius)}px`);
    }
    if (options.filters.vignette !== undefined) {
      const value = options.filters.vignette;
      baseStyleParts.push(
        `--ds-vignette-color: ${value >= 0 ? 'rgb(0 0 0)' : 'rgb(255 255 255)'}`,
      );
      baseStyleParts.push(
        `--ds-vignette-opacity: ${cssNumber(Math.min(1, Math.abs(value)))}`,
      );
    }
  }
  const baseStyle =
    baseStyleParts.length > 0
      ? ` style="${escape(baseStyleParts.join('; '))}"`
      : '';

  const remote = isRemoteMediaSource(source);
  const altText = options.alt ?? '';
  const isDecorative = options.decorative;
  const finalTitle = title;

  const pdfPlaceholder = (
    message: string,
    failureCode?: string,
  ): string => {
    const accessibleLabel = altText || message;
    const accessibility = isDecorative
      ? ' role="presentation" aria-hidden="true"'
      : ` role="img" aria-label="${escape(accessibleLabel)}"`;
    const codeAttribute = failureCode
      ? ` data-ds-pdf-error="${escape(failureCode)}"`
      : '';
    return `<span class="${baseClasses.join(' ')} ds-media-placeholder"${accessibility}${codeAttribute}${baseStyle}><span class="ds-media-placeholder-label">${escape(message)}</span><code>${escape(source)}</code></span>`;
  };

  if (isPdfSource(source)) {
    if (isRemotePdfSource(source)) {
      const message = 'PDF 仅支持本地文件';
      addRenderWarning(
        env,
        'MEDIA_PDF_REMOTE_UNSUPPORTED',
        `PDF 仅支持本地文件，未加载远程 PDF：${source}`,
      );
      return pdfPlaceholder(message);
    }
    if (!hasExplicitScheme(source)) {
      env?.onLocalPdf?.(source);
      const failure = env?.resolveMediaFailure?.(source);
      if (failure) {
        addRenderWarning(
          env,
          'MEDIA_PDF_ERROR',
          `PDF 图片无法显示：${source}（${failure.message}）`,
        );
        return pdfPlaceholder(failure.message, failure.code);
      }
    }
  }

  if (isVideo && remote) {
    env?.onRemoteMedia?.('video', source);
    addRenderWarning(
      env,
      'MEDIA_REMOTE_VIDEO_UNSUPPORTED',
      `远程视频暂不支持；请先保存为本地视频文件：${source}`,
    );
    return `<span class="${baseClasses.join(' ')} ds-media-placeholder" role="img" aria-label="远程视频暂不支持"${baseStyle}><span class="ds-media-placeholder-label">远程视频暂不支持</span><code>${escape(source)}</code></span>`;
  }

  let resolved: string | undefined;
  let blockReason: 'remote' | 'unsupported' | 'missing' | undefined;

  if (isRemoteMediaSource(source)) {
    env?.onRemoteMedia?.('image', source);
    if (env?.resolveAsset) {
      try {
        resolved = env.resolveAsset(source);
      } catch {
        resolved = undefined;
      }
    }
    if (!resolved) {
      if (env?.remoteImagesAllowed) resolved = source;
      else blockReason = 'remote';
    }
  } else if (hasExplicitScheme(source)) {
    blockReason = 'unsupported';
  } else if (source) {
    try {
      resolved = env?.resolveAsset?.(source);
    } catch {
      resolved = undefined;
    }
    if (!resolved) blockReason = 'missing';
  } else {
    blockReason = 'missing';
  }

  if (!resolved) {
    const missingLocalPdf = blockReason === 'missing' && isPdfSource(source);
    const message =
      blockReason === 'remote'
        ? isVideo
          ? '远程视频已拦截'
          : '远程图片已拦截'
        : blockReason === 'unsupported'
          ? '不支持的媒体路径'
          : isVideo
            ? '视频资源不可用'
            : missingLocalPdf
              ? '找不到本地 PDF 文件'
              : '媒体资源不可用';
    if (blockReason === 'missing') {
      addRenderWarning(
        env,
        missingLocalPdf ? 'MEDIA_PDF_MISSING' : 'MEDIA_MISSING',
        missingLocalPdf
          ? `找不到本地 PDF 文件：${source || '(空路径)'}`
          : `找不到媒体资源：${source || '(空路径)'}`,
      );
    } else if (blockReason === 'remote') {
      addRenderWarning(
        env,
        'MEDIA_REMOTE_BLOCKED',
        `远程媒体已拦截（需要网络）：${source}`,
      );
    } else if (blockReason === 'unsupported') {
      addRenderWarning(
        env,
        'MEDIA_PATH_UNSUPPORTED',
        `不支持的媒体路径协议：${source}`,
      );
    }
    if (missingLocalPdf) return pdfPlaceholder(message);
    return `<span class="${baseClasses.join(' ')} ds-media-placeholder" role="img" aria-label="${escape(message)}"${baseStyle}><span class="ds-media-placeholder-label">${escape(message)}</span><code>${escape(source)}</code></span>`;
  }

  if (isVideo) {
    const canPlay = videoCanPlayInBrowser(source);
    if (canPlay === false) {
      addRenderWarning(
        env,
        'MEDIA_VIDEO_FORMAT_UNSUPPORTED',
        `当前浏览器无法播放该视频格式：${source}`,
      );
      return `<span class="${baseClasses.join(' ')} ds-media-placeholder" role="img" aria-label="当前浏览器不支持此视频格式"${baseStyle}><span class="ds-media-placeholder-label">当前浏览器不支持此视频格式</span><code>${escape(source)}</code></span>`;
    }
    const mime = videoMimeType(source);
    const sourceType = mime ? ` type="${mime}"` : '';
    const decorativeAttributes = isDecorative
      ? ' role="presentation" aria-hidden="true"'
      : '';
    const accessibleLabel =
      !isDecorative && altText ? ` aria-label="${escape(altText)}"` : '';
    const fallbackLabel = altText || finalTitle || '本地视频';
    const videoStyle = percentGeometryParts.length
      ? ` style="${escape(percentGeometryParts.join('; '))}"`
      : '';
    return `<span class="${baseClasses.join(' ')}"${baseStyle}><video class="ds-video" controls preload="metadata" playsinline${videoStyle}${decorativeAttributes}${accessibleLabel}${finalTitle ? ` title="${escape(finalTitle)}"` : ''}><source src="${escape(resolved)}"${sourceType}>当前浏览器不支持内嵌视频。</video><span class="ds-video-fallback" aria-hidden="true"><span class="ds-video-fallback-kind">视频静态占位</span><span class="ds-video-fallback-label">${escape(fallbackLabel)}</span><span class="ds-video-fallback-file">${escape(videoBaseName(source))}</span></span></span>`;
  }

  const columnHasText = mediaTokenMeta(token).dsColumnHasText;
  const themeFilterState = resolveThemeFilterState(
    options,
    env,
    isVideo,
    columnHasText,
  );
  const classes = [...baseClasses, 'ds-media--image'];
  if (isPdfSource(source)) classes.push('ds-media--pdf');
  if (themeFilterState === 'auto' || themeFilterState === 'filtered') {
    classes.push('ds-media--theme-filter');
  }
  const hasVignette = options.filters.vignette !== undefined;
  if (hasVignette) classes.push('ds-media--vignette');

  const filterStyle = buildCssFilter(options);
  const imgStyleParts: string[] = [];
  if (filterStyle) imgStyleParts.push(`filter: ${filterStyle}`);
  imgStyleParts.push(...percentGeometryParts);
  const imgStyle = imgStyleParts.length
    ? ` style="${escape(imgStyleParts.join('; '))}"`
    : '';
  const themeAttribute = themeFilterState
    ? ` data-ds-theme-filter="${themeFilterState}"`
    : '';
  const altAttribute = isDecorative ? '' : altText;
  const decorativeAttributes = isDecorative
    ? ' role="presentation" aria-hidden="true"'
    : '';

  return `<span class="${classes.join(' ')}"${baseStyle}${themeAttribute}><img src="${escape(resolved)}" alt="${escape(altAttribute)}" loading="eager" decoding="async"${imgStyle}${decorativeAttributes}${finalTitle ? ` title="${escape(finalTitle)}"` : ''}></span>`;
}

function mediaGroupRows(inline: Token | undefined): Token[][] | null {
  if (!inline || inline.type !== 'inline' || !inline.children?.length) return null;
  const rows: Token[][] = [];
  let current: Token[] = [];
  let imageCount = 0;
  for (const child of inline.children) {
    if (child.type === 'image') {
      current.push(child);
      imageCount += 1;
      continue;
    }
    if (child.type === 'softbreak' || child.type === 'hardbreak') {
      if (current.length > 0) {
        rows.push(current);
        current = [];
      }
      continue;
    }
    if (child.type === 'text' && child.content.trim() === '') continue;
    return null;
  }
  if (current.length > 0) rows.push(current);
  return imageCount > 0 ? rows : null;
}

function addGroupWarning(
  env: RenderEnv | undefined,
  message: string,
  line: number | undefined,
): void {
  addRenderWarning(env, 'MEDIA_GROUP_UNVERIFIED', message, line);
}

export function mediaPlugin(md: MarkdownItType): void {
  md.renderer.rules.image = (tokens, index, _options, env) => {
    const token = tokens[index];
    const parsed = parseMediaOptions(token.content);
    let html = renderMediaHtml(
      md,
      token,
      env as RenderEnv | undefined,
      parsed.options,
      parsed.warnings,
    );
    const step = token.attrGet('data-ds-build-step');
    if (step !== null) {
      html = html.replace(
        /^<span\b/,
        `<span data-ds-build-step="${md.utils.escapeHtml(String(step))}"`,
      );
    }
    const meta = mediaTokenMeta(token);
    const row = meta.dsMediaRow;
    if (row) {
      if (row.start) {
        html = `<div class="ds-media-row" style="--ds-media-row-cols: ${row.columns}">${html}`;
      }
      if (row.end) html += '</div>';
    }
    return html;
  };

  md.core.ruler.after('inline', 'ds_media_groups', (state) => {
    const tokens = state.tokens;
    const env = state.env as RenderEnv | undefined;
    if (env) env.hasForegroundContent = false;
    const groupedInline = new Set<Token>();

    for (let index = 0; index < tokens.length; index += 1) {
      const open = tokens[index];
      if (open.type === 'ds_layout_marker') continue;

      if (open.type === 'paragraph_open') {
        const inline = tokens[index + 1];
        const close = tokens[index + 2];
        if (
          inline?.type === 'inline' &&
          close?.type === 'paragraph_close'
        ) {
          const rows = mediaGroupRows(inline);
          if (rows) {
            const images = rows.flat();
            const options = images.map(
              (image) => parseMediaOptions(image.content).options,
            );
            const allInline = options.every(
              (option) => option.placement === 'inline',
            );
            const allBackground = options.every(
              (option) => option.placement === 'background',
            );
            const line = open.map ? open.map[0] + 1 : undefined;

            if (allBackground) {
              const hasSide = options.some((option) => option.side !== null);
              const allSide = options.every((option) => option.side !== null);
              if (images.length >= 2) {
                if (!hasSide) {
                  const meta: MediaGroupMeta = {
                    kind: 'background',
                    count: images.length,
                    columns: images.length,
                  };
                  open.meta = { ...(open.meta ?? {}), dsMediaGroup: meta };
                  close.meta = { ...(close.meta ?? {}), dsMediaGroup: meta };
                  inline.children = images;
                } else if (allSide) {
                  const validPair =
                    images.length === 2 &&
                    new Set(options.map((option) => option.side)).size === 2;
                  if (validPair) {
                    const meta: MediaGroupMeta = {
                      kind: 'split',
                      count: images.length,
                    };
                    open.meta = { ...(open.meta ?? {}), dsMediaGroup: meta };
                    close.meta = { ...(close.meta ?? {}), dsMediaGroup: meta };
                    inline.children = images;
                  } else {
                    addGroupWarning(
                      env,
                      '媒体组包含多张 left/right 图片，除两图 left+right 外尚未验证；已保留源码顺序。',
                      line,
                    );
                  }
                } else {
                  addGroupWarning(
                    env,
                    '媒体组混合了 left/right 与背景图片，尚未验证；已保留源码顺序。',
                    line,
                  );
                }
              }
              index += 2;
              continue;
            }

            if (env) env.hasForegroundContent = true;
            if (allInline) {
              for (const row of rows) {
                row.forEach((image, imageIndex) => {
                  image.meta = {
                    ...((image.meta && typeof image.meta === 'object'
                      ? image.meta
                      : {}) as Record<string, unknown>),
                    dsMediaRow: {
                      columns: row.length,
                      start: imageIndex === 0,
                      end: imageIndex === row.length - 1,
                    },
                  };
                  groupedInline.add(image);
                });
              }
              const meta: MediaGroupMeta = {
                kind: 'inline',
                count: images.length,
              };
              open.meta = { ...(open.meta ?? {}), dsMediaGroup: meta };
              close.meta = { ...(close.meta ?? {}), dsMediaGroup: meta };
              inline.children = images;
            } else {
              addGroupWarning(
                env,
                '媒体组混合了 inline 与背景布局，尚未验证；已保留源码顺序。',
                line,
              );
            }
            index += 2;
            continue;
          }
        }
      }

      if (env) env.hasForegroundContent = true;
    }

    for (const token of tokens) {
      if (token.type !== 'inline' || !token.children) continue;
      for (const child of token.children) {
        if (child.type !== 'image') continue;
        const parsed = parseMediaOptions(child.content);
        if (
          parsed.options.placement === 'inline' &&
          !groupedInline.has(child)
        ) {
          const existing =
            child.meta && typeof child.meta === 'object' ? child.meta : {};
          child.meta = { ...existing, dsInlineFlow: true };
        }
      }
    }
    return true;
  });

  md.renderer.rules.paragraph_open = (tokens, index, options, _env, self) => {
    const group = (tokens[index].meta as { dsMediaGroup?: MediaGroupMeta } | undefined)
      ?.dsMediaGroup;
    if (!group) return self.renderToken(tokens, index, options);
    const columns =
      group.columns !== undefined
        ? ` style="--ds-media-group-cols: ${group.columns}"`
        : '';
    return `<div class="ds-media-group ds-media-group--${group.kind}" data-ds-media-group="${group.kind}"${columns}>`;
  };
  md.renderer.rules.paragraph_close = (tokens, index, options, _env, self) => {
    const group = (tokens[index].meta as { dsMediaGroup?: MediaGroupMeta } | undefined)
      ?.dsMediaGroup;
    if (!group) return self.renderToken(tokens, index, options);
    return '</div>';
  };
}
