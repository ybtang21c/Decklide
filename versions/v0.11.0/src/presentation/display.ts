/**
 * Window Management API helpers for FR-23 (multi-display presenter view).
 *
 * The DOM typings bundled with this project do not yet include the Window
 * Management API, so the few browser objects used here are described locally.
 * Every entry point is defensive: unsupported browsers, denied permissions and
 * single-display setups must all fall back to the existing manual presenter
 * path without blocking the presentation.
 */

export interface PresentationScreen {
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary: boolean;
  isInternal: boolean;
}

export interface PresentationScreenPlan {
  audience: PresentationScreen;
  presenter: PresentationScreen;
}

export interface PresenterWindowBounds {
  width: number;
  height: number;
  left: number;
  top: number;
}

interface ScreenDetailsLike {
  screens: PresentationScreen[];
  currentScreen: PresentationScreen;
}

type WindowWithScreenDetails = Window & {
  getScreenDetails?: () => Promise<ScreenDetailsLike>;
};

type ScreenWithExtended = Screen & {
  isExtended?: boolean;
};

export const PRESENTER_WINDOW_NAME = 'deckup-presenter';

const DEFAULT_PRESENTER_WINDOW_FEATURES =
  'popup=yes,width=1160,height=880,resizable=yes,scrollbars=yes';

function errorName(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('name' in error)) return undefined;
  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' ? name : undefined;
}

/** True when the browser exposes the Window Management API surface we use. */
export function supportsWindowManagement(win: Window = window): boolean {
  if (typeof win === 'undefined') return false;
  const screenWithExtended = win.screen as ScreenWithExtended | undefined;
  return (
    typeof (win as WindowWithScreenDetails).getScreenDetails === 'function' &&
    typeof screenWithExtended?.isExtended === 'boolean'
  );
}

/**
 * Choose which screen shows the audience and which shows the presenter.
 *
 * Confirmed rule (v0.17.0 OD-15, superseding v0.15.0 OD-11's distribution):
 * - The presenter window goes on the operating system's primary screen.
 * - If the audience window is already on a non-primary screen, the slides stay
 *   on that screen. If the audience window is on the primary screen, slides go
 *   on the first non-primary screen.
 * - Other screens are untouched. Window opening/fullscreen calls are made by
 *   the caller; this function only chooses the two roles.
 */
function sameScreen(a: PresentationScreen, b: PresentationScreen): boolean {
  return (
    a === b ||
    (a.label === b.label &&
      a.left === b.left &&
      a.top === b.top &&
      a.width === b.width &&
      a.height === b.height)
  );
}

export function planPresentationScreens(
  screens: readonly PresentationScreen[],
  currentScreen: PresentationScreen,
): PresentationScreenPlan | null {
  if (screens.length < 2) return null;
  // The OS primary screen is authoritative. Older/partial screen-detail
  // implementations may omit isPrimary; only then fall back to the current
  // screen so the feature still degrades to a safe two-screen pairing.
  const presenter =
    screens.find((screen) => screen.isPrimary) ??
    currentScreen;
  const nonPrimary = screens.filter((screen) => !sameScreen(screen, presenter));
  if (nonPrimary.length === 0) return null;
  const audience = sameScreen(currentScreen, presenter)
    ? nonPrimary[0]
    : currentScreen;
  return { presenter, audience };
}

/** Swap the two roles without changing the pair or any other screen. */
export function swapPresentationScreenPlan(
  plan: PresentationScreenPlan,
): PresentationScreenPlan {
  return { presenter: plan.audience, audience: plan.presenter };
}

export type PresentationScreenDiscovery =
  | { kind: 'single' }
  | { kind: 'unsupported' }
  | { kind: 'permission-denied' }
  | { kind: 'failed' }
  | { kind: 'ready'; plan: PresentationScreenPlan };

/**
 * Detect multiple displays and obtain a placement plan. Multi-screen detail is
 * requested only after `screen.isExtended` reports an extended desktop. The
 * browser may show its own permission prompt from `getScreenDetails()`; this
 * function never opens or moves any window itself.
 */
export async function discoverPresentationScreens(
  win: Window = window,
): Promise<PresentationScreenDiscovery> {
  if (typeof win === 'undefined') return { kind: 'single' };
  const screenWithExtended = win.screen as ScreenWithExtended | undefined;
  if (screenWithExtended?.isExtended !== true) return { kind: 'single' };
  const getScreenDetails = (win as WindowWithScreenDetails).getScreenDetails;
  if (typeof getScreenDetails !== 'function') return { kind: 'unsupported' };
  try {
    const details = await getScreenDetails.call(win);
    if (!details || !Array.isArray(details.screens) || !details.currentScreen) {
      return { kind: 'failed' };
    }
    const plan = planPresentationScreens(details.screens, details.currentScreen);
    return plan ? { kind: 'ready', plan } : { kind: 'single' };
  } catch (error) {
    const name = errorName(error);
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return { kind: 'permission-denied' };
    }
    return { kind: 'failed' };
  }
}

/**
 * Window features for a presenter popup on a known screen. Screen coordinates
 * use the same virtual-desktop coordinate space as ScreenDetailed/availLeft.
 */
export function presenterWindowBounds(
  screen?: PresentationScreen | null,
): PresenterWindowBounds | null {
  if (!screen) return null;
  const width = Math.max(320, Math.min(1160, Math.floor(screen.availWidth - 24)));
  const height = Math.max(240, Math.min(880, Math.floor(screen.availHeight - 48)));
  const left = Math.round(
    screen.availLeft + Math.max(0, (screen.availWidth - width) / 2),
  );
  const top = Math.round(
    screen.availTop + Math.max(0, (screen.availHeight - height) / 2),
  );
  return { width, height, left, top };
}

export function presenterWindowFeatures(screen?: PresentationScreen | null): string {
  const bounds = presenterWindowBounds(screen);
  if (!bounds) return DEFAULT_PRESENTER_WINDOW_FEATURES;
  return `popup=yes,width=${bounds.width},height=${bounds.height},left=${bounds.left},top=${bounds.top},resizable=yes,scrollbars=yes`;
}
