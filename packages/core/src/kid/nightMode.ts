/**
 * nightMode — when the Kid View shows the night, and what bedtime changes.
 *
 * Pure rules, no clock reads: callers pass `now` (Berlin wall-clock parts)
 * and the family's persisted night state. One place decides so the child
 * device, the parent banner and the settings preview cannot disagree.
 */

export type KidNightState = {
  /** ISO time the night started (bedtime card finished in Kid View). */
  startedAt: string | null;
  /** ISO time a parent released the new day ("Guten Morgen"). */
  releasedAt: string | null;
  /** ISO time a parent paused the running night (child awake); null = sleeping. */
  pausedAt?: string | null;
};

/** Labels that mark the bedtime card when no explicit flag is set. */
const BEDTIME_LABELS = [
  "schlafen im bett",
  "ins bett gehen",
  "schlafengehen",
  "schlafen gehen",
  "zubettgehen",
  "sleep in bed",
  "go to bed",
  "bedtime",
];

/** Bedtime = explicit activity flag, else the well-known bedtime labels. */
export function isBedtimeActivity(input: {
  isBedtime?: boolean | null;
  label?: string | null;
}): boolean {
  if (typeof input.isBedtime === "boolean") return input.isBedtime;
  const label = (input.label ?? "").trim().toLowerCase();
  if (!label) return false;
  return BEDTIME_LABELS.some((needle) => label === needle || label.startsWith(`${needle} `));
}

/**
 * The child is never asked "Wie war es?" after bedtime: in Kid View the
 * bedtime card is logged silently; the parent view still asks as before.
 */
export function shouldAskAfterComplete(input: {
  view: "kid" | "parent";
  isBedtime: boolean;
}): boolean {
  if (input.view === "parent") return true;
  return !input.isBedtime;
}

/** True while the night is running and no parent released the morning. */
export function isNightActive(state: KidNightState | null | undefined): boolean {
  if (!state?.startedAt) return false;
  const started = Date.parse(state.startedAt);
  if (!Number.isFinite(started)) return false;
  if (!state.releasedAt) return true;
  const released = Date.parse(state.releasedAt);
  return !Number.isFinite(released) || released < started;
}

/**
 * Kid View face. The 3 a.m. day rollover never wakes the child: the night
 * stays until a parent releases it, or — only when the family set one —
 * until the latest wake time (`HH:MM`, Berlin) is reached.
 */
export function resolveKidDayView(input: {
  state: KidNightState | null | undefined;
  /** Berlin wall-clock `HH:MM` right now. */
  nowHHMM: string;
  /** Berlin calendar day (`YYYY-MM-DD`) of `now`. */
  todayKey: string;
  /** Berlin calendar day the night started. */
  startedDayKey: string | null;
  latestWake?: string | null;
}): "night" | "day" {
  if (!isNightActive(input.state)) return "day";
  if (isNightPaused(input.state)) return "day";
  const wake = input.latestWake?.trim();
  if (wake && /^\d{2}:\d{2}$/.test(wake) && input.startedDayKey && input.todayKey > input.startedDayKey) {
    if (input.nowHHMM >= wake) return "day";
  }
  return "night";
}

/**
 * Parent Live banner. Before the rollover it is the small "end night mode"
 * form; after 3 a.m. it greets the morning above the new day's first card.
 */
export function parentNightBanner(input: {
  state: KidNightState | null | undefined;
  todayKey: string;
  startedDayKey: string | null;
  /** Berlin `HH:MM` the night started; a night started before noon is a morning night. */
  startedHHMM?: string | null;
}): "none" | "evening" | "morning" {
  if (!isNightActive(input.state)) return "none";
  if (input.startedDayKey && input.todayKey > input.startedDayKey) return "morning";
  // Started after the 03:00 rollover but before noon: the banner must open the
  // day at the top, never hang under tonight's bedtime card at the bottom.
  if (input.startedHHMM && input.startedHHMM < NIGHT_DAYTIME_FROM) return "morning";
  return "evening";
}

/** Before this Berlin time a fresh night start is unusual and needs a confirm. */
export const NIGHT_DAYTIME_FROM = "12:00";
/** True when starting a night now (Berlin `HH:MM`) should be confirmed first. */
export function nightStartNeedsConfirm(nowHHMM: string): boolean {
  return nowHHMM >= "03:00" && nowHHMM < NIGHT_DAYTIME_FROM;
}

