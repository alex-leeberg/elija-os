/**
 * Wish promises — "not now, but promised".
 *
 * When the child asks for something that cannot happen right now, the parent
 * either starts an hourglass (later today) or promises a day ("noch 3x
 * schlafen"). Untimed promises are reassurance only. A day promise with a
 * parent-chosen time is planned on that day by the server (see promisePlan.ts).
 *
 * Time is always Europe/Berlin; days are counted in sleeps, not in hours.
 */

import { effectivePromise } from "./promisePlan";

export type WishPromiseKind = "timer" | "day" | "pause";
export type WishPromiseStatus = "active" | "done" | "cancelled";

export type WishPromise = {
  id: string;
  conceptId: string | null;
  label: string;
  kind: WishPromiseKind;
  /** When the hourglass was (re)started. */
  startedAt: string;
  /** Timer end (kind = timer). While paused, the remaining time is frozen. */
  targetAt: string | null;
  /** Promised Berlin day YYYY-MM-DD (kind = day). */
  targetDate: string | null;
  /** Promised Berlin time HH:MM on that day; then it is planned + gets an hourglass. */
  targetTime?: string | null;
  pausedAt: string | null;
  status: WishPromiseStatus;
  messageId: string | null;
  /** Parent changed the promise and wants it explained to the child. */
  changeKind?: "moved" | "cancelled" | null;
  changedAt?: string | null;
  /** TEACCH: the activity offered instead when a promise cannot happen. */
  replacementConceptId?: string | null;
  replacementLabel?: string | null;
  /** Plan card this promise was laid into (read-only, written by the server). */
  plannedItemId?: string | null;
  /** kind = pause: why it cannot happen; targetDate = last paused day (null = until lifted). */
  pauseReason?: PauseReason | null;
  /** Hourglass without numbers: the child only sees and hears the sand, never minutes. */
  timeless?: boolean;
};

export type WishPromiseState = "running" | "paused" | "due" | "upcoming" | "today" | "past" | "closed";

const DAY_MS = 86_400_000;

/** Berlin calendar day for an instant. */
export function berlinDay(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y!, (m ?? 1) - 1, d ?? 1) / DAY_MS);
}

/** Adds whole days to a YYYY-MM-DD string. */
export function addDays(day: string, n: number): string {
  return new Date((dayNumber(day) + n) * DAY_MS).toISOString().slice(0, 10);
}

/** How many nights until the promised day (today → 0, tomorrow → 1). */
export function sleepsUntil(targetDate: string, today: string): number {
  return dayNumber(targetDate) - dayNumber(today);
}

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD day. */
export function weekdayOf(day: string): number {
  return new Date(dayNumber(day) * DAY_MS).getUTCDay();
}

/** Milliseconds of sand left; frozen while paused. */
export function remainingMs(p: Pick<WishPromise, "targetAt" | "pausedAt">, nowMs: number): number {
  if (!p.targetAt) return 0;
  const ref = p.pausedAt ? Date.parse(p.pausedAt) : nowMs;
  return Math.max(0, Date.parse(p.targetAt) - ref);
}

/** Share of sand still in the upper bulb (1 = full, 0 = run through). */
export function sandFraction(p: Pick<WishPromise, "targetAt" | "pausedAt" | "startedAt">, nowMs: number): number {
  if (!p.targetAt) return 0;
  const total = Date.parse(p.targetAt) - Date.parse(p.startedAt);
  if (!(total > 0)) return 0;
  return Math.min(1, Math.max(0, remainingMs(p, nowMs) / total));
}

export function promiseState(p: WishPromise, nowMs: number, today: string): WishPromiseState {
  if (p.status !== "active") return "closed";
  if (p.kind === "timer") {
    if (p.pausedAt) return "paused";
    return remainingMs(p, nowMs) <= 0 ? "due" : "running";
  }
  if (!p.targetDate) return "closed";
  const sleeps = sleepsUntil(p.targetDate, today);
  return sleeps > 0 ? "upcoming" : sleeps === 0 ? "today" : "past";
}

/**
 * What the child sees: open promises only. A timer from an earlier day is
 * dropped (no hourglass survives the night), a promised day stays until it
 * has passed. Hourglasses first (soonest end), then days (soonest first).
 */
