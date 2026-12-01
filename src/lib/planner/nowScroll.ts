export function nowAutoScrollKey(mode: "draft" | "live", planDate?: string, requestKey = 0): string {
  return `${mode}:${planDate ?? "no-date"}:${requestKey}`;
}

export function shouldCorrectAutoScroll(input: {
  distancePx: number;
  correctionCount: number;
  maxCorrections: number;
  tolerancePx?: number;
}): boolean {
  const tolerancePx = input.tolerancePx ?? 32;
  return Math.abs(input.distancePx) > tolerancePx && input.correctionCount < input.maxCorrections;
}

export function nowScrollBehavior(reducedMotion: boolean): ScrollBehavior {
  return reducedMotion ? "auto" : "smooth";
}

export function shouldAutoScrollToNow(input: {
  nested: boolean;
  mode: "draft" | "live";
  dayClass: "today" | "future";
  completedKey: string | null;
  currentKey: string;
}): boolean {
  if (input.nested) return false;
  if (input.mode === "draft" && input.dayClass !== "today") return false;
  return input.completedKey !== input.currentKey;
}

export function shouldMagnetToNow(input: {
  distancePx: number;
  thresholdPx: number;
  dragging: boolean;
  toolboxMoving: boolean;
  targetedScroll: boolean;
  cooldownElapsed: boolean;
  /** Below this distance nothing moves (already there). Default 8px. */
  minPx?: number;
}): boolean {
  if (input.dragging || input.toolboxMoving || input.targetedScroll || !input.cooldownElapsed) {
    return false;
  }
  return Math.abs(input.distancePx) <= input.thresholdPx && Math.abs(input.distancePx) > (input.minPx ?? 8);
}