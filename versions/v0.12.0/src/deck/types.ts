export type DeckAlignment = 'left' | 'center' | 'right';
export type BuildMode = false | 'all' | 'notFirst';
export type BuildListsMode = BuildMode;
export type AspectRatio = string;

export const DEFAULT_ASPECT_RATIO: AspectRatio = '16:9';
export const ASPECT_RATIO_BASE_WIDTH = 1280;

/** Common source values. Any positive integer W:H within 1:4–4:1 is valid. */
export const COMMON_ASPECT_RATIOS = [
  '16:9',
  '16:10',
  '4:3',
  '3:4',
  '4:5',
  '1:1',
] as const;

export interface AspectRatioDimensions {
  width: number;
  height: number;
}

/**
 * Validate a source aspect-ratio declaration. Both sides must be decimal
 * positive integers separated by a colon, and the ratio must lie within
 * 1:4–4:1 inclusively. Units and decimals are rejected. Numerically
 * equivalent ratios keep their source terms (for example 21:9 stays 21:9).
 */
export function normalizeAspectRatio(value: string): AspectRatio | null {
  const match = /^([0-9]+):([0-9]+)$/.exec(value.trim());
  if (!match) return null;
  const width = BigInt(match[1]);
  const height = BigInt(match[2]);
  if (width <= 0n || height <= 0n) return null;
  if (width * 4n < height || height * 4n < width) return null;
  return `${width}:${height}`;
}

function ratioFromBigInts(width: bigint, height: bigint): number {
  const maxSafeInteger = BigInt(Number.MAX_SAFE_INTEGER);
  if (width <= maxSafeInteger && height <= maxSafeInteger) {
    return Number(width) / Number(height);
  }
  // Only for unusually long integer strings: keep a stable 12-decimal ratio.
  const scale = 1_000_000_000_000n;
  return Number((width * scale) / height) / 1_000_000_000_000;
}

/** Return the shared logical canvas for the effective whole-deck ratio. */
export function getAspectRatioDimensions(aspectRatio: AspectRatio): AspectRatioDimensions {
  const normalized = normalizeAspectRatio(aspectRatio) ?? DEFAULT_ASPECT_RATIO;
  const [widthText, heightText] = normalized.split(':');
  const width = BigInt(widthText);
  const height = BigInt(heightText);
  return {
    width: ASPECT_RATIO_BASE_WIDTH,
    height: ASPECT_RATIO_BASE_WIDTH / ratioFromBigInts(width, height),
  };
}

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
  /** Stable, unique identity derived from the prepared visible body. */
  id: string;
  source: string;
  body: string;
  /** Body with parser-generated layout markers for the renderer. */
  renderBody: string;
  /**
   * Prepared visible body with only separator-induced leading/trailing blank
   * lines removed. Used for scene identity and cache keys so a move between
   * first and later positions does not change page identity.
   */
  sceneBody: string;
  /**
   * Source line of the first normalized scene content line. Warnings use this
   * anchor when a cached scene is shifted to a new source position.
   */
  warningBaseLine: number;
  startLine: number;
  endLine: number;
  title: string;
  notes: string;
  hidden: boolean;
  settings: SlideSettings;
  /** Visible slide number (1-based); null for hidden slides. */
  ordinal: number | null;
  /** True when the visible slide body renders any footnote. */
  usesFootnotes: boolean;
  /**
   * Distinct document anchors referenced by links in the slide body, its
   * effective footer, or footnotes that can render on this slide. Used for
   * precise render-cache invalidation.
   */
  anchorLinkTargets: string[];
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
  aspectRatio: DEFAULT_ASPECT_RATIO,
  language: 'zh-Hans',
};

export function visibleSlides(deck: Deck): Slide[] {
  return deck.slides.filter((slide) => !slide.hidden);
}

export function slideOrdinal(deck: Deck, index: number): number | null {
  return deck.slides[index]?.ordinal ?? null;
}
