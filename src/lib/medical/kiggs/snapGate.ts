/**
 * Pure gate for Somatogram tooltip snapping.
 *
 * The Somatogram exposes an explicit two-mode toolbar:
 *   - "pan"     → user wants native pinch/zoom/pan. Tooltip + snap MUST stay off.
 *   - "inspect" → user wants to tap data points. Snap + tooltip are active.
 *
 * Keeping this in a pure helper makes it trivially unit-testable and keeps
 * the chart component free of branching noise.
 */
export type SomatogramInteractionMode = "pan" | "inspect";

export type SnapGateInput = {
  mode: SomatogramInteractionMode;
};

export function shouldSnap({ mode }: SnapGateInput): boolean {
  return mode === "inspect";
}
