/**
 * ParentTalkDrawer — "Sprechen": the parent speaks to the Kid View.
 *
 * Two boxes, both in the first screen on a phone:
 *   1. the bear — a snapping wheel of the sentences a card tap would say,
 *   2. the parent — a voice message of up to 10 seconds.
 * Confirmation is an in-box glass cover, never a modal; delivery state comes
 * back from the child's devices over the same realtime channel.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AudioLines, Calendar, Check, History, Hourglass, Loader2, MessageCircle, Megaphone, Mic, PauseCircle, Send, Square, Trash2, Volume2, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import {
  bearPromiseWheelOptions,
  bearWheelOptions,
  parentTalkStatus,
  PARENT_AUDIO_MAX_MS,
  type ParentTalkStatus,
} from "@elija-os/core/kid/parentTalk";
import { berlinDay, type WishPromiseKind } from "@elija-os/core/kid/wishPromise";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { talkSendTarget, talkWheelHomeSlot, talkWheelLogical, talkWheelRecenter, talkWheelSlots } from "@/lib/live/talkWheel";
import { supabase } from "@/integrations/supabase/client";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { resolveLiveNavigationItem } from "@/lib/live/liveNavigationState";
import { usePromiseClock, useWishPromises } from "@/lib/kid/useWishPromises";
import { useParentTalkDrawer } from "@/lib/live/useParentTalkDrawer";
import { requestKidMessagesReload } from "@/lib/kid/kidMessagesBus";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { cn } from "@/lib/utils";
import { useStopClipsOnUnmount } from "@/lib/voice/useClipPlayback";
import { resolvePromiseLineUrl } from "@/lib/voice/promiseLineUrl";
import { ClipPlayButton } from "@/components/live/ClipPlayButton";
import {
  getParentAudioUrlFn,
  getParentTalkSenderFn,
  sendBearAnnouncementFn,
  listParentAudioHistoryFn,
  resendParentFavoriteFn,
  sendParentAudioFn,
} from "@/lib/kid/parentTalk.functions";
import { VoiceEventHistoryDrawer } from "@/components/live/VoiceEventHistoryDrawer";
import { ParentAudioHistoryDrawer, type ParentAudioItem } from "@/components/live/ParentAudioHistoryDrawer";

const SKIP_CONFIRM_KEY = "elija.parentTalk.skipConfirm";

type Sent = { id: string; createdAt: string; meta: Record<string, unknown> };

/** Follows one sent message until the child's device reports back. */
function useDelivery(familyId: string | null, sent: Sent | null): ParentTalkStatus | null {
  const [meta, setMeta] = useState<Record<string, unknown> | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setMeta(sent?.meta ?? null);
    if (!familyId || !sent) return;
    const channel = supabase.channel(`parent-talk-ack-${sent.id}`);
    channel.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "agent_notifications", filter: `id=eq.${sent.id}` },
      (payload) => setMeta(((payload.new as { metadata?: Record<string, unknown> }).metadata) ?? null),
    );
    channel.subscribe();
    const timer = window.setInterval(() => setTick((n) => n + 1), 5000);
    // Public demo: flip "waiting" to success right after the short pause.
    const demoFlip = sent.meta?.["demo_silent"] ? window.setTimeout(() => setTick((n) => n + 1), 1600) : 0;
    return () => {
      window.clearInterval(timer);
      if (demoFlip) window.clearTimeout(demoFlip);
      void supabase.removeChannel(channel);
    };
  }, [familyId, sent]);
  if (!sent) return null;
  void tick;
  return parentTalkStatus(sent.createdAt, meta, Date.now());
}

