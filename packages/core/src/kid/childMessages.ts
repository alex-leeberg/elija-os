/**
 * childMessages — the parent-side inbox for what the child just said.
 *
 * It used to be a 60-minute window, back when every sentence was shown in one
 * floating pill above the day. In the protocol view a sentence belongs to the
 * ROW it is about and is part of the day's record, so nothing expires on its
 * own any more:
 *
 *   - only rows written by the kid talker count,
 *   - only rows nobody dismissed yet,
 *   - the day boundary (not a clock) is the only limit, and the caller decides
 *     which day it loads.
 *
 * Everything here is pure so it can be tested without a database, a socket, or
 * a rendered drawer.
 */
/**
 * Kept as the caller-side LOAD horizon (how far back the inbox fetches), not as
 * an expiry: a message inside the loaded window never disappears by itself.
 */
import { talkDynamicSentence } from "../talk/talkDynamic";
import { isParentTalk, parentTalkStatus, PARENT_TALK_SOURCE, type ParentTalkStatus } from "./parentTalk";

export const KID_MESSAGE_WINDOW_MINUTES = 60;

/** Marker written into `agent_notifications.metadata.source`. */
export const KID_MESSAGE_SOURCE = "kid_talker";

export type KidMessageKind =
  | "refuse"
  | "want"
  | "pause"
  | "continue"
  | "help"
  | "delay"
  | "flow"
  | "other";

/** Kinds the parent row labels explicitly; everything else reads as a sentence. */
const LABELLED_MESSAGE_KINDS = new Set<string>([
  "refuse",
  "want",
  "pause",
  "continue",
  "help",
  "delay",
  "flow",
]);
export type KidMessageUrgency = "normal" | "important" | "urgent";

export type KidMessageRow = {
  id: string;
  body: string;
  createdAt: string;
  acknowledgedAt?: string | null;
  metadata?: {
    source?: string | null;
    kind?: string | null;
    label?: string | null;
    /** Canonical anchor: the planned item this sentence belongs to. */
    planned_day_item_id?: string | null;
    /** True when the sentence was spoken WHILE that card was open. */
    spoken_during_activity?: boolean | null;
    /** Set on a veto episode: the row the child chose instead. */
    replacement_item_id?: string | null;
    /** Set on the wish message: the row that was vetoed. */
    vetoed_item_id?: string | null;
    /** Groups refusal + wish of one veto episode. */
    episode_id?: string | null;
    phrase_id?: string | null;
    area?: string | null;
    talk_urgency?: KidMessageUrgency | null;
    energy_hint?: { delta?: number; reasonKey?: string } | null;
    /** Signed points this sentence booked on the energy account. */
    energy_booked_points?: number | null;
    energy_booked_at?: string | null;
    /** Set when a parent took the booking back. */
    energy_undone_at?: string | null;
    /** Day-log entry a parent logged from this chat message (food/drink). */
    logged_food_entry_id?: string | null;
    /** "cooldown" | "hourly" — the sentence spoke but booked nothing. */
    energy_throttled_reason?: string | null;
    /** Parent talker rows: who sent it and how it was delivered. */
    sender_name?: string | null;
    sender_avatar_url?: string | null;
    played_at?: string | null;
    needs_tap_at?: string | null;
    audio_path?: string | null;
    audio_duration_ms?: number | null;
    /** Kid talker rows: the clip the Kid View played. */
    voice_clip_key?: string | null;
    voice_clip_keys?: string[] | null;
    /** Promise chat rows: the wish promise this sentence is about. */
    promise_id?: string | null;
  } | null;
};

export type KidMessage = {
  id: string;
  kind: KidMessageKind;
  /** The spoken sentence, without the typographic quotes of the DB row. */
  sentence: string;
  /** The activity the child spoke about, when the server recorded it. */
  label: string | null;
  /** Canonical anchor — preferred over `label` for placing the bubble. */
  plannedDayItemId: string | null;
  /** Spoken while the anchored card was open ⇒ reads below that card. */
  spokenDuringActivity: boolean;
  replacementItemId: string | null;
  vetoedItemId: string | null;
  episodeId: string | null;
  phraseId: string | null;
  area: string | null;
  urgency: KidMessageUrgency;
  energyHint: { delta: -1 | 1; reasonKey: string } | null;
  /** Signed points actually booked and still active, or null. */
  energyBooked: number | null;
  /** True once a parent took the booking back. */
  energyUndone: boolean;
  /** Day-log entry logged from this message, or null. */
  loggedFoodEntryId: string | null;
  /** Reason the booking was held back (wild tapping guard), or null. */
  energyThrottled: string | null;
  createdAt: string;
  ageMinutes: number;
  /** Who speaks: the child (talker), or a parent via bear/voice message. */
  sender: "child" | "bear" | "parent";
  senderName: string | null;
  senderAvatarUrl: string | null;
  /** Parent messages only: delivery state on the Kid View devices. */
  delivery: ParentTalkStatus | null;
  audioDurationMs: number | null;
  /** True when the child's sentence carries a playable clip. */
  hasVoice: boolean;
  /** Set on the joy sentence / bear answer of a promised wish. */
  promiseId: string | null;
};