export function visiblePromises(list: readonly WishPromise[], nowMs: number, today: string): WishPromise[] {
  return list
    .map((p) => effectivePromise(p, today))
    .filter((p) => {
      if (p.kind === "pause") return false;
      const s = promiseState(p, nowMs, today);
      if (s === "closed" || s === "past") return false;
      if (p.kind === "timer" && berlinDay(Date.parse(p.startedAt)) !== today) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "timer" ? -1 : 1;
      if (a.kind === "timer") return Date.parse(a.targetAt ?? "") - Date.parse(b.targetAt ?? "");
      return (a.targetDate ?? "").localeCompare(b.targetDate ?? "");
    });
}

/** Timer start: sand runs from now for `minutes`. */
export function startTimer(nowMs: number, minutes: number): Pick<WishPromise, "startedAt" | "targetAt" | "pausedAt"> {
  return { startedAt: new Date(nowMs).toISOString(), targetAt: new Date(nowMs + minutes * 60_000).toISOString(), pausedAt: null };
}

/**
 * Extension: more minutes, same sand level. The child's glass never refills —
 * the sand just runs slower (start is moved back so remaining/total stays put).
 */
export function extendTimer(p: Pick<WishPromise, "targetAt" | "pausedAt" | "startedAt">, nowMs: number, minutes: number): { targetAt: string; startedAt: string } {
  const ref = p.pausedAt ? Date.parse(p.pausedAt) : nowMs;
  const target = p.targetAt ? Date.parse(p.targetAt) : ref;
  const start = Date.parse(p.startedAt);
  const remaining = Math.max(0, target - ref);
  const total = target - start;
  const frac = total > 0 && remaining > 0 ? remaining / total : 1;
  const newRemaining = remaining + minutes * 60_000;
  return { targetAt: new Date(ref + newRemaining).toISOString(), startedAt: new Date(ref - (newRemaining / frac - newRemaining)).toISOString() };
}

export function pauseTimer(nowMs: number): { pausedAt: string } {
  return { pausedAt: new Date(nowMs).toISOString() };
}

/** Resume keeps the remaining sand and the original start, so the level does not jump. */
export function resumeTimer(p: Pick<WishPromise, "targetAt" | "pausedAt" | "startedAt">, nowMs: number): Pick<WishPromise, "startedAt" | "targetAt" | "pausedAt"> {
  if (!p.pausedAt || !p.targetAt) return { startedAt: p.startedAt, targetAt: p.targetAt, pausedAt: null };
  const frozen = Date.parse(p.pausedAt) - nowMs; // negative: time spent paused
  return {
    startedAt: new Date(Date.parse(p.startedAt) - frozen).toISOString(),
    targetAt: new Date(Date.parse(p.targetAt) - frozen).toISOString(),
    pausedAt: null,
  };
}

/**
 * Spoken remaining time, deliberately rough: autistic children are calmed by
 * a stable phrase, not by ticking seconds.
 */
export type RoughTime = { unit: "soon" } | { unit: "minutes"; value: number } | { unit: "hours"; value: number };

export function roughRemaining(ms: number): RoughTime {
  const min = ms / 60_000;
  if (min < 3) return { unit: "soon" };
  if (min < 55) return { unit: "minutes", value: min < 10 ? Math.round(min) : Math.round(min / 5) * 5 };
  const hours = Math.round(min / 30) / 2; // half-hour steps
  return { unit: "hours", value: hours };
}

/** i18n key + vars for what the bear says on tap. */
export type BearLine = { key: string; vars: Record<string, string | number> };

export function bearLineFor(p: WishPromise, nowMs: number, today: string): BearLine {
  const s = promiseState(p, nowMs, today);
  const label = p.label;
  if (s === "paused") return { key: "live:promise.bear.paused", vars: { label } };
  if (s === "due") return { key: "live:promise.bear.due", vars: { label } };
  if (s === "running") {
    const r = roughRemaining(remainingMs(p, nowMs));
    if (p.timeless) return { key: "live:promise.bear.timeless", vars: { label } };
    if (r.unit === "soon") return { key: "live:promise.bear.soon", vars: { label } };
    if (r.unit === "minutes") return { key: "live:promise.bear.minutes", vars: { label, count: r.value } };
    return { key: "live:promise.bear.hours", vars: { label, count: r.value } };
  }
  if (s === "today") return { key: "live:promise.bear.today", vars: { label } };
  const sleeps = p.targetDate ? sleepsUntil(p.targetDate, today) : 0;
  return { key: "live:promise.bear.day", vars: { label, count: sleeps, weekday: p.targetDate ? weekdayOf(p.targetDate) : 0 } };
}