function DeliveryLine({ status }: { status: ParentTalkStatus | null }) {
  const { t, i18n } = useTranslation(["live"]);
  void i18n;
  if (!status) return null;
  const tone =
    status === "played" ? "text-nav-success-foreground bg-nav-success" : status === "missed" || status === "not_found" ? "bg-destructive text-destructive-foreground" : "bg-app-control text-foreground";
  return (
    <p className={cn("mt-2 inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold", tone)} role="status">
      {status === "played" ? <Check className="h-4 w-4" aria-hidden /> : status === "missed" || status === "not_found" ? null : <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {t(`live:parentTalk.status.${status}`)}
    </p>
  );
}

/** Glass cover inside a box: what will happen, confirm, never a modal. */
function ConfirmCover({
  onConfirm,
  onCancel,
  busy,
}: {
  onConfirm: (skip: boolean) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation(["live"]);
  const [skip, setSkip] = useState(false);
  const skipSwitch = (placement: string) => (
    <label className={cn(placement, "min-h-11 items-center gap-2 text-sm text-muted-foreground")}>
      <input type="checkbox" role="switch" checked={skip} onChange={(e) => setSkip(e.target.checked)} className="talk-confirm-switch" />
      {t("live:parentTalk.confirm.skip")}
    </label>
  );
  // Text above and actions below; the middle band is a see-through hole so
  // the real avatar + chosen bubble underneath stay exactly where they were.
  return (
    <div className="talk-confirm pointer-events-none absolute inset-0 z-10 grid grid-rows-[minmax(0,1fr)_76px_minmax(0,1fr)] p-3 text-center" role="dialog" aria-modal="false" aria-label={t("live:parentTalk.confirm.headline")}>
      <div className="pointer-events-auto flex flex-col items-center justify-end gap-0.5 px-4 pb-2 pt-2">
        <p className="text-lg font-semibold leading-tight text-foreground">{t("live:parentTalk.confirm.headline")}</p>
        <p className="mx-auto hidden max-w-xs text-sm leading-snug text-muted-foreground [@media(min-height:700px)]:block">{t("live:parentTalk.confirm.subline")}</p>
        {skipSwitch("flex [@media(min-height:700px)]:hidden")}
      </div>
      <div aria-hidden />
      <div className="pointer-events-auto flex flex-col items-center justify-start gap-1 px-4 pb-2 pt-2">
        <div className="flex w-full max-w-xs items-center gap-2">
          <button type="button" onClick={onCancel} className="talk-action focus-ring min-h-12 flex-1 rounded-full px-3 text-base font-semibold text-foreground">
            {t("live:parentTalk.confirm.cancel")}
          </button>
          <button type="button" disabled={busy} onClick={() => onConfirm(skip)} className="bubble-kid focus-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-3 text-base font-semibold text-foreground">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            {t("live:parentTalk.confirm.play")}
          </button>
        </div>
        {skipSwitch("hidden [@media(min-height:700px)]:flex")}
      </div>
    </div>
  );
}

/**
 * Vertical snapping wheel: the centred bubble is the chosen entry. Endless
 * from three entries on (see `talkWheel.ts`), faded above and below.
 */
function BubbleWheel({
  options,
  index,
  onIndex,
  bear = false,
  locked = false,
}: {
  options: ReadonlyArray<{ key: string; text: string; node?: ReactNode }>;
  index: number;
  onIndex: (i: number) => void;
  bear?: boolean;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const ROW = 76;
  const count = options.length;
  const slots = useMemo(() => talkWheelSlots(count), [count]);
  const recentering = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    recentering.current = true;
    el.scrollTop = talkWheelHomeSlot(Math.min(index, Math.max(0, count - 1)), count) * ROW;
    requestAnimationFrame(() => (recentering.current = false));
    // Only on (re)size of the list — scrolling drives the index afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const settle = useRef<number | null>(null);
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    // Selection always follows the centred slot (recentering keeps the same
    // logical entry), so a scroll can never leave a stale choice behind.
    const slot = Math.round(el.scrollTop / ROW);
    const logical = talkWheelLogical(slot, count);
    if (logical !== index) onIndex(logical);
    if (recentering.current) return;
    if (settle.current) window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const s = Math.round(el.scrollTop / ROW);
      onIndex(talkWheelLogical(s, count));
      const home = talkWheelRecenter(s, count);
      if (home != null) {
        recentering.current = true;
        el.scrollTop = home * ROW;
        requestAnimationFrame(() => (recentering.current = false));
      }
    }, 140);
  };
  // iOS momentum can end without a final scroll tick: re-read the centred slot.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => onIndex(talkWheelLogical(Math.round(el.scrollTop / ROW), count));
    el.addEventListener("scrollend", sync);
    el.addEventListener("touchend", () => window.setTimeout(sync, 200));
    return () => el.removeEventListener("scrollend", sync);
  }, [count, onIndex]);
  const mask = "linear-gradient(to bottom, transparent, black 30%, black 70%, transparent)";
  return (
    <div
      ref={ref}
      onScroll={onScroll}
      className={cn("snap-y snap-mandatory overscroll-contain", locked ? "overflow-hidden touch-none" : "overflow-y-auto", " pl-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden")}
      style={{ height: ROW * 3, maskImage: mask, WebkitMaskImage: mask }}
    >
      <div style={{ height: ROW }} aria-hidden />
      {slots.map((logical, slot) => {
        const o = options[logical]!;
        const selected = logical === index;
        return (
          <div key={`${slot}-${o.key}`} data-talk-dim={selected ? undefined : ""} className="flex snap-center items-center" style={{ height: ROW }}>
            <div
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              onClick={() => {
                onIndex(logical);
                ref.current?.scrollTo({ top: slot * ROW, behavior: "smooth" });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onIndex(logical);
                }
              }}
              className={cn(
                bear ? "bubble-family" : "bubble-kid",
                "chat-bubble focus-ring flex min-h-14 w-full items-center px-3 py-2 text-left transition-opacity",
                selected ? "opacity-100" : "opacity-45",
              )}
            >
              {o.node ?? <span className="line-clamp-2 text-base leading-snug text-foreground">{o.text}</span>}
            </div>
          </div>
        );
      })}
      <div style={{ height: ROW }} aria-hidden />
    </div>
  );
}

