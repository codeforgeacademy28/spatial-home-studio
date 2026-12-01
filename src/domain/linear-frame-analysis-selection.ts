import type { LinearFrameAnalysisSelection } from "./linear-static-frame-solver";

/** Stable, URL-safe-ish UI key for a persisted solver selection. */
export function encodeLinearFrameAnalysisSelection(selection: LinearFrameAnalysisSelection): string {
  const normalized = typeof selection === "string"
    ? { kind: "load-case" as const, id: selection }
    : selection;
  return (normalized.kind === "load-case" ? "case:" : "combination:") + normalized.id;
}

/** Decode only explicit, non-empty keys; callers still let the solver validate model membership. */
export function decodeLinearFrameAnalysisSelection(value: string): Exclude<LinearFrameAnalysisSelection, string> | null {
  if (value.startsWith("case:") && value.length > 5) {
    return { kind: "load-case", id: value.slice(5) };
  }
  if (value.startsWith("combination:") && value.length > 12) {
    return { kind: "load-combination", id: value.slice(12) };
  }
  return null;
}
