import type { CodeHighlightSpec } from './codeHighlight';
import type { BuildStep } from '../markdown/env';

export function normalizedBuildStep(step: BuildStep): number | null {
  if (step === 'final') return null;
  return Math.max(0, Math.floor(step));
}

export function isBuildUnitHidden(step: number, current: BuildStep): boolean {
  const normalized = normalizedBuildStep(current);
  return normalized !== null && Number.isFinite(step) && step > normalized;
}

export function codeStateIndexAtStep(
  specs: readonly CodeHighlightSpec[],
  extraSteps: readonly number[],
  current: BuildStep,
): number {
  if (specs.length === 0) return 0;
  const normalized = normalizedBuildStep(current);
  if (normalized === null) return specs.length - 1;
  let stateIndex = 0;
  for (const step of extraSteps) {
    if (step <= normalized) stateIndex += 1;
  }
  return Math.max(0, Math.min(specs.length - 1, stateIndex));
}
