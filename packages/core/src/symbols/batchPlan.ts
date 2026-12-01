/**
 * Batch picture generation — presets and the cost sum shown before starting.
 * Price per picture always comes from the image model catalog, so the
 * drawer's total and the per-picture server charge cannot disagree.
 */
import { resolveImageModel } from "./imageModels";

export const BATCH_PRESETS = [10, 20, 50] as const;

/** Presets smaller than the missing count, then "all" (= missing). */
export function batchPresetsFor(missing: number): number[] {
  if (missing <= 0) return [];
  const small = BATCH_PRESETS.filter((n) => n < missing);
  return [...small, missing];
}

/** Clamp a requested batch size to what is actually missing. */
export function clampBatchSize(requested: number, missing: number): number {
  if (missing <= 0) return 0;
  return Math.max(1, Math.min(Math.floor(requested), missing));
}

export function batchTotalFish(count: number, modelKey: string | null | undefined): number {
  return Math.max(0, Math.floor(count)) * resolveImageModel(modelKey).priceFish;
}

export type BatchJobStatus = "running" | "done" | "cancelled" | "paused";

export function batchProgress(job: { total: number; done: number; failed: number }) {
  const handled = job.done + job.failed;
  return {
    handled,
    remaining: Math.max(0, job.total - handled),
    percent: job.total > 0 ? Math.round((handled / job.total) * 100) : 0,
  };
}
