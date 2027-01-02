import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import { buildThemeVars, themeTextFallbackStack } from '../themes/css';
import type { BuildStep, RenderEnv, RenderWarning } from '../markdown/env';
import { renderInlineMarkdown, renderMarkdown } from '../markdown/render';
import { typesetMath } from '../deck/mathjax';
import { minimumAutoscale } from '../deck/autoscale';
import { useFontRuntime } from '../fonts/useFontRuntime';
import { resolveInlineLocalFontStack } from '../fonts/runtime';
import type { FontRuntimeSnapshot } from '../fonts/runtime';
import { activeCodeLines } from '../deck/codeHighlight';
import type { CodeHighlightSpec } from '../deck/codeHighlight';
import {
  codeStateIndexAtStep,
  isBuildUnitHidden,
} from '../deck/buildRuntime';
import {
  getSlideScene,
  putSlideScene,
} from '../scene/slideSceneCache';
import type { SlideSceneSnapshot } from '../scene/slideSceneCache';
import { buildSlideSceneKey, shiftWarningLines } from '../scene/slideSceneKey';
import { footnoteSlidePrefix } from '../deck/slideIdentity';
import {
  recordSceneCacheLookup,
  recordSceneFit,
  recordScenePrepared,
} from '../scene/sceneDiagnostics';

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

interface SlideCanvasSceneProps extends SlideCanvasProps {
  sceneKey: string;
  fontRuntime: FontRuntimeSnapshot;
  footerText: string | undefined;
  autoscale: boolean;
  minAutoscale: number;
}

function footerTextFor(deck: Deck, slide: Slide): string | undefined {
  return slide.settings.footer === null
    ? undefined
    : slide.settings.footer ?? deck.settings.footer;
}

/**
 * A scene that this component instance prepared itself. The first render
 * commits raw Markdown HTML and MathJax mutates it in place; keeping the raw
 * strings preserves that DOM while later prop updates reuse the prepared
 * snapshot instead of calling renderMarkdown again. Cache-mounted scenes use
 * the serialized (post-MathJax) snapshot from the cache instead.
 */
interface InPlacePreparedScene {
  html: string;
  footerHtml: string | null;
  warningBaseLine: number;
  warnings: RenderWarning[];
  buildSteps: number;
  overflow: boolean;
}

/**
 * Clone the finished Markdown surface and remove only the visibility state
 * owned by build steps. Build steps are applied again as a layout effect after
 * a cached scene mounts, so cached markup must not carry a previous step's
 * hidden/inert classes.
 */
function serializePreparedMarkdown(markdown: HTMLElement): string {
  const clone = markdown.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll<HTMLElement>('[data-ds-build-step]')
    .forEach((unit) => {
      unit.classList.remove('ds-build-hidden');
      unit.removeAttribute('inert');
    });
  clone
    .querySelectorAll<HTMLElement>('.ds-code-line--active')
    .forEach((line) => line.classList.remove('ds-code-line--active'));
  return clone.innerHTML;
}

function computeSidePads(html: string): {
  left: number | null;
  right: number | null;
} {
  const pads: { left: number | null; right: number | null } = {
    left: null,
    right: null,
  };
  const hasSideMedia = /<span\b[^>]*class="[^"]*\bds-media--(?:left|right)\b/.test(
    html,
  );
  if (!hasSideMedia) return pads;

  // Side media at slide level reserves half the slide. Side media inside
  // [.column] uses that column instead and must not narrow the whole page;
  // per-column content avoidance is handled with CSS in slides.css.
  if (!html.includes('ds-column') || typeof DOMParser === 'undefined') {
    const mediaTags =
      html.match(/<span\b[^>]*class="[^"]*\bds-media\b[^"]*"[^>]*>/g) ?? [];
    for (const tag of mediaTags) {
      const layout = /\bds-media--(left|right)\b/.exec(tag)?.[1];
      if (layout !== 'left' && layout !== 'right') continue;
      pads[layout] = 50;
    }
    return pads;
  }

  const fragment = new DOMParser().parseFromString(html, 'text/html');
  const media = fragment.querySelectorAll<HTMLElement>(
    'span.ds-media--left, span.ds-media--right',
  );
  for (const item of media) {
    if (item.closest('.ds-column')) continue;
    pads[item.classList.contains('ds-media--left') ? 'left' : 'right'] = 50;
  }
  return pads;
}

/**
 * Public wrapper that keys the internal scene by the inputs that determine
 * its prepared HTML and fitted layout. A key change remounts the scene; a
 * cache hit mounts the final Markdown/MathJax result without running the
 * renderer or auto-scale engine again.
 */
