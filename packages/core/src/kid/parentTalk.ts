/**
 * parentTalk — what a parent sends to the Kid View from the Live drawer.
 *
 * Messages ride on `agent_notifications` (same table, realtime channel and
 * day protocol as the child's sentences) with `metadata.source = parent_talker`.
 * Everything here is pure: delivery windows, play-once rules and the bear's
 * wheel of sentences built from the closed utterance kit.
 */
import { buildTapUtterances, relationFor, type VoiceLocale } from "../voice/utterance";
import {
  bearLineFor,
  isPauseActive,
  pauseBearLine,
  visiblePromises,
  type BearLine,
  type WishPromise,
  type WishPromiseKind,
} from "./wishPromise";

export const PARENT_TALK_SOURCE = "parent_talker";
export const PARENT_AUDIO_MAX_MS = 10_000;
/** A message nobody played within this window is "missed", never played late. */
export const PARENT_TALK_DELIVERY_WINDOW_MS = 2 * 60_000;

export type ParentTalkKind = "bear" | "audio";
export type ParentTalkStatus = "queued" | "needs_tap" | "played" | "missed" | "not_found";

export type ParentTalkMeta = {
  source?: string | null;
  kind?: string | null;
  played_at?: string | null;
  needs_tap_at?: string | null;
  needs_tap_reason?: string | null;
  audio_path?: string | null;
  /** Public demo: never played on the kid device, shown as played to the parent. */
  demo_silent?: boolean | null;
};

export function isParentTalk(meta: { source?: string | null } | null | undefined): boolean {
  return (meta?.source ?? null) === PARENT_TALK_SOURCE;
}

export function parentTalkStatus(
  createdAt: string,
  meta: ParentTalkMeta | null | undefined,
  nowMs: number,
): ParentTalkStatus {
  if (meta?.played_at) return "played";
  const age = nowMs - Date.parse(createdAt);
  if (meta?.demo_silent) return Number.isFinite(age) && age < DEMO_SILENT_PLAY_MS ? "queued" : "played";
  if (!Number.isFinite(age) || age > PARENT_TALK_DELIVERY_WINDOW_MS) return "missed";
  if (meta?.needs_tap_reason === "unavailable") return "not_found";
  if (meta?.needs_tap_at) return "needs_tap";
  return "queued";
}

/** Public demo: short "waiting" before the parent sees success. */
export const DEMO_SILENT_PLAY_MS = 1500;

export function isDemoSilent(meta: ParentTalkMeta | null | undefined): boolean {
  return meta?.demo_silent === true;
}

/** Kid device in the public demo: react once to fresh messages (banner / bear voice). */
export function shouldKidHandleDemoSilent(
  row: { id: string; createdAt: string; metadata?: ParentTalkMeta | null },
  nowMs: number,
  alreadyPlayed: ReadonlySet<string>,
): boolean {
  if (!isParentTalk(row.metadata) || !isDemoSilent(row.metadata)) return false;
  if (alreadyPlayed.has(row.id)) return false;
  const age = nowMs - Date.parse(row.createdAt);
  return Number.isFinite(age) && age >= 0 && age <= PARENT_TALK_DELIVERY_WINDOW_MS;
}

/** Kid device: play only fresh, unplayed messages, and each id only once. */
export function shouldKidPlay(
  row: { id: string; createdAt: string; metadata?: ParentTalkMeta | null },
  nowMs: number,
  alreadyPlayed: ReadonlySet<string>,
): boolean {
  if (!isParentTalk(row.metadata)) return false;
  if (alreadyPlayed.has(row.id)) return false;
  const status = parentTalkStatus(row.createdAt, row.metadata, nowMs);
  return status === "queued" || status === "needs_tap";
}

export type ParentTalkTapSettings = { bearRequiresTap?: boolean | null; audioRequiresTap?: boolean | null };

/** Default is direct playback for both kinds; "tap" only when the family chose it. */
export function parentTalkDeliveryMode(
  kind: string | null | undefined,
  settings: ParentTalkTapSettings | null | undefined,
): "direct" | "tap" {
  const requires = kind === "audio" ? settings?.audioRequiresTap : settings?.bearRequiresTap;
  return requires === true ? "tap" : "direct";
}

/** Why a message was not heard right away — stored with the "needs tap" ack. */
export type ParentTalkWaitReason = "blocked" | "failed" | "unavailable" | "tap_mode";

/**
 * A rejected `audio.play()`: only `NotAllowedError` means "the device refused
 * sound without a touch". Everything else is a loading/decoding failure and
 * must never be reported as "waiting for a tap".
 */
export function classifyPlayFailure(errorName: string | null | undefined): "blocked" | "failed" {
  return errorName === "NotAllowedError" ? "blocked" : "failed";
}

/**
 * Must the shared speaker be unlocked again on the next touch?
 * Safari re-locks sound after the page was hidden (tab switch, screen lock)
 * or when the audio session got interrupted.
 */
export function needsMediaReunlock(input: {
  unlocked: boolean;
  pageHidden: boolean;
  contextState?: string | null;
}): boolean {
  if (!input.unlocked || input.pageHidden) return true;
  return input.contextState === "suspended" || input.contextState === "interrupted";
}

export type BearWheelOption = {
  key: string;
  text: string;
  activeLabel: string | null;
  targetLabel: string | null;
  targetIndex: number;
  promiseKind?: WishPromiseKind;
  promiseLabel?: string;
};