function PromiseKindIcon({ kind }: { kind: WishPromiseKind }) {
  if (kind === "timer") return <Hourglass className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />;
  if (kind === "pause") return <PauseCircle className="h-4 w-4 shrink-0 text-sky-200" aria-hidden />;
  return <Calendar className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />;
}

function BearBox({ familyId }: { familyId: string | null }) {
  const { t, i18n } = useTranslation(["live"]);
  const { livePlannerQueueToday } = useLiveState();
  const { list: promises } = useWishPromises(familyId);
  const nowMs = usePromiseClock();
  const send = useServerFn(sendBearAnnouncementFn);
  const locale = i18n.language?.startsWith("en") ? "en" : "de";
  const active = resolveLiveNavigationItem(livePlannerQueueToday);
  const upcoming = useMemo(() => {
    const queue = (livePlannerQueueToday ?? [])
      .filter((i) => !i.parentItemId && !i.completedAt && !i.vetoedAt && i.status !== "completed")
      .sort((a, b) => a.position - b.position);
    const at = queue.findIndex((i) => i.id === active?.id || i.id === active?.parentItemId);
    return queue.slice(at + 1).map((i) => i.label);
  }, [active?.id, active?.parentItemId, livePlannerQueueToday]);
  const options = useMemo(() => {
    const planOptions = bearWheelOptions(active?.label, upcoming, locale);
    const today = berlinDay(nowMs);
    const promiseOptions = bearPromiseWheelOptions(promises, nowMs, today, (line) => t(line.key, line.vars));
    return [...planOptions, ...promiseOptions];
  }, [active?.label, upcoming, locale, promises, nowMs, t]);

  // Prewarm ElevenLabs Bear clips for active promise options so they play immediately on Kid View.
  useEffect(() => {
    const promiseTexts = options.filter((o) => o.promiseKind).map((o) => o.text);
    for (const text of promiseTexts) {
      void resolvePromiseLineUrl(text, "bear", locale);
    }
  }, [locale, options]);

  const [index, setIndex] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [error, setError] = useState(false);
  const status = useDelivery(familyId, sent);
  const option = options[Math.min(index, options.length - 1)];

  const doSend = useCallback(async () => {
    if (!option) return;
    setBusy(true);
    setError(false);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("auth");
      const res = await send({
        data: {
          accessToken,
          text: option.text,
          activeLabel: option.activeLabel,
          targetLabel: option.targetLabel,
          targetIndex: option.targetIndex,
          plannedDayItemId: active?.id ?? null,
          promiseKind: option.promiseKind ?? null,
          promiseLabel: option.promiseLabel ?? null,
        },
      });
      setSent({ id: res.id, createdAt: res.createdAt, meta: (res as { demoSilent?: boolean }).demoSilent ? { demo_silent: true } : {} });
      requestKidMessagesReload();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }, [active?.id, option, send]);

  const [voiceLogOpen, setVoiceLogOpen] = useState(false);
  const bearAvatar = <BearPersonaAvatar size={44} shape="circle" outlined className="rounded-full ring-2 ring-white/70 ring-offset-2 ring-offset-sky-950/60" />;
  const start = () => {
    if (window.localStorage.getItem(SKIP_CONFIRM_KEY) === "1") void doSend();
    else setConfirming(true);
  };

  return (
    <section data-confirming={confirming ? "" : undefined} className="talk-box relative flex h-full min-h-0 flex-col rounded-3xl p-3">
      <div className="talk-box-title absolute inset-x-3 top-3 z-[1] flex min-h-11 items-center justify-between gap-2 px-1">
        <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><Megaphone className="h-5 w-5 shrink-0 text-foreground" aria-hidden />{t("live:parentTalk.bear.title")}</h3>
        <button
          type="button"
          onClick={() => setVoiceLogOpen(true)}
          aria-label={t("live:voiceLog.open")}
          className="talk-action focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground"
        >
          <History className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <VoiceEventHistoryDrawer open={voiceLogOpen} onOpenChange={setVoiceLogOpen} />
      <TalkRow
        avatar={bearAvatar}
        wheel={
          options.length ? (
            <BubbleWheel
              bear
              locked={confirming}
              options={options.map((o) =>
                o.promiseKind
                  ? {
                      key: o.key,
                      text: o.text,
                      node: (
                        <span className="flex items-center gap-2 text-base leading-snug text-foreground">
                          <PromiseKindIcon kind={o.promiseKind} />
                          <span className="line-clamp-2">{o.text}</span>
                        </span>
                      ),
                    }
                  : o,
              )}
              index={index}
              onIndex={setIndex}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t("live:parentTalk.bear.empty")}</p>
          )
        }
        action={
          <TalkActionButton
            disabled={!option || busy}
            busy={busy}
            icon={<Volume2 className="h-5 w-5" aria-hidden />}
            label={t("live:parentTalk.announce")}
            onClick={start}
          />
        }
      />
      <div className="absolute inset-x-3 bottom-3 px-1">
        <DeliveryLine status={status} />
        {error ? <p className="mt-1 text-sm text-destructive">{t("live:parentTalk.error")}</p> : null}
      </div>
      {confirming ? (
        <ConfirmCover
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={(skip) => {
            if (skip) window.localStorage.setItem(SKIP_CONFIRM_KEY, "1");
            void doSend();
          }}
        />
      ) : null}
    </section>
  );
}

