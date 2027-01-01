import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import type { RenderEnv } from '../markdown/env';
import { SlideCanvas } from './SlideCanvas';
import { SlideFrame } from './SlideFrame';

interface SlideGridViewProps {
  deck: Deck;
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv?: RenderEnv;
  currentSlideIndex: number;
  onSelectSlide: (index: number) => void;
  onOpenSlide: (index: number) => void;
  onNavigateAnchor?: (slideIndex: number) => void;
}

interface GridCardProps {
  slide: Slide;
  slideCount: number;
  deck: Deck;
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv?: RenderEnv;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onNavigateAnchor?: (slideIndex: number) => void;
  cardRef: (element: HTMLDivElement | null) => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}

function cardLabel(slide: Slide, position: number, slideCount: number): string {
  const title = slide.title?.trim();
  const base = title
    ? `第 ${slide.ordinal ?? position + 1} 页，${title}`
    : `第 ${slide.ordinal ?? position + 1} 页`;
  const hidden = slide.hidden ? '，隐藏页' : '';
  return `${base}${hidden}，共 ${slideCount} 页。单击选中，双击打开单页。`;
}

function GridCard({
  slide,
  slideCount,
  deck,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  selected,
  onSelect,
  onOpen,
  onNavigateAnchor,
  cardRef,
  onKeyDown,
}: GridCardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [shouldRender, setShouldRender] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || shouldRender) return;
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
      { rootMargin: '500px 0px' },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, [shouldRender]);

  const placeholderStyle = {
    aspectRatio: `${baseWidth} / ${baseHeight}`,
    backgroundColor: theme.styles.background.color,
  } as CSSProperties;

  return (
    <div
      ref={(element) => {
        hostRef.current = element;
        cardRef(element);
      }}
      className={`dp-grid-card${selected ? ' is-selected' : ''}${slide.hidden ? ' is-hidden-slide' : ''}`}
      role="button"
      tabIndex={selected ? 0 : -1}
      aria-label={cardLabel(slide, slide.index, slideCount)}
      aria-pressed={selected}
      data-slide-index={slide.index}
      onClick={onSelect}
      onDoubleClick={(event) => {
        const target = event.target;
        if (
          target instanceof Element &&
          target.closest('a, button, video, audio, input, textarea, select, [contenteditable="true"]')
        ) {
          return;
        }
        event.preventDefault();
        onOpen();
      }}
      onKeyDown={onKeyDown}
    >
      <div className="dp-grid-card-surface">
        {shouldRender ? (
          <SlideFrame baseWidth={baseWidth} baseHeight={baseHeight} fit="width">
            <SlideCanvas
              deck={deck}
              slide={slide}
              theme={theme}
              baseWidth={baseWidth}
              baseHeight={baseHeight}
              renderEnv={renderEnv}
              onNavigateAnchor={onNavigateAnchor}
            />
          </SlideFrame>
        ) : (
          <div className="dp-grid-card-placeholder" style={placeholderStyle} aria-hidden="true" />
        )}
      </div>
      {slide.hidden ? (
        <span className="dp-card-badge dp-card-badge--hidden">隐藏</span>
      ) : null}
    </div>
  );
}

export function SlideGridView({
  deck,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  currentSlideIndex,
  onSelectSlide,
  onOpenSlide,
  onNavigateAnchor,
}: SlideGridViewProps) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const count = deck.slides.length;

  useEffect(() => {
    const selected = cardRefs.current[currentSlideIndex];
    if (!selected || !scrollRef.current) return;
    selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [currentSlideIndex]);

  const measureColumns = (): number => {
    const grid = gridRef.current;
    if (!grid) return 1;
    const columns = window
      .getComputedStyle(grid)
      .gridTemplateColumns.split(' ')
      .filter(Boolean).length;
    return Math.max(1, columns);
  };

  const focusSlide = (index: number): void => {
    const clamped = Math.max(0, Math.min(count - 1, index));
    onSelectSlide(clamped);
    window.requestAnimationFrame(() => cardRefs.current[clamped]?.focus());
  };

  const onKeyDownForCard = (event: KeyboardEvent<HTMLDivElement>, index: number): void => {
    if (event.target !== event.currentTarget) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        event.stopPropagation();
        onSelectSlide(index);
        onOpenSlide(index);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        focusSlide(index - 1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        focusSlide(index + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusSlide(index - measureColumns());
        break;
      case 'ArrowDown':
        event.preventDefault();
        focusSlide(index + measureColumns());
        break;
      case 'Home':
        event.preventDefault();
        focusSlide(0);
        break;
      case 'End':
        event.preventDefault();
        focusSlide(count - 1);
        break;
      default:
        break;
    }
  };

  return (
    <div className="dp-grid-scroll" ref={scrollRef}>
      <div
        className="dp-grid"
        ref={gridRef}
        role="group"
        aria-label={`幻灯片全片视图，共 ${count} 页`}
      >
        {deck.slides.map((slide, index) => (
          <GridCard
            key={`${slide.index}-${slide.startLine}`}
            slide={slide}
            slideCount={count}
            deck={deck}
            theme={theme}
            baseWidth={baseWidth}
            baseHeight={baseHeight}
            renderEnv={renderEnv}
            selected={index === currentSlideIndex}
            onSelect={() => onSelectSlide(index)}
            onOpen={() => onOpenSlide(index)}
            onNavigateAnchor={onNavigateAnchor}
            cardRef={(element) => {
              cardRefs.current[index] = element;
            }}
            onKeyDown={(event) => onKeyDownForCard(event, index)}
          />
        ))}
      </div>
    </div>
  );
}
