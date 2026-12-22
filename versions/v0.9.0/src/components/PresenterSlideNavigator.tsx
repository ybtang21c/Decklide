import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ChevronDown, ChevronUp, Images, X } from 'lucide-react';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import type { RenderEnv } from '../markdown/env';
import { SlideCanvas } from './SlideCanvas';
import { SlideFrame } from './SlideFrame';

interface PresenterSlideNavigatorProps {
  deck: Deck;
  visibleSlides: Slide[];
  currentIndex: number;
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv: RenderEnv;
  allSlidesOpen: boolean;
  onAllSlidesOpenChange: (open: boolean) => void;
  onSelectSlide: (visibleIndex: number) => void;
}

interface PresenterThumbnailProps {
  deck: Deck;
  slide: Slide;
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv: RenderEnv;
  visibleIndex: number;
  totalCount: number;
  selected: boolean;
  onActivate: () => void;
  buttonRef?: (element: HTMLDivElement | null) => void;
}

function slideTitle(slide: Slide, visibleIndex: number): string {
  return slide.title?.trim() || `第 ${visibleIndex + 1} 页`;
}

function thumbnailLabel(
  slide: Slide,
  visibleIndex: number,
  totalCount: number,
  selected: boolean,
): string {
  const title = slide.title?.trim();
  return `第 ${visibleIndex + 1} 页，共 ${totalCount} 页${title ? `：${title}` : ''}${selected ? '，当前页' : ''}`;
}

function PresenterThumbnailPreview({
  deck,
  slide,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
}: Pick<PresenterThumbnailProps, 'deck' | 'slide' | 'theme' | 'baseWidth' | 'baseHeight' | 'renderEnv'>) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    if (shouldRender) return;
    const host = hostRef.current;
    if (!host) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShouldRender(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { rootMargin: '360px 0px' },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, [shouldRender]);

  return (
    <div
      ref={hostRef}
      className="presenter-thumb-viewport"
      style={{ aspectRatio: `${baseWidth} / ${baseHeight}` }}
      aria-hidden="true"
      inert
    >
      {shouldRender ? (
        <SlideFrame baseWidth={baseWidth} baseHeight={baseHeight} fit="width">
          <SlideCanvas
            deck={deck}
            slide={slide}
            theme={theme}
            baseWidth={baseWidth}
            baseHeight={baseHeight}
            renderEnv={renderEnv}
          />
        </SlideFrame>
      ) : (
        <span
          className="presenter-thumb-placeholder"
          style={{
            backgroundColor: slide.settings.background ?? theme.styles.background.color,
          }}
        />
      )}
    </div>
  );
}