/** Built-in Talker sentences the child can always say at night. */
export const NIGHT_TALK_PHRASES = [
  "body.thirsty",
  "body.tired",
  "body.toilet",
  "body.pain",
  "wrong.afraid",
  "people.wantParent",
] as const;

/** "Ich möchte …" wishes available at night (spoken, never change the plan). */
export const NIGHT_TALK_WISHES = ["book", "tv", "ipad", "cuddle", "diaper"] as const;
export type NightTalkWish = (typeof NIGHT_TALK_WISHES)[number];

/**
 * Which talker places the night talker offers: the built-in night defaults,
 * plus every place the family marked "Nachts verfügbar", minus defaults the
 * family switched off. Order: defaults first, then marked places.
 */
export function nightTalkSlotKeys(
  prefs: Record<string, { nightAvailable?: boolean | null } | undefined>,
): string[] {
  const out = (NIGHT_TALK_PHRASES as readonly string[]).filter((k) => prefs[k]?.nightAvailable !== false);
  for (const [key, pref] of Object.entries(prefs)) {
    if (pref?.nightAvailable === true && !out.includes(key)) out.push(key);
  }
  return out;
}

/**
 * While a night is active, the inbox horizon reaches back to the night's start
 * so sentences from before 03:00 stay visible after the parent day rolled over.
 */
export function nightInboxStartMs(state: KidNightState | null | undefined, dayStartMs: number): number {
  if (!isNightActive(state)) return dayStartMs;
  const started = Date.parse(state!.startedAt!);
  return Math.min(dayStartMs, started);
}

/** Night sentences hang under the night banner; the rest stays on the plan. */
export function splitNightMessages<T extends { createdAt: string }>(
  messages: readonly T[],
  state: KidNightState | null | undefined,
): { night: T[]; day: T[] } {
  if (!isNightActive(state)) return { night: [], day: [...messages] };
  const started = Date.parse(state!.startedAt!);
  const night: T[] = [];
  const day: T[] = [];
  for (const m of messages) (Date.parse(m.createdAt) >= started ? night : day).push(m);
  return { night, day };
}

/** Paused = the night still runs (bedtime card stays open) but the child is awake. */
export function isNightPaused(state: KidNightState | null | undefined): boolean {
  if (!isNightActive(state) || !state?.pausedAt) return false;
  const paused = Date.parse(state.pausedAt);
  const started = Date.parse(state.startedAt!);
  return Number.isFinite(paused) && paused >= started;
}

/** Built-in quick actions for a paused night, matched by activity label. */
export const NIGHT_PAUSE_DEFAULT_LABELS = [
  ["auto fahren", "car ride", "drive"],
  ["buch lesen", "read a book", "read book"],
  ["kuscheln", "cuddle", "cuddling"],
] as const;

/**
 * Quick actions in the pause drawer: activities the family added during
 * earlier night pauses come first and push the defaults out; max `limit`.
 */
export function nightPauseQuickActions<T extends { conceptId: string; label: string }>(input: {
  concepts: readonly T[];
  learned: readonly string[];
  limit?: number;
}): T[] {
  const limit = input.limit ?? 3;
  const byId = new Map(input.concepts.map((c) => [c.conceptId, c]));
  const out: T[] = [];
  const push = (c: T | undefined) => {
    if (c && out.length < limit && !out.some((o) => o.conceptId === c.conceptId)) out.push(c);
  };
  for (const id of input.learned) push(byId.get(id));
  for (const names of NIGHT_PAUSE_DEFAULT_LABELS) {
    push(input.concepts.find((c) => (names as readonly string[]).includes(c.label.trim().toLowerCase())));
  }
  return out;
}

/**
 * Quiet night audio: while a night runs (asleep or paused), the bear never
 * announces, tactile sounds stay off, the child's talker keeps speaking at
 * half volume, and a paused night keeps the screen dimmed.
 */
export function nightQuietAudio(input: { nightActive: boolean; paused: boolean; adultMode: boolean; voiceEnabled: boolean }): {
  bearSilent: boolean; tactileMuted: boolean; speechCap: number; dimmed: boolean;
} {
  const night = input.nightActive;
  return {
    bearSilent: input.adultMode || night,
    tactileMuted: input.adultMode || night || !input.voiceEnabled,
    speechCap: night ? 0.5 : 1,
    dimmed: night && input.paused,
  };
}

/** Child-voice triggers (talker, child tap) pass a silent bear; everything else is the bear. */
export function nightAllowsTrigger(bearSilent: boolean, trigger: string): boolean {
  return !bearSilent || trigger === "talker" || trigger === "childTap";
}
