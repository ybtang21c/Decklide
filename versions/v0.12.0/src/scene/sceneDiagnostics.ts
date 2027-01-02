export interface SceneDiagnostics {
  /** Fresh scene preparation runs (Markdown/MathJax/media wait/fit). */
  prepared: number;
  /** Automatic-scale/fit measurements performed by fresh scenes. */
  fitRuns: number;
  /** Scene cache lookup results at mount time. */
  cacheHits: number;
  cacheMisses: number;
}

type DiagnosticsWindow = Window & {
  __decklideSceneDiagnostics?: SceneDiagnostics;
};

function diagnostics(): SceneDiagnostics | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as DiagnosticsWindow).__decklideSceneDiagnostics;
}

export function recordScenePrepared(): void {
  const current = diagnostics();
  if (current) current.prepared += 1;
}

export function recordSceneFit(): void {
  const current = diagnostics();
  if (current) current.fitRuns += 1;
}

export function recordSceneCacheLookup(hit: boolean): void {
  const current = diagnostics();
  if (!current) return;
  if (hit) current.cacheHits += 1;
  else current.cacheMisses += 1;
}