function pickMime(): string {
  const candidates = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
  for (const c of candidates) if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(c)) return c;
  return "";
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

function ParentBox({ familyId }: { familyId: string | null }) {
  const { t } = useTranslation(["live"]);
  const { livePlannerQueueToday } = useLiveState();
  const active = resolveLiveNavigationItem(livePlannerQueueToday);
  const senderFn = useServerFn(getParentTalkSenderFn);
  const sendAudio = useServerFn(sendParentAudioFn);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [me, setMe] = useState<{ name: string | null; avatarUrl: string | null } | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string; ms: number; mime: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const startedAt = useRef(0);
  const status = useDelivery(familyId, sent);
  const historyFn = useServerFn(listParentAudioHistoryFn);
  const resendFn = useServerFn(resendParentFavoriteFn);
  const [history, setHistory] = useState<{ retentionDays: number; items: ParentAudioItem[] } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [favIndex, setFavIndex] = useState(0);
  const [sendTarget, setSendTarget] = useState<"clip" | "favorite">("clip");
  const loadHistory = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const res = await historyFn({ data: { accessToken } }).catch(() => null);
    if (res) setHistory(res);
  }, [historyFn]);
  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);
  const favorites = useMemo(
    () => (history?.items ?? []).filter((i) => i.favoriteTitle).map((i) => ({ key: i.id, text: i.favoriteTitle as string })),
    [history],
  );
  // Slot 0 is the record bubble; favourites follow it on the wheel.
  const favorite = favIndex > 0 ? favorites[favIndex - 1] : undefined;

  useEffect(() => {
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const res = await senderFn({ data: { accessToken } }).catch(() => null);
      if (res) setMe(res);
    })();
  }, [senderFn]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      const ms = Date.now() - startedAt.current;
      setElapsed(ms);
      if (ms >= PARENT_AUDIO_MAX_MS) recRef.current?.stop();
    }, 100);
    return () => window.clearInterval(id);
  }, [recording]);

  const startRec = async () => {
    setError(null);
    setSent(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setRecording(false);
        const ms = Math.min(Date.now() - startedAt.current, PARENT_AUDIO_MAX_MS);
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(chunks, { type });
        if (blob.size) setClip({ blob, url: URL.createObjectURL(blob), ms, mime: type });
      };
      recRef.current = rec;
      startedAt.current = Date.now();
      setElapsed(0);
      rec.start();
      setRecording(true);
    } catch {
      setError(t("live:parentTalk.parent.micDenied"));
    }
  };

  const doSendFavorite = async () => {
    if (!favorite) return;
    setBusy(true);
    setError(null);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("auth");
      const res = await resendFn({ data: { accessToken, messageId: favorite.key, plannedDayItemId: active?.id ?? null } });
      setSent({ id: res.id, createdAt: res.createdAt, meta: (res as { demoSilent?: boolean }).demoSilent ? { demo_silent: true } : {} });
      requestKidMessagesReload();
    } catch {
      setError(t("live:parentTalk.error"));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const askSend = (target: "clip" | "favorite") => {
    setSendTarget(target);
    if (window.localStorage.getItem(SKIP_CONFIRM_KEY) === "1") void (target === "clip" ? doSend() : doSendFavorite());
    else setConfirming(true);
  };

  const doSend = async () => {
    if (!clip) return;
    setBusy(true);
    setError(null);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("auth");
      const res = await sendAudio({
        data: { accessToken, base64: await blobToBase64(clip.blob), mime: clip.mime, durationMs: clip.ms, plannedDayItemId: active?.id ?? null, caption: t("live:parentTalk.parent.caption") },
      });
      setSent({ id: res.id, createdAt: res.createdAt, meta: (res as { demoSilent?: boolean }).demoSilent ? { demo_silent: true } : {} });
      setClip(null);
      requestKidMessagesReload();
      void loadHistory();
    } catch {
      setError(t("live:parentTalk.error"));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const seconds = Math.ceil((recording ? elapsed : clip?.ms ?? 0) / 1000);

  type Slot = { key: string; text: string; record?: boolean };
  const slots: Slot[] = useMemo(() => [{ key: "__record", text: "", record: true }, ...favorites], [favorites]);
  const target = talkSendTarget(favIndex, favorites.length, !!clip);
  const canSend = !busy && !recording && target !== null;
  const sendNow = () => {
    if (target) askSend(target);
  };
  useStopClipsOnUnmount();
  const clipUrl = clip?.url ?? null;
  const resolveClip = useCallback(async () => clipUrl, [clipUrl]);

  const recordBubble = (
    <div className="flex w-full items-center gap-2">
      {clip && !recording ? (
        <>
          <ClipPlayButton id={`clip:${clip.url}`} resolveUrl={resolveClip} />
          <SoundBars active={false} />
          <span className="tabular-nums text-sm font-semibold text-foreground">{seconds}s</span>
          <button type="button" onClick={(e) => { e.stopPropagation(); setClip(null); }} aria-label={t("live:parentTalk.parent.discard")} className="focus-ring ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground">
            <Trash2 className="h-5 w-5" aria-hidden />
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); if (recording) recRef.current?.stop(); else void startRec(); }}
            aria-label={recording ? t("live:parentTalk.parent.stop") : t("live:parentTalk.parent.record")}
            className={cn("focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full", recording ? "bg-destructive text-destructive-foreground" : "bg-foreground/15 text-foreground")}
          >
            {recording ? <Square className="h-4 w-4" fill="currentColor" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
          </button>
          <span className="hidden shrink-0 min-[360px]:contents"><SoundBars active={recording} /></span>
          <span className="min-w-0 truncate text-sm font-semibold text-foreground">
            {recording ? `${seconds}s / ${PARENT_AUDIO_MAX_MS / 1000}s` : t("live:parentTalk.parent.record")}
          </span>
        </>
      )}
    </div>
  );

  const meAvatar = (
          <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-sky-500/30 ring-2 ring-white/70 ring-offset-2 ring-offset-sky-950/60">
            {me?.avatarUrl && !avatarBroken ? (
              <img src={me.avatarUrl} alt="" onError={() => setAvatarBroken(true)} className="h-full w-full object-cover" />
            ) : (
              <span className="text-lg font-bold text-foreground">{(me?.name ?? "?").slice(0, 1).toUpperCase()}</span>
            )}
          </span>
  );
  return (
    <section data-confirming={confirming ? "" : undefined} className="talk-box relative flex h-full min-h-0 flex-col rounded-3xl p-3">
      <div className="talk-box-title absolute inset-x-3 top-3 z-[1] flex items-center justify-between gap-2 px-1">
        <h3 className="flex items-center gap-2 text-base font-semibold text-foreground"><AudioLines className="h-5 w-5 shrink-0 text-foreground" aria-hidden />{t("live:parentTalk.parent.title")}</h3>
        <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          aria-label={t("live:parentTalk.history.open")}
          className="talk-action focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground"
        >
          <History className="h-5 w-5" aria-hidden />
        </button>
        </div>
      </div>
      <TalkRow
        avatar={meAvatar}
        wheel={
          <BubbleWheel
            options={slots.map((s) => ({ key: s.key, text: s.text, node: s.record ? recordBubble : <FavoriteLabel id={s.key} text={s.text} /> }))}
            index={favIndex}
            onIndex={setFavIndex}
            locked={confirming}
          />
        }
        action={
          <TalkActionButton
            disabled={!canSend}
            busy={busy}
            icon={<Send className="h-5 w-5" aria-hidden />}
            label={t("live:parentTalk.parent.send")}
            onClick={sendNow}
          />
        }
      />
      <div className="absolute inset-x-3 bottom-3 px-1">
        <DeliveryLine status={status} />
        {error ? <p className="mt-1 text-sm text-destructive">{error}</p> : null}
      </div>
      {confirming ? (
        <ConfirmCover
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={(skip) => {
            if (skip) window.localStorage.setItem(SKIP_CONFIRM_KEY, "1");
            void (sendTarget === "clip" ? doSend() : doSendFavorite());
          }}
        />
      ) : null}
      <ParentAudioHistoryDrawer
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        history={history}
        onChanged={() => void loadHistory()}
      />
    </section>
  );
}

