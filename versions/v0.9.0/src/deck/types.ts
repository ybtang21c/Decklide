export type DeckAlignment = 'left' | 'center' | 'right';
export type BuildMode = false | 'all' | 'notFirst';
export type BuildListsMode = BuildMode;
export type AspectRatio = '16:10' | '16:9' | '4:3' | '1:1' | '4:5';

export const ASPECT_RATIOS: AspectRatio[] = ['16:9', '16:10', '4:3', '1:1', '4:5'];

export const ASPECT_RATIO_DIMENSIONS: Record<
  AspectRatio,
  { width: number; height: number }
> = {
  '16:9': { width: 1280, height: 720 },
  '16:10': { width: 1280, height: 800 },
  '4:3': { width: 1280, height: 960 },
  '1:1': { width: 1280, height: 1280 },
  '4:5': { width: 1280, height: 1600 },
};

export interface SlideStyleOverride {
  color?: string;
  alignment?: DeckAlignment;
  textScale?: number;
}

export interface SlideSettings {
  background?: string;
  header?: SlideStyleOverride;
  text?: SlideStyleOverride;
  /** `null` explicitly hides the footer for this slide. */
  footer?: string | null;
  slideNumbers?: boolean;
  slideCount?: boolean;
  autoscale?: boolean;
  buildLists?: BuildListsMode;
  builds?: BuildMode;
}

export interface DeckSettings {
  title?: string;
  language?: string;
  themeName?: string;
  themeSwatch?: number;
  autoscale: boolean;
  buildLists: BuildListsMode;
  builds: BuildMode;
  slideNumbers: boolean;
  slideCount: boolean;
  footer?: string;
  aspectRatio: AspectRatio;
  /** Deckset global-background command: image applied to every slide. */
  backgroundImage?: string;
  /** Deckset global default corner radius for images, in slide pixels. */
  imageCornerRadius?: number;
}

export interface Slide {
  index: number;
  source: string;
  body: string;
  /** Body with parser-generated layout markers for the renderer. */
  renderBody: string;
  startLine: number;
  endLine: number;
  title: string;
  notes: string;
  hidden: boolean;
  settings: SlideSettings;
  /** Visible slide number (1-based); null for hidden slides. */
  ordinal: number | null;
}

export interface DeckWarning {
  code: string;
  message: string;
  severity: 'warning' | 'error';
  slideIndex?: number;
  line?: number;
  column?: number;
}

export interface Deck {
  source: string;
  settings: DeckSettings;
  slides: Slide[];
  warnings: DeckWarning[];
  visibleCount: number;
  /** Document-wide footnote definitions (all slides, deduplicated). */
  footnoteDefinitions: string;
  /** Footnote label -> document-wide first-reference number. */
  footnoteNumbers: Record<string, number>;
  /** Unique document anchor id -> target slide index. */
  anchorTargets: Record<string, number>;
}

export const DEFAULT_DECK_SETTINGS: DeckSettings = {
  autoscale: true,
  buildLists: false,
  builds: false,
  slideNumbers: false,
  slideCount: false,
  aspectRatio: '16:9',
  language: 'zh-Hans',
};

export function isAspectRatio(value: string): value is AspectRatio {
  return (ASPECT_RATIOS as string[]).includes(value);
}

export function visibleSlides(deck: Deck): Slide[] {
  return deck.slides.filter((slide) => !slide.hidden);
}

export function slideOrdinal(deck: Deck, index: number): number | null {
  return deck.slides[index]?.ordinal ?? null;
}
