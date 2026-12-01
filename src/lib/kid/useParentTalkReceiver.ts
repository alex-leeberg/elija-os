/**
 * useParentTalkReceiver — the Kid View side of the parent talker.
 *
 * Listens on the family's `agent_notifications` channel (the same table the
 * child's sentences use), plays every fresh parent message exactly once per
 * device and reports back honestly: played, or "needs a tap" with the reason
 * (device refused sound, recording not loadable, bear line missing, or the
 * family chose "tap first").
 *
 * Every message is resolved to a playable URL BEFORE any tap, so a tap can
 * start it synchronously — Safari drops the gesture permission across awaits.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import {
  parentBearUtterances,
  parentTalkDeliveryMode,
  shouldKidPlay,
  isDemoSilent,
  shouldKidHandleDemoSilent,
  type ParentTalkMeta,
  type ParentTalkTapSettings,
  type ParentTalkWaitReason,
} from "@elija-os/core/kid/parentTalk";
import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { enqueueElijaSpeech, playElijaDeviceVoice } from "@/lib/audio/elijaAudio";
import { resolvePromiseLineUrl } from "@/lib/voice/promiseLineUrl";

const deviceOwner = {};
import {
  ackParentTalkFn,
  getParentAudioUrlFn,
  listPendingParentTalkFn,
} from "@/lib/kid/parentTalk.functions";

type Row = { id: string; body: string; createdAt: string; metadata: (ParentTalkMeta & Record<string, unknown>) | null };

type PlayResult = "played" | "blocked" | "failed";

type Voice = {
  prime: () => void;
  playParentUrl: (url: string | readonly string[], opts?: { onEnd?: () => void; text?: string; kind?: "bear" | "audio" }) => Promise<PlayResult>;
  resolveParentBear: (text: string) => Promise<string | null>;
  ensureLabels?: (labels: string[]) => Promise<unknown> | unknown;
};

export type PendingParentMessage = { id: string; kind: "bear" | "audio"; senderName: string | null; senderAvatarUrl: string | null; demoNotice?: boolean; text?: string };

type Waiting = { row: Row; url: string | string[] | null; message: PendingParentMessage };

const PLAYED_KEY = "elija.parentTalk.played";

function readPlayed(): Set<string> {
  try {
    return new Set(JSON.parse(window.sessionStorage.getItem(PLAYED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function useParentTalkReceiver(
  familyId: string | null,
  voice: Voice,
  tapSettings?: ParentTalkTapSettings | null,
  /** Pro mode: messages wait (unplayed) and are caught up afterwards. */
  suppressed = false,
) {
  const suppressedRef = useRef(suppressed);
  suppressedRef.current = suppressed;
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith("en") ? "en" : "de";
  const tapRef = useRef(tapSettings);
  tapRef.current = tapSettings;
  const ack = useServerFn(ackParentTalkFn);
  const audioUrl = useServerFn(getParentAudioUrlFn);
  const listPending = useServerFn(listPendingParentTalkFn);
  const instanceId = useId();
  const played = useRef<Set<string>>(new Set());
  const missingRef = useRef<Map<string, { missing: string[]; found: string[] }>>(new Map());
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const [speaking, setSpeaking] = useState<PendingParentMessage | null>(null);
  const speakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Shows the "speaking" banner until the last clip ends (60 s safety net). */
  const playWithBanner = useCallback((url: string | string[], message: PendingParentMessage) => {
    if (speakTimer.current) clearTimeout(speakTimer.current);
    setSpeaking(message);
    const clear = () => {
      if (speakTimer.current) clearTimeout(speakTimer.current);
      speakTimer.current = null;
      setSpeaking((cur) => (cur?.id === message.id ? null : cur));
    };
    speakTimer.current = setTimeout(clear, 60_000);
    return voiceRef.current.playParentUrl(url, { onEnd: clear, kind: message.kind, text: message.text });
  }, []);
  const [waiting, setWaitingState] = useState<Waiting | null>(null);
  const waitingRef = useRef<Waiting | null>(null);
  const setWaiting = useCallback((next: Waiting | null) => {
    waitingRef.current = next;
    setWaitingState(next);
  }, []);

  useEffect(() => {
    played.current = readPlayed();
  }, []);

  const remember = (id: string) => {
    played.current.add(id);
    try {
      window.sessionStorage.setItem(PLAYED_KEY, JSON.stringify([...played.current].slice(-50)));
    } catch {
      /* private mode */
    }
  };

  /** Network/cache work happens here, never inside the tap handler. */
  const resolveUrl = useCallback(
    async (row: Row): Promise<string | string[] | null> => {
      const meta = row.metadata ?? {};
      if (meta.kind === "audio") {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return null;
        const res = await audioUrl({ data: { accessToken, messageId: row.id } }).catch(() => null);
        return res?.url ?? null;
      }
      // Same separate clips a card tap plays; never produce new ones here.
      const parts = parentBearUtterances(row.body, meta, locale);
      const isPromise = Boolean(meta["promise_kind"]);
      const found: string[] = [];
      const missing: string[] = [];
      for (const part of parts) {
        let url = await voiceRef.current.resolveParentBear(part);
        if (!url && isPromise) {
          url = await resolvePromiseLineUrl(part, "bear", locale);
        }
        if (url) found.push(url);
        else missing.push(part);
      }
      if (missing.length) {
        console.warn("[parent-talk] bear clip missing", { id: row.id, missing });
        missingRef.current.set(row.id, { missing, found: parts.filter((p) => !missing.includes(p)) });
        return null;
      }
      return found;
    },
    [audioUrl, locale],
  );

  const report = useCallback(
    async (id: string, outcome: "played" | "needs_tap", reason?: ParentTalkWaitReason) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      await ack({
        data: {
          accessToken,
          messageId: id,
          outcome,
          reason: reason ?? null,
          device: navigator.userAgent.slice(0, 120),
          missingParts: missingRef.current.get(id)?.missing ?? null,
          foundParts: missingRef.current.get(id)?.found ?? null,
        },
      }).catch(() => null);
    },
    [ack],
  );

  const handle = useCallback(
    async (row: Row) => {
      if (suppressedRef.current) return;
      if (isDemoSilent(row.metadata)) {
        // Public demo: voice recordings are never played here; the bear may
        // still speak its fixed sentences. Nothing is reported back.
        if (!shouldKidHandleDemoSilent(row, Date.now(), played.current)) return;
        remember(row.id);
        const meta = row.metadata ?? {};
        const message: PendingParentMessage = {
          id: row.id,
          kind: meta.kind === "audio" ? "audio" : "bear",
          senderName: typeof meta["sender_name"] === "string" ? (meta["sender_name"] as string) : null,
          senderAvatarUrl: typeof meta["sender_avatar_url"] === "string" ? (meta["sender_avatar_url"] as string) : null,
          demoNotice: meta.kind === "audio",
          text: row.body,
        };
        if (message.demoNotice) {
          if (speakTimer.current) clearTimeout(speakTimer.current);
          setSpeaking(message);
          speakTimer.current = setTimeout(() => setSpeaking((cur) => (cur?.id === message.id ? null : cur)), 6000);
          return;
        }
        const url = await resolveUrl(row);
        if (url) void playWithBanner(url, message).catch(() => undefined);
        return;
      }
      if (!shouldKidPlay(row, Date.now(), played.current)) return;
      remember(row.id);
      const url = await resolveUrl(row);
      const mode = parentTalkDeliveryMode(row.metadata?.kind, tapRef.current);
      const meta = row.metadata ?? {};
      const message: PendingParentMessage = {
        id: row.id,
        kind: meta.kind === "audio" ? "audio" : "bear",
        senderName: typeof meta["sender_name"] === "string" ? (meta["sender_name"] as string) : null,
        senderAvatarUrl: typeof meta["sender_avatar_url"] === "string" ? (meta["sender_avatar_url"] as string) : null,
        text: row.body,
      };
      let reason: ParentTalkWaitReason;
      if (mode === "tap") reason = "tap_mode";
      else if (!url) reason = "unavailable";
      else {
        const result = await playWithBanner(url, message);
        if (result === "played") {
          void report(row.id, "played");
          return;
        }
        reason = result;
      }
      // Bear line not recorded yet: the device voice reads it instead of silence.
      if (reason === "unavailable" && message.kind === "bear" && row.body && typeof window !== "undefined" && "speechSynthesis" in window) {
        const text = parentBearUtterances(row.body, row.metadata ?? {}, locale).join(" ") || row.body;
        void enqueueElijaSpeech({
          owner: deviceOwner, sender: "parent", kind: "parent_audio", allowed: () => "allowed",
          event: { kind: "bear", source: "parent", trigger: "device_voice", text, itemId: null },
          play: (signal) => playElijaDeviceVoice(signal, text, locale === "de" ? "de-DE" : "en"),
        }).then((outcome) => void report(row.id, outcome === "played" ? "played" : "needs_tap", outcome === "played" ? undefined : reason));
        return;
      }
      // Nothing to play: a tap would not help, so no banner — just report it.
      if (reason === "unavailable") {
        void report(row.id, "needs_tap", reason);
        return;
      }
      setWaiting({
        row,
        url,
        message,
      });
      void report(row.id, "needs_tap", reason);
    },
    [locale, playWithBanner, report, resolveUrl, setWaiting],
  );

  /**
   * Plays the waiting message. With a resolved URL this starts synchronously,
   * so it is allowed straight from a tap. Runs at most once per message.
   */
  const playWaiting = useCallback(() => {
    const current = waitingRef.current;
    if (!current) return;
    setWaiting(null);
    if (!shouldKidPlay(current.row, Date.now(), new Set())) return;
    const v = voiceRef.current;
    const finish = (result: PlayResult) => {
      if (result === "played") void report(current.row.id, "played");
    };
    if (current.url) {
      void playWithBanner(current.url, current.message).then(finish);
      return;
    }
    v.prime();
    void resolveUrl(current.row).then((url) => (url ? playWithBanner(url, current.message).then(finish) : undefined));
  }, [playWithBanner, report, resolveUrl, setWaiting]);

  const dismissWaiting = useCallback(() => setWaiting(null), [setWaiting]);

  /**
   * Sound was blocked (no touch yet since the page opened or since a tab
   * switch): the very next lifted finger, click or key anywhere plays it.
   * Safari does not accept `pointerdown`/`touchstart` as a sound gesture.
   * Messages the family set to "tap first" still wait for the banner.
   */
  useEffect(() => {
    if (!waiting) return;
    if (parentTalkDeliveryMode(waiting.row.metadata?.kind, tapRef.current) === "tap") return;
    const onGesture = () => playWaiting();
    const types = ["touchend", "click", "keydown"] as const;
    for (const type of types) window.addEventListener(type, onGesture, { capture: true });
    return () => {
      for (const type of types) window.removeEventListener(type, onGesture, { capture: true });
    };
  }, [playWaiting, waiting]);

  const catchUp = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const res = await listPending({ data: { accessToken } }).catch(() => null);
    for (const row of (res?.rows ?? []) as Row[]) await handle(row);
  }, [handle, listPending]);

  useEffect(() => {
    if (!familyId) return;
    const channel = supabase.channel(`parent-talk-${familyId}-${instanceId}`);
    channel.on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "agent_notifications", filter: `family_id=eq.${familyId}` },
      (payload) => {
        const r = payload.new as { id: string; body: string; created_at: string; metadata: Row["metadata"] };
        void handle({ id: r.id, body: r.body ?? "", createdAt: r.created_at, metadata: r.metadata });
      },
    );
    channel.subscribe();
    void catchUp();
    const onVisible = () => {
      if (document.visibilityState === "visible") void catchUp();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [catchUp, familyId, handle, instanceId]);

  useEffect(() => {
    if (suppressed) {
      setWaiting(null);
      return;
    }
    void catchUp();
  }, [suppressed, catchUp, setWaiting]);

  return { waiting: waiting?.message ?? null, speaking, playWaiting, dismissWaiting };
}
