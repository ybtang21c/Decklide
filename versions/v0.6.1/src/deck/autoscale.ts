/**
 * Autoscale bounds shared by previews, presentations, print, and HTML capture.
 *
 * The default lower bound is a deliberate readability floor. The lower bound
 * below it is available only when the user explicitly enables the app-level
 * option in Settings; enabling it never writes to the Markdown source.
 */
export const DEFAULT_MIN_AUTOSCALE = 0.55;
export const DEEP_MIN_AUTOSCALE = 0.3;

export function minimumAutoscale(allowDeepAutoscale: boolean): number {
  return allowDeepAutoscale ? DEEP_MIN_AUTOSCALE : DEFAULT_MIN_AUTOSCALE;
}

export function formatAutoscalePercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}
