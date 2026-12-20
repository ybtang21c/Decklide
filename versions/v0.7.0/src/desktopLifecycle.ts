export const DESKTOP_EVENTS_PATH = '/_deckup/desktop/events';

/**
 * Installed builds launch the app as http://127.0.0.1:47831/?desktop=1.
 * Every Decklide window in that launch keeps an SSE connection open, including
 * a presenter window opened from the main window. The launcher can then shut
 * down its local server only after the last such window closes. Normal browser
 * visits do not participate.
 */
export function shouldConnectDesktopEvents(search: string): boolean {
  return new URLSearchParams(search).get('desktop') === '1';
}

export function connectDesktopEvents(
  search: string,
): (() => void) | undefined {
  if (!shouldConnectDesktopEvents(search)) return undefined;
  if (typeof EventSource === 'undefined') return undefined;
  const events = new EventSource(DESKTOP_EVENTS_PATH);
  return () => events.close();
}
