import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import { buildThemeVars, themeTextFallbackStack } from '../themes/css';
import type { BuildStep, RenderEnv, RenderWarning } from '../markdown/env';
import { renderInlineMarkdown, renderMarkdown } from '../markdown/render';
import { typesetMath } from '../deck/mathjax';
import { useFontRuntime } from '../fonts/useFontRuntime';
import { resolveInlineLocalFontStack } from '../fonts/runtime';
import { activeCodeLines } from '../deck/codeHighlight';
import type { CodeHighlightSpec } from '../deck/codeHighlight';
import {
  codeStateIndexAtStep,
  isBuildUnitHidden,
} from '../deck/buildRuntime';

interface SlideCanvasProps {
  deck: Deck;
  slide: Slide;
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv?: RenderEnv;
  buildStep?: BuildStep;
  onWarnings?: (warnings: RenderWarning[]) => void;
  onReady?: () => void;
  onNavigateAnchor?: (slideIndex: number) => void;
}

export function SlideCanvas({
  deck,
  slide,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  buildStep = 'final',
  onWarnings,
  onReady,
  onNavigateAnchor,
}: SlideCanvasProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const onWarningsRef = useRef(onWarnings);
  const onReadyRef = useRef(onReady);
  onWarningsRef.current = onWarnings;
  onReadyRef.current = onReady;

  const fontRuntime = useFontRuntime();
  const resolveAsset = renderEnv?.resolveAsset;
  const remoteImagesAllowed = renderEnv?.remoteImagesAllowed ?? false;
  const buildLists = slide.settings.buildLists ?? deck.settings.buildLists;
  const builds = slide.settings.builds ?? deck.settings.builds;
  const footnoteDefinitions = deck.footnoteDefinitions;
  const footnoteNumbers = deck.footnoteNumbers;
  const footnoteSlideId = `dss${slide.index}`;
  const anchorTargets = deck.anchorTargets;
  const resolveFontStack = useMemo(() => {
    const fallbackStack = themeTextFallbackStack(theme, fontRuntime);
    return (family: string) =>
      resolveInlineLocalFontStack(family, fontRuntime, fallbackStack);
  }, [fontRuntime, theme]);

  const content = useMemo(
    () =>
      renderMarkdown(slide.renderBody ?? slide.body, {
        resolveAsset,
        resolveFontStack,
        remoteImagesAllowed,
        lineOffset: slide.startLine,
        buildLists,
        builds,
        footnoteDefinitions,
        footnoteNumbers,
        footnoteSlideId,
        anchorTargets,
        // Rendering always uses the final content; buildStep only changes
        // visibility and code-line classes after this HTML is mounted.
        buildStep: 'final',
      }),
    [
      slide.renderBody,
      slide.body,
      slide.startLine,
      resolveAsset,
      resolveFontStack,
      remoteImagesAllowed,
      buildLists,
      builds,
      footnoteDefinitions,
      footnoteNumbers,
      footnoteSlideId,
      anchorTargets,
    ],
  );

  const footerText =
    slide.settings.footer === null
      ? undefined
      : slide.settings.footer ?? deck.settings.footer;

  const footer = useMemo(
    () =>
      footerText && footerText.trim()
        ? renderInlineMarkdown(footerText, {
            resolveAsset,
            resolveFontStack,
            remoteImagesAllowed,
            anchorTargets,
          })
        : null,
    [footerText, resolveAsset, resolveFontStack, remoteImagesAllowed, anchorTargets],
  );

  useEffect(() => {
    onWarningsRef.current?.(content.warnings);
  }, [content]);

  /**
   * Build steps are a visibility-only operation. The HTML is always rendered
   * from final content, so applying a step never changes document flow,
   * autoscale, element geometry or media sizing.
   */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const units = Array.from(
      root.querySelectorAll<HTMLElement>('[data-ds-build-step]'),
    );
    for (const unit of units) {
      const rawStep = unit.getAttribute('data-ds-build-step');
      const step = rawStep === null ? Number.NaN : Number(rawStep);
      const hidden = isBuildUnitHidden(step, buildStep);
      unit.classList.toggle('ds-build-hidden', hidden);
      if (hidden) {
        unit.setAttribute('inert', '');
        unit
          .querySelectorAll<HTMLMediaElement>('video, audio')
          .forEach((media) => media.pause());
      } else {
        unit.removeAttribute('inert');
      }
    }

    const codeBlocks = Array.from(
      root.querySelectorAll<HTMLElement>('pre[data-ds-code-specs]'),
    );
    for (const pre of codeBlocks) {
      let specs: CodeHighlightSpec[] = [];
      let extraSteps: number[] = [];
      try {
        const parsedSpecs = JSON.parse(
          pre.getAttribute('data-ds-code-specs') ?? '[]',
        ) as unknown;
        const parsedSteps = JSON.parse(
          pre.getAttribute('data-ds-code-extra-steps') ?? '[]',
        ) as unknown;
        if (Array.isArray(parsedSpecs)) specs = parsedSpecs as CodeHighlightSpec[];
        if (Array.isArray(parsedSteps)) {
          extraSteps = parsedSteps.filter(
            (value): value is number =>
              typeof value === 'number' && Number.isFinite(value),
          );
        }
      } catch {
        specs = [];
        extraSteps = [];
      }
      if (specs.length === 0) continue;

      const stateIndex = codeStateIndexAtStep(specs, extraSteps, buildStep);

      const lines = Array.from(
        pre.querySelectorAll<HTMLElement>('.ds-code-line'),
      );
      const active = activeCodeLines(specs[stateIndex], lines.length);
      lines.forEach((line, index) => {
        line.classList.toggle('ds-code-line--active', active.has(index + 1));
      });
    }
  }, [content.html, content.buildSteps, buildStep]);

  const showSlideNumbers =
    !slide.hidden &&
    slide.ordinal !== null &&
    (slide.settings.slideNumbers ?? deck.settings.slideNumbers);
  const showSlideCount =
    !slide.hidden &&
    slide.ordinal !== null &&
    (slide.settings.slideCount ?? deck.settings.slideCount);

  let pageLabel = '';
  if (!slide.hidden && slide.ordinal !== null) {
    if (showSlideNumbers && showSlideCount) {
      pageLabel = `${slide.ordinal} / ${deck.visibleCount}`;
    } else if (showSlideNumbers) {
      pageLabel = String(slide.ordinal);
    } else if (showSlideCount) {
      pageLabel = String(deck.visibleCount);
    }
  }

  const themeVars = useMemo(
    () => buildThemeVars(theme, fontRuntime),
    [theme, fontRuntime],
  );
  const vars = useMemo(() => {
    const next = { ...themeVars };
    if (slide.settings.background) next['--ds-bg'] = slide.settings.background;
    if (slide.settings.text) {
      const text = slide.settings.text;
      if (text.color) {
        next['--ds-text-color'] = text.color;
        next['--ds-list-color'] = text.color;
      }
      if (text.alignment) {
        next['--ds-text-align'] = text.alignment;
        next['--ds-list-align'] = text.alignment;
      }
      if (text.textScale !== undefined) {
        next['--ds-text-scale'] = String(theme.styles.text.textScale * text.textScale);
      }
    }
    if (slide.settings.header) {
      const header = slide.settings.header;
      if (header.color) next['--ds-header-color'] = header.color;
      if (header.alignment) next['--ds-header-align'] = header.alignment;
      if (header.textScale !== undefined) {
        next['--ds-header-scale'] = String(theme.styles.header.textScale * header.textScale);
      }
    }
    return next;
  }, [themeVars, theme, slide.settings]);

  const autoscale = slide.settings.autoscale ?? deck.settings.autoscale;

  useEffect(() => {
    let cancelled = false;
    const root = rootRef.current;
    const inner = innerRef.current;
    if (!root || !inner) return;

    const run = async (): Promise<void> => {
      inner.style.setProperty('--ds-fit', '1');
      try {
        const unprocessed = Array.from(
          root.querySelectorAll<HTMLElement>('[data-ds-math]'),
        ).some((element) => !element.querySelector('mjx-container'));
        if (unprocessed) {
          await typesetMath(root);
        }
        const images = Array.from(root.querySelectorAll('img'));
        await Promise.all(
          images.map((image) =>
            image.complete
              ? Promise.resolve()
              : new Promise<void>((resolve) => {
                  image.addEventListener('load', () => resolve(), { once: true });
                  image.addEventListener('error', () => resolve(), { once: true });
                }),
          ),
        );
        const videos = Array.from(root.querySelectorAll('video'));
        await Promise.all(
          videos.map(
            (video) =>
              new Promise<void>((resolve) => {
                if (video.readyState >= 1) {
                  resolve();
                  return;
                }
                let timer = 0;
                const done = (): void => {
                  window.clearTimeout(timer);
                  video.removeEventListener('loadedmetadata', done);
                  video.removeEventListener('error', done);
                  resolve();
                };
                video.addEventListener('loadedmetadata', done, { once: true });
                video.addEventListener('error', done, { once: true });
                timer = window.setTimeout(done, 2500);
              }),
          ),
        );
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      } catch (error) {
        console.warn('Slide preparation failed', error);
      }

      if (cancelled || !inner.isConnected) return;

      if (!inner.clientHeight) {
        root.dataset.overflow = 'false';
        onReadyRef.current?.();
        return;
      }

      const resetColumnFits = (): void => {
        root
          .querySelectorAll<HTMLElement>('.ds-column-inner')
          .forEach((column) => {
            column.style.setProperty('--ds-column-fit', '1');
          });
      };

      /**
       * Deckset semantics: each column is fitted independently. The target
       * height is the remaining content height after reserving vertical space
       * for content outside the column groups. This intentionally runs even
       * when body autoscale is disabled; column fitting is a separate P0 rule.
       */
      const fitColumns = (): void => {
        const groups = Array.from(
          root.querySelectorAll<HTMLElement>('.ds-columns'),
        );
        resetColumnFits();
        if (groups.length === 0) return;
        const groupHeights = groups.map((group) => group.offsetHeight);
        const groupsTotal = groupHeights.reduce(
          (sum, height) => sum + height,
          0,
        );
        if (!(groupsTotal > 0)) return;
        const nonColumnHeight = Math.max(0, inner.scrollHeight - groupsTotal);
        const available = Math.max(
          0,
          inner.clientHeight - nonColumnHeight,
        );
        if (!(available > 0)) return;
        groups.forEach((group, groupIndex) => {
          const share =
            groupHeights[groupIndex] > 0
              ? groupHeights[groupIndex] / groupsTotal
              : 0;
          const target = available * share;
          if (!(target > 0)) return;
          const columns = Array.from(
            group.querySelectorAll<HTMLElement>('.ds-column-inner'),
          );
          for (const column of columns) {
            column.style.setProperty('--ds-column-fit', '1');
            let fit = 1;
            while (column.scrollHeight > target + 1 && fit > 0.56) {
              fit = Math.max(
                0.55,
                Math.round((fit - 0.025) * 1000) / 1000,
              );
              column.style.setProperty('--ds-column-fit', String(fit));
            }
          }
        });
      };

      const fitNow = (): void => {
        if (cancelled || !inner.isConnected) return;
        const fits = (): boolean => inner.scrollHeight <= inner.clientHeight + 1;
        inner.style.setProperty('--ds-fit', '1');
        fitColumns();
        if (autoscale) {
          let fit = 1;
          while (!fits() && fit > 0.56) {
            fit = Math.max(
              0.55,
              Math.round((fit - 0.025) * 1000) / 1000,
            );
            inner.style.setProperty('--ds-fit', String(fit));
            fitColumns();
          }
        }
        const overflow = !fits();
        root.dataset.overflow = overflow ? 'true' : 'false';
        onReadyRef.current?.();
      };

      fitNow();
      // Font loading may still be in flight (especially for CJK and MathJax
      // subsets). Re-fit once the browser reports that layout fonts are ready
      // instead of blocking the first paint on a potentially long load.
      if (document.fonts?.ready) {
        void document.fonts.ready
          .catch(() => undefined)
          .then(() => {
            if (!cancelled) fitNow();
          });
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    content.html,
    theme,
    fontRuntime,
    autoscale,
    footer?.html,
    showSlideNumbers,
    showSlideCount,
    slide.ordinal,
    deck.visibleCount,
  ]);

  const sidePads = useMemo(() => {
    const pads: { left: number | null; right: number | null } = {
      left: null,
      right: null,
    };
    const mediaTags =
      content.html.match(/<span\b[^>]*class="[^"]*\bds-media\b[^"]*"[^>]*>/g) ?? [];
    for (const tag of mediaTags) {
      const layout = /\bds-media--(left|right)\b/.exec(tag)?.[1];
      if (layout !== 'left' && layout !== 'right') continue;
      const widthMatch = /--ds-media-width:\s*([\d.]+)%/.exec(tag);
      const width = widthMatch ? Number(widthMatch[1]) : 50;
      if (!Number.isFinite(width)) continue;
      const current = pads[layout];
      pads[layout] = current === null ? width : Math.max(current, width);
    }
    return pads;
  }, [content.html]);

  const slideStyle = {
    ...vars,
    width: baseWidth,
    height: baseHeight,
    backgroundColor: slide.settings.background ?? theme.styles.background.color,
    ...(sidePads.left !== null
      ? { '--ds-content-pad-left': `max(84px, calc(${sidePads.left}% + 28px))` }
      : {}),
    ...(sidePads.right !== null
      ? { '--ds-content-pad-right': `max(84px, calc(${sidePads.right}% + 28px))` }
      : {}),
  } as CSSProperties;

  const anchorTargetFromEvent = (
    event: MouseEvent<HTMLDivElement>,
  ): number | null => {
    const target = event.target;
    if (!(target instanceof Element)) return null;
    const link = target.closest<HTMLAnchorElement>('a[data-ds-anchor-target]');
    if (!link) return null;
    const parsed = Number(link.getAttribute('data-ds-anchor-target'));
    return Number.isInteger(parsed) ? parsed : null;
  };

  return (
    <div
      ref={rootRef}
      className="ds-slide"
      style={slideStyle}
      data-slide-index={slide.index}
      data-slide-hidden={slide.hidden ? 'true' : 'false'}
      aria-label={slide.title || `Slide ${slide.index + 1}`}
      onClick={(event) => {
        if (!onNavigateAnchor) return;
        const target = anchorTargetFromEvent(event);
        if (target === null) return;
        event.preventDefault();
        event.stopPropagation();
        onNavigateAnchor(target);
      }}
      onDoubleClick={(event) => {
        if (!onNavigateAnchor) return;
        if (anchorTargetFromEvent(event) === null) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className="ds-content">
        <div ref={innerRef} className="ds-content-inner">
          <div
            className="ds-markdown"
            dangerouslySetInnerHTML={{ __html: content.html }}
          />
        </div>
      </div>
      {footer && footerText ? (
        <div
          className="ds-footer"
          dangerouslySetInnerHTML={{ __html: footer.html }}
        />
      ) : null}
      {pageLabel ? <div className="ds-slide-number">{pageLabel}</div> : null}
    </div>
  );
}