function FavoriteLabel({ id, text }: { id: string; text: string }) {
  const urlFn = useServerFn(getParentAudioUrlFn);
  const resolve = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return null;
    const res = await urlFn({ data: { accessToken, messageId: id } });
    return res.url ?? null;
  }, [id, urlFn]);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <ClipPlayButton id={`msg:${id}`} resolveUrl={resolve} />
      <span className="line-clamp-2 text-base leading-snug text-foreground">{text}</span>
    </span>
  );
}

function SoundBars({ active }: { active: boolean }) {
  return (
    <span className={cn("talk-bars flex h-6 items-center gap-0.5", active && "talk-bars-live")} aria-hidden>
      {[0.5, 0.9, 0.6, 1, 0.7, 0.4].map((h, i) => (
        <span key={i} className="w-1 rounded-full bg-foreground/80" style={{ height: `${h * 100}%`, animationDelay: `${i * 90}ms` }} />
      ))}
    </span>
  );
}

/** Avatar | wheel | action — the centred bubble shares one line with both. */
function TalkRow({ avatar, wheel, action }: { avatar: ReactNode; wheel: ReactNode; action: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 items-center gap-0.5">
      <div className="shrink-0 translate-y-3">{avatar}</div>
      <div className="min-w-0 flex-1">{wheel}</div>
      <div className="talk-row-action shrink-0">{action}</div>
    </div>
  );
}