/** `„Ich möchte nicht Auto fahren.“` → `Ich möchte nicht Auto fahren.` */
export function stripQuotes(body: string): string {
  return body
    .replace(/^[„"“'»]+/, "")
    .replace(/[“"”'«]+$/, "")
    .trim();
}

export function classifyKidMessage(kind: string | null | undefined): KidMessageKind {
  return typeof kind === "string" && LABELLED_MESSAGE_KINDS.has(kind)
    ? (kind as KidMessageKind)
    : "other";
}

function senderOf(row: KidMessageRow): KidMessage["sender"] {
  if (!isParentTalk(row.metadata)) return "child";
  return row.metadata?.kind === "audio" ? "parent" : "bear";
}

/** Narrow an optional metadata id to a non-empty string. */
function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function ageMinutes(createdAt: string, nowMs: number): number {
  const then = Date.parse(createdAt);
  if (Number.isNaN(then)) return Number.POSITIVE_INFINITY;
  return (nowMs - then) / 60_000;
}

function urgency(value: unknown): KidMessageUrgency {
  return value === "urgent" || value === "important" ? value : "normal";
}

function energyHint(value: unknown): KidMessage["energyHint"] {
  if (!value || typeof value !== "object") return null;
  const hint = value as { delta?: unknown; reasonKey?: unknown };
  if ((hint.delta !== -1 && hint.delta !== 1) || typeof hint.reasonKey !== "string") return null;
  return { delta: hint.delta, reasonKey: hint.reasonKey };
}

/**
 * The messages a parent should see right now — newest first.
 */
export function activeKidMessages(
  rows: readonly KidMessageRow[],
  now: Date | string | number = Date.now(),
  /** History reads the finished day: dismissed sentences stay part of the record. */
  options: { includeDismissed?: boolean } = {},
): KidMessage[] {
  const nowMs = typeof now === "number" ? now : new Date(now).getTime();

  return (
    rows
      .filter((row) => {
        const source = row.metadata?.source ?? null;
        return source === KID_MESSAGE_SOURCE || source === PARENT_TALK_SOURCE;
      })
      .filter((row) => options.includeDismissed === true || !row.acknowledgedAt)
      .map((row) => ({
        id: row.id,
        kind: classifyKidMessage(row.metadata?.kind),
        sentence: foodSentence(stripQuotes(row.body ?? ""), row.metadata),
        label: typeof row.metadata?.label === "string" ? row.metadata.label : null,
        plannedDayItemId: str(row.metadata?.planned_day_item_id),
        spokenDuringActivity: row.metadata?.spoken_during_activity === true,
        replacementItemId: str(row.metadata?.replacement_item_id),
        vetoedItemId: str(row.metadata?.vetoed_item_id),
        episodeId: str(row.metadata?.episode_id),
        phraseId: str(row.metadata?.phrase_id),
        hasVoice: str(row.metadata?.voice_clip_key) !== null || Boolean(row.metadata?.voice_clip_keys?.length),
        promiseId: str(row.metadata?.promise_id),
        area: str(row.metadata?.area),
        urgency: urgency(row.metadata?.talk_urgency),
        energyHint: energyHint(row.metadata?.energy_hint),
        energyBooked:
          typeof row.metadata?.energy_booked_points === "number" &&
          row.metadata.energy_booked_points !== 0 &&
          !row.metadata?.energy_undone_at
            ? row.metadata.energy_booked_points
            : null,
        energyUndone: !!row.metadata?.energy_undone_at,
        loggedFoodEntryId: str(row.metadata?.logged_food_entry_id),
        energyThrottled: str(row.metadata?.energy_throttled_reason),
        createdAt: row.createdAt,
        ageMinutes: ageMinutes(row.createdAt, nowMs),
        sender: senderOf(row),
        senderName: str(row.metadata?.sender_name),
        senderAvatarUrl: str(row.metadata?.sender_avatar_url),
        delivery: isParentTalk(row.metadata) ? parentTalkStatus(row.createdAt, row.metadata, nowMs) : null,
        audioDurationMs:
          typeof row.metadata?.audio_duration_ms === "number" ? row.metadata.audio_duration_ms : null,
      }))
      // No age cut-off: a sentence of today's protocol stays until a parent
      // dismisses it. Only rows dated in the future are ignored (clock skew).
      .filter((msg) => msg.ageMinutes >= 0)

      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  );
}

/** Number shown on the pill; 0 hides the pill entirely. */
export function kidMessageCount(
  rows: readonly KidMessageRow[],
  now: Date | string | number = Date.now(),
): number {
  return activeKidMessages(rows, now).length;
}

/**
 * Drop every row spoken BEFORE the displayed Elija day started (03:00 Berlin).
 *
 * The server already loads with this horizon, but the parent's screen must not
 * wait for the refetch: at 03:00, or the moment a parent pulls tomorrow
 * forward, the old day's sentences have to leave the list immediately.
 *
 * `dayStartMs <= 0` means "horizon unknown yet" and keeps the rows untouched.
 */
export function kidMessagesSinceDayStart(
  rows: readonly KidMessageRow[],
  dayStartMs: number,
): KidMessageRow[] {
  if (!Number.isFinite(dayStartMs) || dayStartMs <= 0) return [...rows];
  return rows.filter((row) => {
    const at = Date.parse(row.createdAt);
    return Number.isNaN(at) ? false : at >= dayStartMs;
  });
}

/** Night/talker food tiles stored only the wording ("Wasser trinken"); show it as the wish it is. */
export function foodSentence(body: string, metadata: { phrase_id?: unknown; area?: unknown } | null | undefined): string {
  const phrase = typeof metadata?.phrase_id === "string" ? metadata.phrase_id : "";
  const isFood = metadata?.area === "food" || phrase.startsWith("talk.food.");
  if (!isFood || !body || /^(ich|i)\b/i.test(body.trim())) return body;
  return talkDynamicSentence("food", body, "de");
}
