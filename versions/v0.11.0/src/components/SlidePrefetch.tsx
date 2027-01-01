import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import type { RenderEnv } from '../markdown/env';
import { SlideCanvas } from './SlideCanvas';

interface SlidePrefetchProps {
  deck: Deck;
  slides: Slide[];
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv: RenderEnv;
}

/**
 * Prepare neighbouring pages off-screen while the current page is visible.
 * The wrapper is hidden by visibility, not display, so MathJax/layout/fitting
 * can complete against the real 1280x720 slide geometry. Focus, selection and
 * accessibility exposure are disabled, and its only intended effect is filling
 * the shared in-memory slide-scene cache for an upcoming transition.
 */
export function SlidePrefetch({
  deck,
  slides,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
}: SlidePrefetchProps) {
  if (slides.length === 0) return null;
  return (
    <div
      className="dp-scene-prefetch"
      aria-hidden="true"
      data-scene-prefetch="true"
      inert
    >
      {slides.map((slide) => (
        <SlideCanvas
          key={`prefetch-${slide.index}`}
          deck={deck}
          slide={slide}
          theme={theme}
          baseWidth={baseWidth}
          baseHeight={baseHeight}
          renderEnv={renderEnv}
        />
      ))}
    </div>
  );
}