function PresenterThumbnail({
  deck,
  slide,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  visibleIndex,
  totalCount,
  selected,
  onActivate,
  buttonRef,
}: PresenterThumbnailProps) {
  const label = thumbnailLabel(slide, visibleIndex, totalCount, selected);
  const title = slideTitle(slide, visibleIndex);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    onActivate();
  };

  return (
    <div
      ref={buttonRef}
      className={`presenter-thumb${selected ? ' is-current' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-current={selected ? 'page' : undefined}
      title={title}
      data-visible-index={visibleIndex}
      onClick={onActivate}
      onKeyDown={handleKeyDown}
    >
      <PresenterThumbnailPreview
        deck={deck}
        slide={slide}
        theme={theme}
        baseWidth={baseWidth}
        baseHeight={baseHeight}
        renderEnv={renderEnv}
      />
      <span className="presenter-thumb-number" aria-hidden="true">
        {visibleIndex + 1}
      </span>
    </div>
  );
}

function AllSlidesDialog({
  deck,
  visibleSlides,
  currentIndex,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  onSelect,
  onClose,
}: {
  deck: Deck;
  visibleSlides: Slide[];
  currentIndex: number;
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv: RenderEnv;
  onSelect: (visibleIndex: number) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    // The modal starts with the current slide focused. This keeps far jumps
    // keyboard-accessible and scrolls the active card into view.
    window.requestAnimationFrame(() => {
      const current = dialog.querySelector<HTMLElement>(
        '.presenter-all-slides-grid .presenter-thumb.is-current',
      );
      (current ?? closeButtonRef.current)?.focus();
    });

    const onCancel = (event: Event): void => {
      event.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="presenter-all-slides"
      aria-labelledby="presenter-all-slides-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="presenter-all-slides-panel">
        <header className="presenter-all-slides-head">
          <div>
            <h2 id="presenter-all-slides-title">全部幻灯片</h2>
            <p>
              第 {currentIndex + 1} / {visibleSlides.length} 页 · 点击任意页面跳转
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="presenter-all-slides-close"
            aria-label="关闭全部幻灯片"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <div className="presenter-all-slides-scroll">
          <div
            className="presenter-all-slides-grid"
            role="group"
            aria-label={`全部幻灯片，共 ${visibleSlides.length} 张`}
          >
            {visibleSlides.map((slide, index) => (
              <PresenterThumbnail
                key={`${slide.index}-${slide.startLine}`}
                deck={deck}
                slide={slide}
                theme={theme}
                baseWidth={baseWidth}
                baseHeight={baseHeight}
                renderEnv={renderEnv}
                visibleIndex={index}
                totalCount={visibleSlides.length}
                selected={index === currentIndex}
                onActivate={() => {
                  onSelect(index);
                  onClose();
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function PresenterSlideNavigator({
  deck,
  visibleSlides,
  currentIndex,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  allSlidesOpen,
  onAllSlidesOpenChange,
  onSelectSlide,
}: PresenterSlideNavigatorProps) {
  const [expanded, setExpanded] = useState(true);
  const thumbRefs = useRef<Array<HTMLDivElement | null>>([]);
  const allSlidesButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const active = thumbRefs.current[currentIndex];
    if (!active) return;
    active.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [currentIndex, expanded]);

  const closeAllSlides = (): void => {
    onAllSlidesOpenChange(false);
    // Restore focus to the trigger after the modal has been removed from the
    // top layer. requestAnimationFrame also avoids doing so while a chip is
    // still focused inside a closing dialog.
    window.requestAnimationFrame(() => allSlidesButtonRef.current?.focus());
  };

  return (
    <section className="presenter-navigator" aria-label="幻灯片导航">
      <div className="presenter-navigator-head">
        <div className="presenter-navigator-title">
          <span>幻灯片</span>
          <span className="presenter-navigator-count">{visibleSlides.length}</span>
        </div>
        <div className="presenter-navigator-actions">
          <button
            ref={allSlidesButtonRef}
            type="button"
            className="presenter-navigator-button presenter-navigator-button--text"
            aria-haspopup="dialog"
            aria-expanded={allSlidesOpen}
            onClick={() => onAllSlidesOpenChange(true)}
          >
            <Images size={14} />
            <span>全部幻灯片</span>
          </button>
          <button
            type="button"
            className="presenter-navigator-button"
            aria-label={expanded ? '收起幻灯片缩略图导航' : '展开幻灯片缩略图导航'}
            aria-expanded={expanded}
            aria-controls="presenter-slide-rail"
            title={expanded ? '收起缩略图' : '展开缩略图'}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
        </div>
      </div>
      {expanded ? (
        <div
          id="presenter-slide-rail"
          className="presenter-slide-rail"
          role="group"
          aria-label="幻灯片缩略图导航"
        >
          {visibleSlides.map((slide, index) => (
            <PresenterThumbnail
              key={`${slide.index}-${slide.startLine}`}
              deck={deck}
              slide={slide}
              theme={theme}
              baseWidth={baseWidth}
              baseHeight={baseHeight}
              renderEnv={renderEnv}
              visibleIndex={index}
              totalCount={visibleSlides.length}
              selected={index === currentIndex}
              onActivate={() => onSelectSlide(index)}
              buttonRef={(element) => {
                thumbRefs.current[index] = element;
              }}
            />
          ))}
        </div>
      ) : null}
      {allSlidesOpen ? (
        <AllSlidesDialog
          deck={deck}
          visibleSlides={visibleSlides}
          currentIndex={currentIndex}
          theme={theme}
          baseWidth={baseWidth}
          baseHeight={baseHeight}
          renderEnv={renderEnv}
          onSelect={onSelectSlide}
          onClose={closeAllSlides}
        />
      ) : null}
    </section>
  );
}