function TalkActionButton({ disabled, busy, icon, label, onClick }: { disabled: boolean; busy: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      key={disabled ? "off" : "on"}
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="talk-action talk-action-ready focus-ring flex h-[5.25rem] w-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-2xl"
    >
      {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : icon}
      <span className="whitespace-nowrap text-sm font-semibold">{label}</span>
    </button>
  );
}

export function ParentTalkDrawer() {
  const { t } = useTranslation(["live"]);
  const open = useParentTalkDrawer((s) => s.open);
  const setOpen = useParentTalkDrawer((s) => s.setOpen);
  const origin = useParentTalkDrawer((s) => s.origin);
  const { familyId } = useLiveState();
  const originStyle = origin ? ({ transformOrigin: `${origin.x}px ${origin.y}px` } as const) : undefined;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(v) => setOpen(v)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          style={originStyle}
          className="talk-overlay ink-tokens fixed inset-0 z-[70] flex flex-col outline-none"
        >
          <header className="glass-header agent-board-modal-header agent-board-titlebar z-20 border-b border-border/60 shrink-0 pt-[env(safe-area-inset-top)]">
            <div className="mx-auto flex min-h-[4.5rem] w-full items-center gap-3 py-2 pl-4 pr-[max(1rem,env(safe-area-inset-right))] md:max-w-5xl md:px-6">
            <span className="agent-board-brand talk-header-icon" aria-hidden>
              <MessageCircle className="h-5 w-5" strokeWidth={1.75} fill="currentColor" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title asChild>
                <h2 className="truncate text-lg font-semibold tracking-tight">{t("live:parentTalk.title")}</h2>
              </DialogPrimitive.Title>
              <p className="truncate text-sm">{t("live:parentTalk.subtitle")}</p>
            </div>
            <DialogPrimitive.Close
              aria-label={t("live:parentTalk.close")}
              className="agent-board-close glass-slate focus-ring ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border text-foreground transition-colors"
            >
              <X className="h-5 w-5" aria-hidden />
            </DialogPrimitive.Close>
            </div>
          </header>
          <div className="mx-auto grid min-h-0 w-full flex-1 grid-cols-[minmax(0,1fr)] grid-rows-2 gap-3 overflow-hidden px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 md:max-w-5xl md:grid-cols-2 md:grid-rows-1 md:px-6 md:py-6">

            {open ? (
              <>
                <BearBox familyId={familyId ?? null} />
                <ParentBox familyId={familyId ?? null} />
              </>
            ) : null}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