/**
 * The bear's options: "Jetzt X." first, then "Jetzt X. Danach Y." for the
 * following cards — exactly what a tap on that card in the Kid View says.
 */
export function bearWheelOptions(
  activeLabel: string | null | undefined,
  upcomingLabels: readonly string[],
  locale: VoiceLocale,
  max = 4,
): BearWheelOption[] {
  const active = activeLabel?.trim();
  if (!active) return [];
  const out: BearWheelOption[] = [];
  const now = buildTapUtterances({ activeLabel: active, relation: "now" }, locale);
  if (now.length) {
    out.push({ key: "now", text: now.map((u) => u.text).join(" "), activeLabel: active, targetLabel: null, targetIndex: 0 });
  }
  upcomingLabels.slice(0, max).forEach((label, index) => {
    const targetIndex = index + 1;
    const lines = buildTapUtterances(
      { activeLabel: active, targetLabel: label, relation: relationFor(0, targetIndex) },
      locale,
    );
    if (lines.length > 1) {
      out.push({ key: `t${targetIndex}:${label}`, text: lines.map((u) => u.text).join(" "), activeLabel: active, targetLabel: label, targetIndex });
    }
  });
  return out;
}

/**
 * Active promises (timers, promised days, active pauses) as extra bear
 * announcements for the Speak wheel. Appended after standard plan options so
 * standard announcements always remain available.
 */
export function bearPromiseWheelOptions(
  promises: readonly WishPromise[],
  nowMs: number,
  today: string,
  formatLine: (line: BearLine) => string,
): BearWheelOption[] {
  const activeTimersAndDays = visiblePromises(promises, nowMs, today);
  const activePauses = promises.filter((p) => isPauseActive(p, today));
  const out: BearWheelOption[] = [];
  for (const p of activeTimersAndDays) {
    const text = formatLine(bearLineFor(p, nowMs, today)).trim();
    if (!text) continue;
    out.push({ key: `promise:${p.id}`, text, activeLabel: null, targetLabel: null, targetIndex: 0, promiseKind: p.kind, promiseLabel: p.label });
  }
  for (const p of activePauses) {
    const text = formatLine(pauseBearLine(p)).trim();
    if (!text) continue;
    out.push({ key: `promise:${p.id}`, text, activeLabel: null, targetLabel: null, targetIndex: 0, promiseKind: "pause", promiseLabel: p.label });
  }
  return out;
}

/* ── Voice messages: format, retention, favourites ─────────────────────── */

/** Unpinned voice messages are deleted automatically after this many days. */
export const PARENT_AUDIO_RETENTION_DAYS = 30;
export const PARENT_AUDIO_TITLE_MAX = 60;
const DAY_MS = 24 * 60 * 60_000;

/** Only real audio recordings are stored (iOS mp4/aac, Chrome webm, Firefox ogg). */
export function isAllowedParentAudioMime(mime: string | null | undefined): boolean {
  const base = (mime ?? "").split(";")[0]!.trim().toLowerCase();
  return ["audio/mp4", "audio/aac", "audio/x-m4a", "audio/m4a", "audio/webm", "audio/ogg"].includes(base);
}

export type ParentAudioMeta = {
  favorite_title?: string | null;
  retention_from?: string | null;
  audio_expired?: boolean | null;
};

/** A favourite needs a non-empty title; returns the cleaned title or null. */
export function normalizeFavoriteTitle(title: string | null | undefined): string | null {
  const clean = (title ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.slice(0, PARENT_AUDIO_TITLE_MAX);
}

/**
 * Whole days until automatic deletion, counted per Berlin-agnostic 24 h from
 * the message (or from the moment its favourite pin was removed).
 * `null` = pinned favourite, never deleted. `0` = deleted within today.
 */
export function parentAudioDaysLeft(createdAt: string, meta: ParentAudioMeta | null | undefined, nowMs: number): number | null {
  if (meta?.favorite_title) return null;
  const from = Date.parse(meta?.retention_from ?? createdAt);
  if (!Number.isFinite(from)) return 0;
  const left = from + PARENT_AUDIO_RETENTION_DAYS * DAY_MS - nowMs;
  return Math.max(0, Math.floor(left / DAY_MS));
}

export function isParentAudioDue(createdAt: string, meta: ParentAudioMeta | null | undefined, nowMs: number): boolean {
  if (meta?.favorite_title || meta?.audio_expired) return false;
  const from = Date.parse(meta?.retention_from ?? createdAt);
  return !Number.isFinite(from) || nowMs >= from + PARENT_AUDIO_RETENTION_DAYS * DAY_MS;
}

/**
 * The bear announcement as the separate stored clips a card tap plays:
 * "Jetzt X." then "Danach Y." / "Später Y.". Never one combined clip.
 * Without labels the body is split at sentence ends.
 */
export function parentBearUtterances(
  body: string,
  meta: Record<string, unknown> | null | undefined,
  locale: VoiceLocale,
): string[] {
  const a = meta?.["active_label"], tl = meta?.["target_label"], ti = meta?.["target_index"];
  const active = typeof a === "string" ? a.trim() : "";
  if (active) {
    const target = typeof tl === "string" ? tl : null;
    const index = typeof ti === "number" ? ti : 0;
    const lines = buildTapUtterances(
      { activeLabel: active, targetLabel: target, relation: target ? relationFor(0, index) : "now" },
      locale,
    ).map((u) => u.text);
    if (lines.length) return lines;
  }
  return (body.match(/[^.!?]+[.!?]+/g) ?? [body]).map((s) => s.trim()).filter(Boolean);
}
