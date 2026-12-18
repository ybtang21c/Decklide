import type { MarkdownIt as MarkdownItType, Token } from 'markdown-it';
import { addRenderWarning } from './env';
import type { RenderEnv } from './env';
import { isRemoteMediaSource } from '../remote/url';

type MediaLayout = 'background' | 'inline' | 'left' | 'right';
type MediaSize = 'fill' | 'fit' | 'percent';

interface MediaOptions {
  layout: MediaLayout;
  size: MediaSize;
  widthPercent?: number;
  alt?: string;
  decorative: boolean;
  title?: string;
}

interface MediaWarning {
  code: string;
  message: string;
}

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

function parseMediaOptions(
  content: string,
): { options: MediaOptions; warnings: MediaWarning[] } {
  const { tokens, errors } = tokenizeMediaArgs(content);
  const warnings: MediaWarning[] = errors.map((message) => ({
    code: 'MEDIA_OPTIONS',
    message,
  }));

  let layout: MediaLayout = 'background';
  let size: MediaSize = 'fill';
  let widthPercent: number | undefined;
  let alt: string | undefined;
  let decorative = false;
  let layoutSeen = 0;
  let sizeSeen = 0;
  let altSeen = 0;
  let decorativeSeen = 0;

  for (const token of tokens) {
    if (token === 'inline' || token === 'left' || token === 'right') {
      if (token === 'inline') layout = 'inline';
      else layout = token;
      layoutSeen += 1;
      continue;
    }
    if (token === 'fit') {
      size = 'fit';
      widthPercent = undefined;
      sizeSeen += 1;
      continue;
    }
    if (token === 'fill') {
      size = 'fill';
      widthPercent = undefined;
      sizeSeen += 1;
      continue;
    }
    if (token === 'decorative') {
      decorative = true;
      decorativeSeen += 1;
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
        widthPercent = number;
        size = 'percent';
        sizeSeen += 1;
      }
      continue;
    }
    if (token.startsWith('alt(') && token.endsWith(')')) {
      alt = stripQuotes(token.slice(4, -1));
      altSeen += 1;
      continue;
    }
    warnings.push({
      code: 'MEDIA_OPTIONS',
      message: `未知媒体选项：${token}`,
    });
  }

  if (layoutSeen > 1) {
    warnings.push({
      code: 'MEDIA_OPTIONS',
      message: '同一媒体出现多个布局选项，采用最后一个。',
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
  if (decorativeSeen > 0 && altSeen > 0) {
    warnings.push({
      code: 'MEDIA_ACCESSIBILITY',
      message: 'decorative 与 alt(...) 同时出现；保留 alt 描述供辅助技术使用。',
    });
  }
  if (altSeen === 0 && !decorative) {
    warnings.push({
      code: 'MEDIA_ACCESSIBILITY',
      message: '信息性图片缺少 alt(...) 描述。',
    });
  }

  return {
    options: {
      layout,
      size,
      widthPercent,
      alt,
      decorative: decorative && altSeen === 0,
      title: undefined,
    },
    warnings,
  };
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

  const classes = [
    'ds-media',
    `ds-media--${options.layout}`,
    `ds-media--${options.size}`,
  ];
  const isVideo = isVideoSource(source);
  const remote = isRemoteMediaSource(source);

  if (isVideo && remote) {
    env?.onRemoteMedia?.('video', source);
    addRenderWarning(
      env,
      'MEDIA_REMOTE_VIDEO_UNSUPPORTED',
      `远程视频暂不支持；请先保存为本地视频文件：${source}`,
    );
    return `<span class="${classes.join(' ')} ds-media-placeholder" role="img" aria-label="远程视频暂不支持"><span class="ds-media-placeholder-label">远程视频暂不支持</span><code>${escape(source)}</code></span>`;
  }

  let resolved: string | undefined;
  let blockReason: 'remote' | 'unsupported' | 'missing' | undefined;

  if (isRemoteMediaSource(source)) {
    env?.onRemoteMedia?.('image', source);
    // An FR-16 local-library hit takes precedence over both the default
    // block and the online-allow switch. Cache lookup is synchronous and
    // never triggers a network request.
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
    const message =
      blockReason === 'remote'
        ? isVideo
          ? '远程视频已拦截'
          : '远程图片已拦截'
        : blockReason === 'unsupported'
          ? '不支持的媒体路径'
          : isVideo
            ? '视频资源不可用'
            : '媒体资源不可用';
    if (blockReason === 'missing') {
      addRenderWarning(env, 'MEDIA_MISSING', `找不到媒体资源：${source || '(空路径)'}`);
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
    return `<span class="${classes.join(' ')} ds-media-placeholder" role="img" aria-label="${escape(message)}"><span class="ds-media-placeholder-label">${escape(message)}</span><code>${escape(source)}</code></span>`;
  }

  const styleParts: string[] = [];
  if (options.widthPercent !== undefined) {
    styleParts.push(`--ds-media-width: ${options.widthPercent}%`);
  }
  const style = styleParts.length > 0 ? ` style="${escape(styleParts.join('; '))}"` : '';
  const altText = options.alt ?? '';
  const isDecorative = options.decorative;
  const finalTitle = title || options.title;

  if (isVideo) {
    const canPlay = videoCanPlayInBrowser(source);
    if (canPlay === false) {
      addRenderWarning(
        env,
        'MEDIA_VIDEO_FORMAT_UNSUPPORTED',
        `当前浏览器无法播放该视频格式：${source}`,
      );
      return `<span class="${classes.join(' ')} ds-media-placeholder" role="img" aria-label="当前浏览器不支持此视频格式"><span class="ds-media-placeholder-label">当前浏览器不支持此视频格式</span><code>${escape(source)}</code></span>`;
    }
    const mime = videoMimeType(source);
    const sourceType = mime ? ` type="${mime}"` : '';
    const decorativeAttributes = isDecorative
      ? ' role="presentation" aria-hidden="true"'
      : '';
    const accessibleLabel =
      !isDecorative && altText ? ` aria-label="${escape(altText)}"` : '';
    const fallbackLabel = altText || finalTitle || '本地视频';
    return `<span class="${classes.join(' ')} ds-media--video"${style}><video class="ds-video" controls preload="metadata" playsinline${decorativeAttributes}${accessibleLabel}${finalTitle ? ` title="${escape(finalTitle)}"` : ''}><source src="${escape(resolved)}"${sourceType}>当前浏览器不支持内嵌视频。</video><span class="ds-video-fallback" aria-hidden="true"><span class="ds-video-fallback-kind">视频静态占位</span><span class="ds-video-fallback-label">${escape(fallbackLabel)}</span><span class="ds-video-fallback-file">${escape(videoBaseName(source))}</span></span></span>`;
  }

  const altAttribute = isDecorative ? '' : altText;
  const decorativeAttributes = isDecorative
    ? ' role="presentation" aria-hidden="true"'
    : '';

  return `<span class="${classes.join(' ')}"${style}><img src="${escape(resolved)}" alt="${escape(altAttribute)}" loading="eager" decoding="async"${decorativeAttributes}${finalTitle ? ` title="${escape(finalTitle)}"` : ''}></span>`;
}

function mediaGroupImages(inline: Token | undefined): Token[] | null {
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

function mediaGroupColumns(count: number): number {
  if (count <= 2) return 2;
  if (count === 3) return 3;
  if (count === 4) return 2;
  if (count <= 9) return 3;
  return 4;
}

interface MediaGroupMeta {
  kind: 'inline' | 'background';
  columns: number;
  count: number;
}

export function mediaPlugin(md: MarkdownItType): void {
  md.renderer.rules.image = (tokens, index, _options, env) => {
    const token = tokens[index];
    const parsed = parseMediaOptions(token.content);
    const html = renderMediaHtml(
      md,
      token,
      env as RenderEnv | undefined,
      parsed.options,
      parsed.warnings,
    );
    const step = token.attrGet('data-ds-build-step');
    if (step === null) return html;
    return html.replace(
      /^<span\b/,
      `<span data-ds-build-step="${md.utils.escapeHtml(String(step))}"`,
    );
  };

  md.core.ruler.after('inline', 'ds_media_groups', (state) => {
    const tokens = state.tokens;
    const env = state.env as RenderEnv | undefined;
    for (let index = 0; index < tokens.length - 2; index += 1) {
      const open = tokens[index];
      if (open.type !== 'paragraph_open') continue;
      const inline = tokens[index + 1];
      const close = tokens[index + 2];
      if (inline?.type !== 'inline' || close?.type !== 'paragraph_close') continue;
      const images = mediaGroupImages(inline);
      if (!images || images.length < 2) continue;

      const layouts = images.map(
        (image) => parseMediaOptions(image.content).options.layout,
      );
      const allInline = layouts.every((layout) => layout === 'inline');
      const allBackground = layouts.every((layout) => layout === 'background');
      const valid = allInline || allBackground;
      if (!valid) {
        addRenderWarning(
          env,
          'MEDIA_GROUP_FALLBACK',
          '媒体组包含混合布局或 left/right；已按背景网格回退。',
          open.map ? open.map[0] + 1 : undefined,
        );
      }
      const meta: MediaGroupMeta = {
        kind: allInline ? 'inline' : 'background',
        columns: mediaGroupColumns(images.length),
        count: images.length,
      };
      open.meta = { ...(open.meta ?? {}), dsMediaGroup: meta };
      close.meta = { ...(close.meta ?? {}), dsMediaGroup: meta };
      // A group is a grid/flex of nodes; line-break tokens between the images
      // would become stray layout items and are intentionally dropped.
      inline.children = images;
    }
    return true;
  });

  md.renderer.rules.paragraph_open = (tokens, index, options, _env, self) => {
    const group = (tokens[index].meta as { dsMediaGroup?: MediaGroupMeta } | undefined)
      ?.dsMediaGroup;
    if (!group) return self.renderToken(tokens, index, options);
    return `<div class="ds-media-group ds-media-group--${group.kind}" data-ds-media-group="${group.kind}" style="--ds-media-group-cols: ${group.columns}">`;
  };
  md.renderer.rules.paragraph_close = (tokens, index, options, _env, self) => {
    const group = (tokens[index].meta as { dsMediaGroup?: MediaGroupMeta } | undefined)
      ?.dsMediaGroup;
    if (!group) return self.renderToken(tokens, index, options);
    return '</div>';
  };
}
