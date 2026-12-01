/**
 * Multi-theme generation — ONE activity drawn in several themes at once.
 * The mirror of `batchPlan` (one theme × many activities): each theme gets
 * its own one-picture job on the same server worker, so price and charge
 * come from the same model catalog.
 */
import { resolveImageModel } from "./imageModels";

/** Rough per-picture duration used only for the shown estimate. */
export const SECONDS_PER_PICTURE = 25;
/** Theme jobs run side by side; the estimate assumes this many at once. */
export const PARALLEL_PICTURES = 3;

export type MultiThemeCandidate = { id: string; hasPicture: boolean; busy: boolean; generatable: boolean };

/** Default selection: every generatable theme still missing this picture. */
export function defaultMultiThemeSelection(themes: MultiThemeCandidate[]): string[] {
  return themes.filter((t) => t.generatable && !t.hasPicture && !t.busy).map((t) => t.id);
}

export function multiThemeTotalFish(count: number, modelKey: string | null | undefined): number {
  return Math.max(0, Math.floor(count)) * resolveImageModel(modelKey).priceFish;
}

export function multiThemeEtaSeconds(count: number): number {
  if (count <= 0) return 0;
  return Math.ceil(count / PARALLEL_PICTURES) * SECONDS_PER_PICTURE;
}

export type MultiThemeJobState = { status: "running" | "done" | "cancelled" | "paused"; done: number; failed: number; total: number };

export function multiThemeProgress(jobs: MultiThemeJobState[]) {
  const total = jobs.reduce((s, j) => s + j.total, 0);
  const done = jobs.reduce((s, j) => s + j.done, 0);
  const failed = jobs.reduce((s, j) => s + j.failed, 0);
  const running = jobs.some((j) => j.status === "running");
  const paused = !running && jobs.some((j) => j.status === "paused");
  return {
    total,
    done,
    failed,
    handled: done + failed,
    running,
    paused,
    percent: total > 0 ? Math.round(((done + failed) / total) * 100) : 0,
  };
}
