/**
 * Sleep answer → morning energy, and mood derived from the day itself.
 *
 * The child answers "How did you sleep?" on a six-picture scale (1 = terrible
 * … 6 = wonderful). The energy account speaks the logbook's 1..5 rating, so
 * the six steps fold onto five without inventing a second scale.
 *
 * Mood is no longer asked as its own column. A day that ran through without
 * refusals reads as a good day; a day full of vetoes reads as a hard one.
 * Parents can always overrule the derived value — an explicit logbook mood
 * always wins over anything derived here.
 *
 * Pure + React-free; tested in sleepToEnergy.test.ts.
 */

/** Number of picture tiles on the sleep question. */
export const SLEEP_SCALE_STEPS = 6;

/** 1..6 sleep tile → 1..5 logbook rating (null for anything off-scale). */
export function sleepScaleToRating(step: number | null | undefined): number | null {
  if (step == null || !Number.isFinite(step)) return null;
  const rounded = Math.round(step);
  if (rounded < 1 || rounded > SLEEP_SCALE_STEPS) return null;
  const table: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 4, 6: 5 };
  return table[rounded] ?? null;
}

/** Reverse direction — used when a stored rating is shown on the tiles again. */
export function ratingToSleepScale(rating: number | null | undefined): number | null {
  if (rating == null || !Number.isFinite(rating)) return null;
  const rounded = Math.round(rating);
  const table: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 6 };
  return table[rounded] ?? null;
}

export type DayCourse = {
  /** Plan cards of the day (top-level rows). */
  plannedCount: number;
  /** How many of them the day finished. */
  completedCount: number;
  /** Refusals by the child. */
  vetoCount: number;
  /** A meltdown was tagged that day. */
  hadMeltdown?: boolean;
};

/**
 * Mood 1..5 derived from how the day actually ran, or null when the day has
 * not said anything yet (nothing planned, nothing done, nothing refused).
 */
export function deriveMoodRating(course: DayCourse): number | null {
  const planned = Math.max(0, Math.round(course.plannedCount));
  const completed = Math.max(0, Math.round(course.completedCount));
  const vetoes = Math.max(0, Math.round(course.vetoCount));
  if (planned === 0) return null;
  if (completed === 0 && vetoes === 0 && !course.hadMeltdown) return null;

  const touched = completed + vetoes;
  const refusalShare = touched === 0 ? 0 : vetoes / touched;

  let mood = 4;
  if (refusalShare >= 0.5) mood = 2;
  else if (refusalShare >= 0.25) mood = 3;
  else if (vetoes === 0 && completed >= Math.ceil(planned * 0.8)) mood = 5;

  if (course.hadMeltdown) mood -= 1;
  return Math.max(1, Math.min(5, mood));
}