/** The sleep chain from today to the promised day (max. 14 stations). */
export function sleepChain(today: string, targetDate: string): string[] {
  const n = Math.min(14, Math.max(0, sleepsUntil(targetDate, today)));
  return Array.from({ length: n + 1 }, (_, i) => addDays(today, i));
}

/** Day choices offered to the parent: tomorrow … +7. */
export function promiseDayOptions(today: string, count = 7): string[] {
  return Array.from({ length: count }, (_, i) => addDays(today, i + 1));
}

export const TIMER_PRESETS_MIN = [10, 15, 20, 30, 45, 60, 120, 180] as const;
/** Free minutes a parent may type for an hourglass (same day only). */
export const TIMER_CUSTOM_MIN = 1;
export const TIMER_CUSTOM_MAX = 600;

/** Short, stable hourglass status for the card and the big view (same words the bear uses). */
export type TimerBadge = { unit: "due" } | { unit: "paused" } | { unit: "running" } | RoughTime;
export function timerBadge(p: WishPromise, nowMs: number): TimerBadge {
  if (p.pausedAt) return { unit: "paused" };
  const ms = remainingMs(p, nowMs);
  if (ms <= 0) return { unit: "due" };
  if (p.timeless) return { unit: "running" };
  return roughRemaining(ms);
}

/**
 * The child asks again for something already promised → find that promise
 * (by activity, else by label). Instead of a new demand, the talker shares
 * the anticipation and the bear confirms — no new parent message.
 */
export function promiseForWish(list: readonly WishPromise[], wish: { conceptId?: string | null; label: string }, nowMs: number, today: string): WishPromise | null {
  const norm = (s: string) => s.trim().toLowerCase();
  const open = visiblePromises(list, nowMs, today);
  return open.find((p) => wish.conceptId && p.conceptId === wish.conceptId)
    ?? open.find((p) => norm(p.label) === norm(wish.label))
    ?? null;
}

/** Talker sentence for a promised wish ("Ich freue mich auf …"). */
export function anticipationLine(p: WishPromise, nowMs: number, today: string): BearLine {
  const s = promiseState(p, nowMs, today);
  if (p.kind === "timer") return { key: s === "due" ? "live:promise.joy.due" : "live:promise.joy.later", vars: { label: p.label } };
  if (s === "today") return { key: "live:promise.joy.today", vars: { label: p.label } };
  return { key: "live:promise.joy.day", vars: { label: p.label, weekday: p.targetDate ? weekdayOf(p.targetDate) : 0 } };
}

/** A change is announced only while fresh — no late explanation after a reload. */
export const CHANGE_FRESH_MS = 60_000;
export function isFreshChange(p: Pick<WishPromise, "changeKind" | "changedAt">, nowMs: number): boolean {
  if (!p.changeKind || !p.changedAt) return false;
  const age = nowMs - Date.parse(p.changedAt);
  return age >= -5_000 && age <= CHANGE_FRESH_MS;
}

/** Calm bear explanation for a changed promise (always paired with the new when). */
export function changeLineFor(p: WishPromise, nowMs: number, today: string, list: readonly WishPromise[] = []): BearLine | null {
  if (!p.changeKind) return null;
  /* A pause is a calm state, never a "Planänderung": it is only heard on the child's tap. */
  if (p.kind === "pause") return null;
  if (p.changeKind === "cancelled") {
    return p.replacementLabel
      ? gentleNoLine(p, list, today)
      : { key: "live:promise.change.cancelled", vars: { label: p.label } };
  }
  /* Hourglass changes stay timeless: no minute numbers for the child. */
  if (p.kind === "timer") return { key: "live:promise.change.movedTimer", vars: { label: p.label } };
  const next = bearLineFor(p, nowMs, today);
  return { key: "live:promise.change.moved", vars: { label: p.label, nextKey: next.key, ...next.vars } };
}

/**
 * A wish the parent gently declined today with an alternative (TEACCH change).
 * Asking again → the bear repeats the alternative instead of a new parent message.
 */
