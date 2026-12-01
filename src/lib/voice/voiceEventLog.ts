/**
 * voiceEventLog — records every spoken line (or why it stayed silent) and
 * ships it in small batches to the shared 48 h voice timeline.
 * Never awaited by playback: sound must not wait for the log.
 */
import { recordVoiceEventsFn } from "@/lib/voice/voiceEvents.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getElijaDeviceSession } from "@/lib/elijaSession";
import { rememberId } from "../../../packages/core/src/voice/voiceLogNoise";

export type VoiceEventOutcome = "queued" | "played" | "muted" | "skipped" | "failed" | "interrupted";

export type VoiceEvent = {
  kind: string;
  source?: string | null;
  trigger?: string | null;
  itemId?: string | null;
  text?: string | null;
  outcome: VoiceEventOutcome;
  reason?: string | null;
  /** Who speaks: plan, child, parent, preview. */
  origin?: string | null;
  /** Device ids that should hear it; empty = this device only. */
  targets?: string[] | null;
};

const DEVICE_KEY = "elija.voice.deviceId";
const UUID = /^[0-9a-f-]{36}$/i;
const PENDING_KEY = "elija.voice.pendingEvents";
let buffer: Array<Record<string, unknown>> = [];
let restored = false;

function persist() {
  try { window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(buffer.slice(-300))); } catch { /* ignore */ }
}
function restore() {
  if (restored) return;
  restored = true;
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (raw) buffer = [...(JSON.parse(raw) as typeof buffer), ...buffer].slice(-300);
  } catch { /* ignore */ }
  const now = () => void flush();
  window.addEventListener("pagehide", now);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") now(); });
}
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function deviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "unknown";
  }
}

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const kind = iPad ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : "Computer";
  const browser = /CriOS|Chrome/.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "";
  const pwa = window.matchMedia?.("(display-mode: standalone)").matches ? " · App" : "";
  return `${kind}${browser ? ` · ${browser}` : ""}${pwa} · ${deviceId().slice(0, 4)}`;
}

function currentView(): "kid" | "parent" {
  return document.documentElement.classList.contains("kid-parent-hidden") || location.pathname.startsWith("/kid")
    ? "kid"
    : "parent";
}

let flushing = false;
async function flush() {
  flushTimer = null;
  if (flushing || !buffer.length) return;
  flushing = true;
  // Keep events in the buffer until the server confirmed them; the server
  // ignores repeats by client event id, so a retry never doubles a row.
  const events = buffer.slice(0, 100);
  try {
    const accessToken = await getFreshAccessToken().catch(() => null);
    const deviceToken = accessToken ? null : getElijaDeviceSession()?.deviceToken ?? null;
    if (accessToken || deviceToken) {
      await recordVoiceEventsFn({ data: { accessToken, deviceToken, events: events as never } });
      const sent = new Set(events.map((e) => e.clientEventId));
      buffer = buffer.filter((e) => !sent.has(e.clientEventId));
      persist();
    }
  } catch {
    /* best-effort: debugging must never break sound */
  } finally {
    flushing = false;
  }
  if (buffer.length) schedule();
}

function schedule() {
  if (!flushTimer) flushTimer = setTimeout(() => void flush(), 2_500);
}

export function recordVoiceEvent(event: VoiceEvent) {
  if (typeof window === "undefined") return;
  restore();
  const cut = (s: string | null | undefined, n: number) => (s ? s.slice(0, n) : null);
  buffer.push({
    deviceId: deviceId(),
    deviceLabel: deviceLabel(),
    view: currentView(),
    kind: event.kind.slice(0, 40),
    source: cut(event.source, 40),
    trigger: cut(event.trigger, 40),
    itemId: event.itemId && UUID.test(event.itemId) ? event.itemId : null,
    text: cut(event.text, 400),
    outcome: event.outcome,
    reason: cut(event.reason, 200),
    origin: cut(event.origin, 40),
    targets: event.targets?.length ? event.targets.slice(0, 10).map((d) => d.slice(0, 80)) : null,
    clientEventId: crypto.randomUUID(),
    occurredAt: new Date().toISOString(),
  });
  if (buffer.length > 300) buffer = buffer.slice(-300);
  persist();
  schedule();
}

export function thisVoiceDeviceId(): string {
  return typeof window === "undefined" ? "" : deviceId();
}

const LOGGED_KEY = "elija.voice.loggedTalker";
/** Was this talker message already logged on this device? */
export function talkerAlreadyLogged(messageId: string): boolean {
  try { return (JSON.parse(window.localStorage.getItem(LOGGED_KEY) ?? "[]") as string[]).includes(messageId); } catch { return false; }
}
export function markTalkerLogged(messageId: string) {
  try {
    const list = JSON.parse(window.localStorage.getItem(LOGGED_KEY) ?? "[]") as string[];
    window.localStorage.setItem(LOGGED_KEY, JSON.stringify(rememberId(list, messageId)));
  } catch { /* ignore */ }
}
