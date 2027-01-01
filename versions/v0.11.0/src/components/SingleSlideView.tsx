import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import type { RenderEnv } from '../markdown/env';
import { SlideCanvas } from './SlideCanvas';
import { SlideFrame } from './SlideFrame';

interface SingleSlideViewProps {
  deck: Deck;
  slide: Slide;
  slideIndex: number;
  slideCount: number;
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv?: RenderEnv;
  onReturnToGrid: () => void;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
  onNavigateAnchor?: (slideIndex: number) => void;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'a, button, video, audio, input, textarea, select, [contenteditable="true"], [data-no-toggle]',
    ),
  );
}

export function SingleSlideView({
  deck,
  slide,
  slideIndex,
  slideCount,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  onReturnToGrid,
  onPrev,
  onNext,
  canPrev,
  canNext,
  onNavigateAnchor,
}: SingleSlideViewProps) {
  return (
    <div
      className="dp-single-viewport"
      onDoubleClick={(event) => {
        if (isInteractiveTarget(event.target)) return;
        event.preventDefault();
        onReturnToGrid();
      }}
      data-testid="single-view"
    >
      <button
        type="button"
        className="dp-slide-nav dp-slide-nav--left"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label="上一张"
        title="上一张（←）"
      >
        <ChevronLeft size={24} />
      </button>

      <div className="dp-single-stage">
        <SlideFrame
          baseWidth={baseWidth}
          baseHeight={baseHeight}
          fit="contain"
          className="dp-single-frame"
        >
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
        {slide.hidden ? (
          <span className="dp-single-hidden-badge">隐藏幻灯片</span>
        ) : null}
      </div>

      <button
        type="button"
        className="dp-slide-nav dp-slide-nav--right"
        onClick={onNext}
        disabled={!canNext}
        aria-label="下一张"
        title="下一张（→）"
      >
        <ChevronRight size={24} />
      </button>
    </div>
  );
}