export function SlideCanvas(props: SlideCanvasProps) {
  const fontRuntime = useFontRuntime();
  const footerText = footerTextFor(props.deck, props.slide);
  const autoscale = props.slide.settings.autoscale ?? props.deck.settings.autoscale;
  const minAutoscale = minimumAutoscale(
    props.renderEnv?.allowDeepAutoscale ?? false,
  );
  const sceneKey = buildSlideSceneKey({
    deck: props.deck,
    slide: props.slide,
    theme: props.theme,
    renderEnv: props.renderEnv,
    fontRuntime,
    footerText,
    autoscale,
    minAutoscale,
    baseWidth: props.baseWidth,
    baseHeight: props.baseHeight,
  });

  return (
    <SlideCanvasScene
      key={sceneKey}
      {...props}
      sceneKey={sceneKey}
      fontRuntime={fontRuntime}
      footerText={footerText}
      autoscale={autoscale}
      minAutoscale={minAutoscale}
    />
  );
}

function SlideCanvasScene({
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
  sceneKey,
  fontRuntime,
  footerText,
  autoscale,
  minAutoscale,
}: SlideCanvasSceneProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const onWarningsRef = useRef(onWarnings);
  const onReadyRef = useRef(onReady);
  onWarningsRef.current = onWarnings;
  onReadyRef.current = onReady;

  // This snapshot is intentionally frozen for the lifetime of this component
  // instance. The wrapper remounts the scene when its scene key changes; a
  // component that prepared in place keeps its own non-rendering cache record.
  const [initialScene] = useState<SlideSceneSnapshot | null>(() => {
    const scene = getSlideScene(sceneKey) ?? null;
    recordSceneCacheLookup(scene !== null);
    return scene;
  });
  const [ready, setReady] = useState(initialScene !== null);
  const preparedInPlaceRef = useRef<InPlacePreparedScene | null>(null);

  const resolveAsset = renderEnv?.resolveAsset;
  const resolveMediaInfo = renderEnv?.resolveMediaInfo;
  const resolveMediaFailure = renderEnv?.resolveMediaFailure;
  const remoteImagesAllowed = renderEnv?.remoteImagesAllowed ?? false;
  const buildLists = slide.settings.buildLists ?? deck.settings.buildLists;
  const builds = slide.settings.builds ?? deck.settings.builds;
  const footnoteDefinitions = deck.footnoteDefinitions;
  const footnoteNumbers = deck.footnoteNumbers;
  const footnoteSlideId = footnoteSlidePrefix(slide);
  const anchorTargets = deck.anchorTargets;
  const resolveFontStack = useMemo(() => {
    const fallbackStack = themeTextFallbackStack(theme, fontRuntime);
    return (family: string) =>
      resolveInlineLocalFontStack(family, fontRuntime, fallbackStack);
  }, [fontRuntime, theme]);

  const content = useMemo(() => {
    if (initialScene) {
      const lineDelta = slide.warningBaseLine - initialScene.warningBaseLine;
      return {
        html: initialScene.markdownHtml,
        warnings: shiftWarningLines(initialScene.warnings, lineDelta),
        buildSteps: initialScene.buildSteps,
      };
    }
    if (preparedInPlaceRef.current) {
      const prepared = preparedInPlaceRef.current;
      return {
        html: prepared.html,
        warnings: shiftWarningLines(
          prepared.warnings,
          slide.warningBaseLine - prepared.warningBaseLine,
        ),
        buildSteps: prepared.buildSteps,
      };
    }
    return renderMarkdown(slide.renderBody ?? slide.body, {
      resolveAsset,
      resolveMediaInfo,
      resolveMediaFailure,
      resolveFontStack,
      remoteImagesAllowed,
      globalBackgroundImage: deck.settings.backgroundImage,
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
    });
  }, [
    initialScene,
    slide.renderBody,
    slide.body,
    slide.startLine,
    slide.warningBaseLine,
    resolveAsset,
    resolveMediaInfo,
    resolveMediaFailure,
    resolveFontStack,
    remoteImagesAllowed,
    deck.settings.backgroundImage,
    buildLists,
    builds,
    footnoteDefinitions,
    footnoteNumbers,
    footnoteSlideId,
    anchorTargets,
  ]);

  const footer = useMemo(() => {
    if (!footerText || !footerText.trim()) return null;
    if (initialScene) {
      return {
        html: initialScene.footerHtml ?? '',
        warnings: [],
        buildSteps: 0,
      };
    }
    if (preparedInPlaceRef.current) {
      return {
        html: preparedInPlaceRef.current.footerHtml ?? '',
        warnings: [],
        buildSteps: 0,
      };
    }
    return renderInlineMarkdown(footerText, {
      resolveAsset,
      resolveMediaInfo,
      resolveMediaFailure,
      resolveFontStack,
      remoteImagesAllowed,
      anchorTargets,
    });
  }, [
    initialScene,
    footerText,
    resolveAsset,
    resolveMediaInfo,
    resolveMediaFailure,
    resolveFontStack,
    remoteImagesAllowed,
    anchorTargets,
  ]);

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

  useEffect(() => {
    const root = rootRef.current;
    const inner = innerRef.current;
    if (!root || !inner) return;

    if (initialScene) {
      // The prepared Markdown/MathJax HTML and the fitted layout are already
      // final. Do not parse, typeset, wait for media, or measure again.
      root.dataset.overflow = initialScene.overflow ? 'true' : 'false';
      return;
    }
    if (preparedInPlaceRef.current) {
      // This component prepared its scene in place on an earlier render. DOM
      // already contains the MathJax result, so later prop updates must not
      // replace it or run the expensive pipeline again.
      root.dataset.overflow = preparedInPlaceRef.current.overflow
        ? 'true'
        : 'false';
      return;
    }

    let cancelled = false;

    const run = async (): Promise<void> => {
      recordScenePrepared();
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
        // Do not expose a half-fitted first frame while CJK/MathJax fonts are
        // still arriving. The next paint is gated on this wait.
        if (document.fonts?.ready) {
          await document.fonts.ready.catch(() => undefined);
        }
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      } catch (error) {
        console.warn('Slide preparation failed', error);
      }

      if (cancelled || !inner.isConnected) return;

      if (!inner.clientHeight) {
        root.dataset.overflow = 'false';
        setReady(true);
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

        // A group that reaches the slide end without [.end-columns] owns the
        // remaining column area to the bottom of the content region. Clear
        // any previous stretch before measuring natural heights again.
        for (const group of groups) {
          if (group.dataset.dsColumnsOpen === 'true') {
            group.style.removeProperty('height');
          }
        }

        const groupHeights = groups.map((group) => group.offsetHeight);
        const groupsTotal = groupHeights.reduce(
          (sum, height) => sum + height,
          0,
        );
        const openIndex = groups.findIndex(
          (group) => group.dataset.dsColumnsOpen === 'true',
        );
        if (!(groupsTotal > 0) && openIndex < 0) return;
        // Measure the natural markdown content height, not inner.scrollHeight.
        // scrollHeight is clamped to the flex container's min-height and would
        // otherwise count unused vertical slack as "non-column" content. That
        // matters now that an unclosed column group must fill the remaining
        // content area with column-scoped background media.
        const markdown = root.querySelector<HTMLElement>('.ds-markdown');
        const contentHeight = markdown ? markdown.offsetHeight : inner.scrollHeight;
        const nonColumnHeight = Math.max(0, contentHeight - groupsTotal);
        const available = Math.max(
          0,
          inner.clientHeight - nonColumnHeight,
        );
        if (!(available > 0)) return;

        const fitGroup = (group: HTMLElement, target: number): void => {
          if (!(target > 0)) return;
          const columns = Array.from(
            group.querySelectorAll<HTMLElement>('.ds-column-inner'),
          );
          for (const column of columns) {
            column.style.setProperty('--ds-column-fit', '1');
            let fit = 1;
            while (column.scrollHeight > target + 1 && fit > minAutoscale + 0.01) {
              fit = Math.max(
                minAutoscale,
                Math.round((fit - 0.025) * 1000) / 1000,
              );
              column.style.setProperty('--ds-column-fit', String(fit));
            }
          }
        };

        groups.forEach((group, groupIndex) => {
          if (groupIndex === openIndex) return;
          const share =
            groupsTotal > 0 && groupHeights[groupIndex] > 0
              ? groupHeights[groupIndex] / groupsTotal
              : 0;
          fitGroup(group, available * share);
        });

        if (openIndex >= 0) {
          const openGroup = groups[openIndex];
          let occupied = 0;
          groups.forEach((group, groupIndex) => {
            if (groupIndex !== openIndex) occupied += group.offsetHeight;
          });
          const target = Math.max(0, available - occupied);
          if (target > 0) {
            openGroup.style.height = `${target}px`;
            fitGroup(openGroup, target);
          }
        }
      };

      const fitNow = (): void => {
        recordSceneFit();
        const fits = (): boolean => {
          if (inner.scrollHeight > inner.clientHeight + 1) return false;
          if (inner.scrollWidth > inner.clientWidth + 1) return false;
          // MathJax's display containers use overflow-x: auto. A wide formula
          // or array therefore does not increase inner.scrollWidth while its
          // right-hand side is hidden in the container's own scroll area.
          // Treat that internal overflow as a failure so autoscale keeps
          // shrinking instead of silently clipping the formula.
          return !Array.from(
            root.querySelectorAll<HTMLElement>('mjx-container'),
          ).some(
            (element) =>
              element.clientWidth > 0 &&
              element.scrollWidth > element.clientWidth + 1,
          );
        };
        inner.style.setProperty('--ds-fit', '1');
        fitColumns();
        if (autoscale) {
          let fit = 1;
          while (!fits() && fit > minAutoscale + 0.01) {
            fit = Math.max(
              minAutoscale,
              Math.round((fit - 0.025) * 1000) / 1000,
            );
            inner.style.setProperty('--ds-fit', String(fit));
            fitColumns();
          }
        }
        const overflow = !fits();
        root.dataset.overflow = overflow ? 'true' : 'false';
      };

      fitNow();
      if (cancelled || !inner.isConnected) return;

      // Only cache a fully typeset result. If MathJax was unavailable, retry
      // on a later mount instead of freezing raw TeX inside the cache.
      const leftoverMath = Array.from(
        root.querySelectorAll<HTMLElement>('[data-ds-math]'),
      ).some((element) => !element.querySelector('mjx-container'));
      const markdown = root.querySelector<HTMLElement>('.ds-markdown');
      const footerElement = root.querySelector<HTMLElement>('.ds-footer');
      if (markdown && !leftoverMath) {
        const fit =
          Number.parseFloat(inner.style.getPropertyValue('--ds-fit')) || 1;
        const snapshot: SlideSceneSnapshot = {
          markdownHtml: serializePreparedMarkdown(markdown),
          footerHtml: footerElement ? footerElement.innerHTML : null,
          fit,
          overflow: root.dataset.overflow === 'true',
          warnings: content.warnings,
          buildSteps: content.buildSteps,
          sidePads: computeSidePads(content.html),
          warningBaseLine: slide.warningBaseLine,
        };
        putSlideScene(sceneKey, snapshot);
        preparedInPlaceRef.current = {
          html: content.html,
          footerHtml: footer?.html ?? null,
          warningBaseLine: slide.warningBaseLine,
          warnings: content.warnings,
          buildSteps: content.buildSteps,
          overflow: snapshot.overflow,
        };
      }

      setReady(true);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [initialScene, sceneKey, content, footer?.html, autoscale, minAutoscale, theme, fontRuntime]);

  const readyNotifiedRef = useRef(false);
  useEffect(() => {
    if (!ready || readyNotifiedRef.current) return;
    readyNotifiedRef.current = true;
    onReadyRef.current?.();
  }, [ready]);

  const sidePads = useMemo(
    () => initialScene?.sidePads ?? computeSidePads(content.html),
    [initialScene, content.html],
  );

  const slideStyle = {
    ...vars,
    width: baseWidth,
    height: baseHeight,
    backgroundColor: slide.settings.background ?? theme.styles.background.color,
    ...(deck.settings.imageCornerRadius !== undefined
      ? {
          '--ds-image-corner-radius': `${deck.settings.imageCornerRadius}px`,
        }
      : {}),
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
    const link = target.closest<HTMLAnchorElement>(
      'a.ds-anchor-link[data-ds-anchor-id]',
    );
    if (!link) return null;
    const anchorId = link.getAttribute('data-ds-anchor-id');
    if (!anchorId) return null;
    const targetIndex = deck.anchorTargets[anchorId];
    return targetIndex === undefined ? null : targetIndex;
  };

  const contentStyle = {
    '--ds-fit': initialScene?.fit ?? 1,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className="ds-slide"
      style={slideStyle}
      data-slide-id={slide.id}
      data-slide-index={slide.index}
      data-slide-hidden={slide.hidden ? 'true' : 'false'}
      data-slide-ready={ready ? 'true' : 'false'}
      data-scene-cache={initialScene ? 'hit' : 'miss'}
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
        <div ref={innerRef} className="ds-content-inner" style={contentStyle}>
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