export function replacedWishToday(list: readonly WishPromise[], wish: { conceptId?: string | null; label: string }, today: string): WishPromise | null {
  const norm = (s: string) => s.trim().toLowerCase();
  const hits = list.filter((p) => p.status === "cancelled" && p.changeKind === "cancelled" && !!p.replacementLabel && !!p.changedAt
    && berlinDay(Date.parse(p.changedAt)) === today
    && ((wish.conceptId && p.conceptId === wish.conceptId) || norm(p.label) === norm(wish.label)));
  return hits.sort((a, b) => Date.parse(b.changedAt!) - Date.parse(a.changedAt!))[0] ?? null;
}

/** Quick picks shown first when offering a gentle alternative. */
export const GENTLE_ALTERNATIVE_FAVOURITES = ["car-ride", "baden", "backen", "kleben-basteln"] as const;

/** Gentle no + its "when": the alternative's own hourglass / day promise from the same chat message. */
export function replacementPromiseFor(p: WishPromise, list: readonly WishPromise[]): WishPromise | null {
  if (!p.replacementLabel) return null;
  const norm = (s: string) => s.trim().toLowerCase();
  return list.find((o) => o.id !== p.id && o.status === "active" && o.messageId != null && o.messageId === p.messageId
    && ((p.replacementConceptId && o.conceptId === p.replacementConceptId) || norm(o.label) === norm(p.replacementLabel!))) ?? null;
}

/** One coherent bear line: "X klappt heute nicht. Aber: Y — next / later with hourglass / on <weekday>". */
export function gentleNoLine(p: WishPromise, list: readonly WishPromise[], today: string): BearLine {
  const vars = { label: p.label, replacement: p.replacementLabel ?? "" };
  const alt = replacementPromiseFor(p, list);
  if (alt?.kind === "timer") return { key: "live:promise.change.replacedTimer", vars };
  if (alt?.kind === "day" && alt.targetDate && alt.targetDate !== today) return { key: "live:promise.change.replacedDay", vars: { ...vars, weekday: weekdayOf(alt.targetDate) } };
  return { key: "live:promise.change.replaced", vars };
}

/** Alternatives this family chose before (newest first, unique) — winners come back to the top. */
export function recentAlternatives(list: readonly WishPromise[], limit = 6): string[] {
  const out: string[] = [];
  const rows = list.filter((p) => p.replacementConceptId && p.changedAt).sort((a, b) => Date.parse(b.changedAt!) - Date.parse(a.changedAt!));
  for (const p of rows) { if (!out.includes(p.replacementConceptId!)) out.push(p.replacementConceptId!); if (out.length >= limit) break; }
  return out;
}

/** The gentle no answering this chat message (cancelled with a replacement), if any. */
export function gentleNoForMessage(list: readonly WishPromise[], messageId: string): WishPromise | null {
  return list.find((p) => p.messageId === messageId && p.status === "cancelled" && p.changeKind === "cancelled" && !!p.replacementLabel) ?? null;
}

/**
 * A promise for today is fulfilled the moment its activity is the child's
 * "now" card — the hourglass must not keep running while the child is
 * already doing it. Only today's timers and today's day promises qualify.
 */
export function promisesFulfilledByNow(
  list: readonly WishPromise[],
  now: { conceptId?: string | null; id?: string | null } | null | undefined,
  today: string,
): WishPromise[] {
  if (!now) return [];
  return list.filter((p) => {
    if (p.status !== "active" || p.kind === "pause") return false;
    const forToday = p.kind === "timer" || p.targetDate === today;
    if (!forToday) return false;
    if (p.plannedItemId && now.id && p.plannedItemId === now.id) return true;
    return !!p.conceptId && p.conceptId === now.conceptId;
  });
}

/* ------------------------------------------------------------------ */
/* "Macht Pause" — a wish that simply cannot happen now (TEACCH):     */
/* no alternative, no date; a calm reason the child can see and hear.  */
/* ------------------------------------------------------------------ */
export const PAUSE_REASONS = ["general", "season", "closed", "distance", "weather", "maintenance", "not_today"] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

/** Reasons that keep joy alive ("Ich freue mich auf …") vs. a plain "macht Pause". */
const JOYFUL_REASONS: readonly PauseReason[] = ["season", "distance"];

export function isPauseActive(p: WishPromise, today: string): boolean {
  return p.kind === "pause" && p.status === "active" && (!p.targetDate || p.targetDate >= today);
}

