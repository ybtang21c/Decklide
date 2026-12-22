import type { Deck, Slide } from '../deck/types';
import type { DeckTheme } from '../themes/schema';
import type { RenderEnv } from '../markdown/env';
import { SlideCanvas } from './SlideCanvas';

interface ExportStageProps {
  deck: Deck;
  slides: Slide[];
  theme: DeckTheme;
  baseWidth: number;
  baseHeight: number;
  renderEnv: RenderEnv;
  purpose: 'html' | 'print';
  onReady?: (index: number) => void;
}

/**
 * Off-screen render of every visible slide. It uses the same SlideCanvas as
 * preview and presentation so exported output shares the same parser, theme,
 * autoscale, MathJax, media policy and footer semantics.
 */
export function ExportStage({
  deck,
  slides,
  theme,
  baseWidth,
  baseHeight,
  renderEnv,
  purpose,
  onReady,
}: ExportStageProps) {
  return (
    <div
      className="export-stage"
      data-purpose={purpose}
      aria-hidden="true"
    >
      {slides.map((slide, index) => (
        <div
          className="export-slide"
          data-export-index={index}
          key={`${index}-${slide.index}`}
        >
          <SlideCanvas
            deck={deck}
            slide={slide}
            theme={theme}
            baseWidth={baseWidth}
            baseHeight={baseHeight}
            renderEnv={renderEnv}
            onReady={() => onReady?.(index)}
          />
        </div>
      ))}
    </div>
  );
}