/** The active pause for a wish (by activity, else by label). */
export function pauseForWish(list: readonly WishPromise[], wish: { conceptId?: string | null; label: string }, today: string): WishPromise | null {
  const norm = (s: string) => s.trim().toLowerCase();
  const open = list.filter((p) => isPauseActive(p, today));
  return open.find((p) => wish.conceptId && p.conceptId === wish.conceptId)
    ?? open.find((p) => norm(p.label) === norm(wish.label))
    ?? null;
}

/** Talker sentence for a paused wish — never "Ich möchte" again. */
export function pauseTalkerLine(p: WishPromise): BearLine {
  const reason = p.pauseReason ?? "not_today";
  return { key: JOYFUL_REASONS.includes(reason) ? "live:promise.pauseJoy.joy" : "live:promise.pauseJoy.rest", vars: { label: p.label } };
}

/** Calm 1–2 sentence bear answer naming the reason. */
export function pauseBearLine(p: WishPromise): BearLine {
  const reason = p.pauseReason ?? "not_today";
  if (reason === "season") {
    const s = p.targetDate ? seasonStartingAfter(p.targetDate) : null;
    if (s) return { key: `live:promise.pauseBear.season_${s}`, vars: { label: p.label } };
  }
  return { key: `live:promise.pauseBear.${reason}`, vars: { label: p.label } };
}

export type Season = "spring" | "summer" | "autumn" | "winter";
export const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];
/** Meteorological season starts (MM-DD). */
const SEASON_START: Record<Season, string> = { spring: "03-01", summer: "06-01", autumn: "09-01", winter: "12-01" };

/** Berlin day before the next start of a season. */
export function untilSeason(season: Season, today: string): string {
  const y = Number(today.slice(0, 4));
  const start = SEASON_START[season];
  return addDays(`${today.slice(5) >= start ? y + 1 : y}-${start}`, -1);
}

/** The season that begins the day after a pause ends (null when not a season start). */
export function seasonStartingAfter(lastDay: string): Season | null {
  const md = addDays(lastDay, 1).slice(5);
  return SEASONS.find((s) => SEASON_START[s] === md) ?? null;
}

/** Berlin day before the next 1 June (summer) — for seasonal pauses. */
export function untilSummer(today: string): string {
  return untilSeason("summer", today);
}

export type PauseDuration = "today" | "week" | "month" | "threeMonths" | Season | "open";
export const PAUSE_DURATIONS: readonly PauseDuration[] = ["today", "week", "month", "threeMonths", "open"];
/** Season chips, shown with "Falsche Jahreszeit". */
export const PAUSE_SEASON_DURATIONS: readonly PauseDuration[] = SEASONS;

/** Last paused day for a chosen duration (null = until the parent lifts it). */
export function pauseUntil(d: PauseDuration, today: string): string | null {
  switch (d) {
    case "today": return today;
    case "week": return addDays(today, 6);
    case "month": return addDays(today, 29);
    case "threeMonths": return addDays(today, 89);
    case "spring": case "summer": case "autumn": case "winter": return untilSeason(d, today);
    case "open": return null;
  }
}

/** Which duration chip reproduces a stored pause end (null when none matches exactly). */
export function pauseDurationFor(targetDate: string | null, today: string, durations: readonly PauseDuration[]): PauseDuration | null {
  return durations.find((d) => pauseUntil(d, today) === targetDate) ?? null;
}

/** Sensible default reason for an activity, from its words (parents can always change it). */
export function suggestPauseReason(label: string): PauseReason {
  const l = label.toLowerCase();
  if (/schnee|snow|schlitten|sled|ski\b|eislauf|strand|meer|beach|sea|freibad|badesee|see\b|lake/.test(l)) return "season";
  if (/urlaub|holiday|vacation|flug|plane|freizeitpark|theme park/.test(l)) return "distance";
  if (/schwimmbad|zoo|bücherei|library|museum|indoor|kino|cinema|laden|shop|pool/.test(l)) return "closed";
  if (/spielplatz|playground|trampolin|fahrrad|bike|wald|forest|garten|garden|park/.test(l)) return "weather";
  return "general";
}

/** Default season for a seasonal activity: snow things wait for winter, the rest for summer. */
export function suggestSeason(label: string): Season {
  return /schnee|snow|schlitten|sled|ski|eislauf|ice skat|weihnacht|christmas/.test(label.toLowerCase()) ? "winter" : "summer";
}
