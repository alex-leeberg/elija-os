/**
 * Kid view: promised wishes after the plan strip — never part of the line.
 * Amber hourglass card = later today; ice-blue moon card = another day.
 * Tap → calm full-screen view + the bear says when. Presentation only.
 */
import { useEffect, useRef, useState } from "react";
import { endBearLine, startBearLine } from "@/lib/voice/bearSpotlightBus";
import { AnimatePresence, motion } from "framer-motion";
import { Backpack, CalendarDays, CirclePause, Home, Hourglass as HourglassGlyph, ListPlus, Loader2, Moon, PartyPopper, Repeat, Sun, X } from "lucide-react";
import { schoolDayKind, type CalendarMark, type SchoolDayKind } from "@elija-os/core/kid/promisePlan";
import { useSchoolCalendar } from "@/lib/kid/useSchoolCalendar";
import { useTranslation } from "react-i18next";
import * as Dialog from "@radix-ui/react-dialog";
import { KidConceptImage } from "@/components/kid/KidConceptImage";
import { Hourglass } from "@/components/kid/Hourglass";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { ensurePromiseLineFn, recordPromiseChatFn } from "@/server/voice.functions";
import { readCachedClip, writeCachedClip } from "@/lib/voice/clipCache";
import { clipKey } from "@elija-os/core/voice/clipKey";
import { VOICE_TAP_TIMEOUT_MS } from "@elija-os/core/voice/voiceModules";
import { enqueueElijaSpeech, playElijaDeviceVoice, playElijaSpeech, playTimerUnlockChime, pulseElijaHaptics } from "@/lib/audio/elijaAudio";
import { usePromiseClock } from "@/lib/kid/useWishPromises";
import {
  anticipationLine, bearLineFor, berlinDay, changeLineFor, isFreshChange, promiseState, replacementPromiseFor, sandFraction, sleepChain, sleepsUntil, timerBadge, visiblePromises, weekdayOf, type WishPromise,
  pauseBearLine,
} from "@elija-os/core/kid/wishPromise";

/** Short hourglass status words shared by the card and the big view. */
function useTimerText() {
  const { t } = useTranslation(["live"]);
  return (p: WishPromise, now: number, long = false) => {
    const b = timerBadge(p, now);
    const pre = long ? "live:promise.timerLong" : "live:promise.timerShort";
    if (b.unit === "due" || b.unit === "paused" || b.unit === "soon" || b.unit === "running") return t(`${pre}.${b.unit}`, { label: p.label });
    return t(`${pre}.${b.unit}`, { count: b.value, label: p.label });
  };
}
import { cn } from "@/lib/utils";

const speakerOwner = {};

/* Signed clip URLs per sentence, produced once (free) and cached for this session. */
const lineUrls = new Map<string, Promise<string | null>>();

function promiseCacheKey(text: string, speaker: "bear" | "child", locale: "de" | "en") {
  return clipKey({ locale, speaker, voiceId: "promise", text });
}

function promiseLineUrl(text: string, speaker: "bear" | "child", locale: "de" | "en"): Promise<string | null> {
  const key = `${speaker}:${locale}:${text}`;
  const hit = lineUrls.get(key);
  if (hit) return hit;
  const idbKey = promiseCacheKey(text, speaker, locale);
  const p = (async () => {
    try {
      const cached = await readCachedClip(idbKey);
      if (cached) return URL.createObjectURL(cached);
      if (typeof navigator !== "undefined" && navigator.onLine === false) { lineUrls.delete(key); return null; }
      const accessToken = await getFreshAccessToken().catch(() => null);
      if (!accessToken) { lineUrls.delete(key); return null; }
      const res = await Promise.race([
        ensurePromiseLineFn({ data: { accessToken, text, speaker, locale } }),
        new Promise<{ url: null }>((r) => setTimeout(() => r({ url: null }), 9000)),
      ]);
      if (!res.url) { lineUrls.delete(key); return null; }
      // Persist in IndexedDB in the background so the 2nd tap plays offline/instantly.
      void fetch(res.url)
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => (blob ? writeCachedClip(idbKey, blob) : undefined))
        .catch(() => undefined);
      return res.url;
    } catch { lineUrls.delete(key); return null; }
  })();
  lineUrls.set(key, p);
  return p;
}

/* Other kid surfaces (talker wish tiles) can open a promise big. */
const openers = new Set<(id: string) => void>();
export function openPromiseView(id: string) { openers.forEach((fn) => fn(id)); }
/* Gentle no / Macht Pause asked again → the same answer card comes back (TEACCH: visible stays). */
const answerOpeners = new Set<(p: WishPromise) => void>();
export function openWishAnswerView(p: WishPromise) { answerOpeners.forEach((fn) => fn(p)); }

/** Spoken text for a promise line — shared by speaking and pre-recording. */
function useLineText() {
  const { t, i18n } = useTranslation(["live"]);
  return (key: string, vars: Record<string, string | number>) => {
    const weekday = typeof vars.weekday === "number" ? t(`live:promise.weekday.${vars.weekday}`) : undefined;
    const base = t(key, { ...vars, weekday });
    const text = typeof vars.nextKey === "string" ? `${base} ${t(vars.nextKey, { ...vars, weekday })}` : base;
    const locale: "de" | "en" = i18n.language?.startsWith("en") ? "en" : "de";
    return { text, locale };
  };
}

/** Records a line ahead of time (free, cached) so the first tap plays the real voice instantly. */
export function usePrewarmLine() {
  const lineText = useLineText();
  return (key: string, vars: Record<string, string | number>, as: "bear" | "talker" = "bear") => {
    const { text, locale } = lineText(key, vars);
    void promiseLineUrl(text, as === "talker" ? "child" : "bear", locale);
  };
}

/** Writes the joy sentence + the bear's answer into the parent chat (display only). */
export function usePromiseChat() {
  const lineText = useLineText();
  return (p: { id: string; label: string }, joy: { key: string; vars: Record<string, string | number> }, bear: { key: string; vars: Record<string, string | number> }, plannedDayItemId: string | null) => {
    const joyText = lineText(joy.key, joy.vars).text;
    const bearText = lineText(bear.key, bear.vars).text;
    void (async () => {
      const accessToken = await getFreshAccessToken().catch(() => null);
      if (!accessToken) return;
      await recordPromiseChatFn({ data: { accessToken, joyText, bearText, promiseId: p.id, label: p.label, plannedDayItemId, eventId: `${p.id}:${Date.now()}` } }).catch(() => undefined);
    })();
  };
}

export function useBearSay() {
  const lineText = useLineText();
  /* `queue`: wait behind the line already playing (the bear never cuts off the child's own voice). */
  return (key: string, vars: Record<string, string | number>, as: "bear" | "talker" = "bear", opts: { queue?: boolean } = {}) => {
    const { text, locale } = lineText(key, vars);
    const url = promiseLineUrl(text, as === "talker" ? "child" : "bear", locale);
    void enqueueElijaSpeech({
      owner: speakerOwner, kind: as, interrupt: !opts.queue, allowed: () => "allowed",
      event: { kind: as, source: "child", trigger: as === "talker" ? "promise_joy" : "promise_tap", itemId: null, text },
      // Recorded voice (child = the family's own child voice) through the unlocked media element;
      // the device voice is only the offline fallback.
      play: async (signal) => {
        // Never let the child's tap wait on a dead network: offline the device
        // voice answers at once, on a weak hotspot after 3.0 s; the recording
        // keeps loading in the background and caches to IndexedDB for the 2nd tap.
        const waitMs = typeof navigator !== "undefined" && navigator.onLine === false ? 0 : VOICE_TAP_TIMEOUT_MS;
        const u = await Promise.race([url, new Promise<null>((r) => setTimeout(() => r(null), waitMs))]);
        if (signal.aborted) return "interrupted";
        // The bear's lines light the promise card and show his portrait.
        let spot = 0;
        const onStart = () => { if (as === "bear" && !spot) spot = startBearLine(text, "[data-promise-bear-target]"); };
        try {
          if (u) {
            const r = await playElijaSpeech(signal, async () => u, { onStart });
            if (r === "played" || r === "interrupted") return r;
          }
          onStart();
          return await playElijaDeviceVoice(signal, text, locale === "en" ? "en" : "de-DE");
        } finally {
          if (spot) endBearLine(spot);
        }
      },
    });
  };
}

export function KidPromiseStrip({ promises, imageUrlByConcept, familyId, onQueueNext, hideIds }: { /** Promises whose card is visible in the queue — the card carries the hourglass instead. */ hideIds?: ReadonlySet<string>; onQueueNext?: (p: WishPromise) => Promise<boolean>; promises: WishPromise[]; imageUrlByConcept: Map<string, string | null | undefined>; familyId?: string | null }) {
  const marks = useSchoolCalendar(familyId);
  const { t } = useTranslation(["live"]);
  const now = usePromiseClock() || Date.now();
  const today = berlinDay(now);
  const shown = visiblePromises(promises, now, today);
  const [openId, setOpenId] = useState<string | null>(null);
  const timerText = useTimerText();
  const say = useBearSay();
  const prewarm = usePrewarmLine();
  const announced = useRef(new Set<string>());
  const listRef = useRef(promises);
  listRef.current = promises;
  const bedImg = imageUrlByConcept.get("bett-schlafen-nacht") ?? undefined;

  // Record the child's "Ich freue mich auf …" and the bear's line ahead of the first tap.
  const warmed = useRef(new Set<string>());
  useEffect(() => {
    for (const p of shown) {
      const joy = anticipationLine(p, now, today);
      const line = bearLineFor(p, now, today);
      const k = `${p.id}:${joy.key}:${line.key}:${JSON.stringify(line.vars)}`;
      if (warmed.current.has(k)) continue;
      warmed.current.add(k);
      prewarm(joy.key, joy.vars, "talker");
      prewarm(line.key, line.vars);
    }
  }, [shown, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const dueAnnounced = useRef(new Set<string>());

  useEffect(() => {
    const fn = (id: string) => setOpenId(id);
    openers.add(fn);
    return () => { openers.delete(fn); };
  }, []);

  // Sand runs through → soft chime + the bear says it, once per hourglass.
  useEffect(() => {
    for (const p of shown) {
      if (p.kind !== "timer" || dueAnnounced.current.has(p.id)) continue;
      const s = promiseState(p, now, today);
      if (s !== "due") continue;
      dueAnnounced.current.add(p.id);
      if (Date.now() - Date.parse(p.targetAt ?? "") > 10 * 60_000) continue; // stale: no late alarm after reload
      // Soft chime only — the bear speaks on a tap, never by itself on (re)load.
      playTimerUnlockChime();
    }
  }, [shown, now, today]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new promise is announced once and shown big for a few seconds.
  useEffect(() => {
    for (const p of shown) {
      if (announced.current.has(p.id)) continue;
      announced.current.add(p.id);
      // Prepared ahead by a parent (no child message): silent mark only, heard on the child's tap.
      if (!p.messageId) continue;
      if (Date.now() - Date.parse(p.startedAt) < 60_000) {
        // The "when" of a gentle no: the change announcement already says it in one line.
        if (promises.some((o) => o.status === "cancelled" && o.replacementLabel && replacementPromiseFor(o, promises)?.id === p.id)) continue;
        // No automatic speech: the bear only speaks when the promise is tapped.
        setOpenId(p.id);
        window.setTimeout(() => setOpenId((cur) => (cur === p.id ? null : cur)), 5000);
      }
    }
  }, [shown, today]); // eslint-disable-line react-hooks/exhaustive-deps

  // Parent changed a promise → the bear explains it calmly, once per change.
  const changeSeen = useRef(new Set<string>());
  const [replaced, setReplaced] = useState<WishPromise | null>(null);
  useEffect(() => {
    for (const p of promises) {
      if (!p.changedAt || !isFreshChange(p, Date.now())) continue;
      const k = `${p.id}:${p.changedAt}`;
      if (changeSeen.current.has(k)) continue;
      changeSeen.current.add(k);
      if (!p.messageId) continue; // prepared ahead: silent, the child hears it on a tap
      if (!changeLineFor(p, Date.now(), today, promises)) continue;
      announced.current.add(p.id);
      pulseElijaHaptics(12);
      // Gentle no: wait briefly for its "when" (hourglass / day) so the bear says it in one line.
      const gentle = p.changeKind === "cancelled" && !!p.replacementLabel;
      // Speak as soon as the paired "when" arrives (or right away when there is none) — never twice.
      const started = Date.now();
      const trySay = () => {
        const paired = gentle && replacementPromiseFor(p, listRef.current);
        if (!gentle || paired || Date.now() - started >= 1500) {
          const line = changeLineFor(p, Date.now(), berlinDay(Date.now()), listRef.current);
          if (line) say(line.key, line.vars);
          return;
        }
        window.setTimeout(trySay, 250);
      };
      trySay();
      if (p.changeKind === "cancelled" && p.replacementLabel) {
        // Stays until the child closes it with the X — no auto-hide.
        setReplaced(p);
      }
      if (p.changeKind === "moved") {
        setOpenId(p.id);
        window.setTimeout(() => setOpenId((cur) => (cur === p.id ? null : cur)), 6000);
      }
    }
  }, [promises, today]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    answerOpeners.add(setReplaced);
    return () => { answerOpeners.delete(setReplaced); };
  }, []);
  // A fresh "Macht Pause" shows its calm card once (the bear speaks on a tap).
  useEffect(() => {
    for (const p of promises) {
      if (p.kind !== "pause" || p.status !== "active" || announced.current.has(p.id)) continue;
      announced.current.add(p.id);
      if (p.messageId && Date.now() - Date.parse(p.startedAt) < 60_000) setReplaced(p);
    }
  }, [promises]); // eslint-disable-line react-hooks/exhaustive-deps

  const replacedView = (
    <AnimatePresence>
      {replaced ? <ReplacedView key={replaced.id} promise={replaced} imageUrlByConcept={imageUrlByConcept} onClose={() => setReplaced(null)} /> : null}
    </AnimatePresence>
  );
  if (!shown.length) return replacedView;
  const open = shown.find((p) => p.id === openId) ?? null;
  const tap = (p: WishPromise) => {
    pulseElijaHaptics(12);
    const line = bearLineFor(p, Date.now(), today);
    say(line.key, line.vars);
    setOpenId(p.id);
  };

  const strip = hideIds?.size ? shown.filter((p) => !hideIds.has(p.id)) : shown;
  return (
    <>
      {strip.length ? <div data-kid-promises className="flex shrink-0 flex-row items-center gap-2 border-l border-dashed border-elija-line pl-2 md:mt-6 md:gap-3 md:flex-col md:items-stretch md:border-l-0 md:border-t md:pl-0 md:pt-6" aria-label={t("live:promise.stripLabel")}>
        {strip.map((p, i) => {
          const state = promiseState(p, now, today);
          const isTimer = p.kind === "timer";
          return (
            <motion.button
              key={p.id}
              type="button"
              layoutId={`promise-${p.id}`}
              onClick={() => tap(p)}
              aria-label={isTimer ? `${p.label} · ${timerText(p, now)}` : p.label}
              className={cn(i > 0 && "max-md:hidden", "focus-ring relative flex shrink-0 flex-col items-center gap-1 rounded-2xl p-1 md:min-h-11 md:flex-row md:gap-2 md:rounded-3xl md:p-2 md:pr-3", isTimer ? "promise-card-later" : "promise-card-future", state === "due" && "promise-due-glow")}
            >
              {/* Phone: square card in the third slot, small badge; desktop keeps the wide pill. */}
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl md:hidden">
                <KidConceptImage src={p.conceptId ? imageUrlByConcept.get(p.conceptId) ?? undefined : undefined} fallback={<span className="text-2xl">⭐</span>} className="h-full w-full rounded-xl" innerRoundedClassName="rounded-xl" />
              </span>
              <span className="text-sm font-semibold leading-tight md:hidden">
                {isTimer ? (
                  <span className="flex items-center gap-0.5"><Hourglass fraction={sandFraction(p, now)} running={state === "running"} size={24} />{timerText(p, now)}</span>
                ) : state === "today" ? t("live:promise.todayShort") : (
                  <span className="flex items-center gap-0.5"><Moon className="h-4 w-4" aria-hidden />{p.targetDate ? sleepsUntil(p.targetDate, today) : 0}×</span>
                )}
              </span>
              <span className="hidden h-14 w-14 shrink-0 overflow-hidden rounded-2xl md:block">
                <KidConceptImage src={p.conceptId ? imageUrlByConcept.get(p.conceptId) ?? undefined : undefined} fallback={<span className="text-2xl">⭐</span>} className="h-full w-full rounded-2xl" innerRoundedClassName="rounded-2xl" />
              </span>
              {isTimer ? (
                <span className="hidden items-center gap-2 md:flex">
                  <Hourglass fraction={sandFraction(p, now)} running={state === "running"} size={52} />
                  <span className="text-sm font-semibold">{timerText(p, now)}</span>
                </span>
              ) : (
                <span className="hidden flex-col items-center px-1 md:flex">
                  <Moon className="h-6 w-6" aria-hidden />
                  <span className="text-sm font-semibold">
                    {state === "today" ? t("live:promise.todayShort") : t("live:promise.sleeps", { count: p.targetDate ? sleepsUntil(p.targetDate, today) : 0 })}
                  </span>
                </span>
              )}
            </motion.button>
          );
        })}
        {onQueueNext ? shown.filter((p) => p.kind === "timer" && promiseState(p, now, today) === "due").slice(0, 1).map((p) => (
          <DueQueueButton key={`q-${p.id}`} promise={p} img={p.conceptId ? imageUrlByConcept.get(p.conceptId) ?? undefined : undefined} onQueueNext={onQueueNext} compact />
        )) : null}
      </div> : null}
      <AnimatePresence>
        {open ? <PromiseFullView onQueueNext={onQueueNext} key={open.id} marks={marks} promise={open} now={now} today={today} imageUrlByConcept={imageUrlByConcept} onClose={() => setOpenId(null)} say={say} bedImg={bedImg} /> : null}
      </AnimatePresence>
      {replacedView}
    </>
  );
}

function PromiseFullView({ onQueueNext, marks, promise: p, now, today, imageUrlByConcept, onClose, say, bedImg }: { bedImg?: string; marks: CalendarMark[]; promise: WishPromise; now: number; today: string; imageUrlByConcept: Map<string, string | null | undefined>; onClose: () => void; say: ReturnType<typeof useBearSay>; onQueueNext?: (p: WishPromise) => Promise<boolean> }) {
  const { t } = useTranslation(["live"]);
  const img = p.conceptId ? imageUrlByConcept.get(p.conceptId) ?? undefined : undefined;
  const state = promiseState(p, now, today);
  const timerText = useTimerText();
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[230] flex flex-col items-center gap-6 overflow-y-auto overscroll-contain bg-elija-void/95 p-6 pt-20 text-elija-foreground focus:outline-none sm:justify-center sm:pt-6">
          <Dialog.Title className="sr-only">{p.label}</Dialog.Title>
          <button type="button" onClick={onClose} aria-label={t("live:promise.close")} className="focus-ring absolute right-4 top-4 flex h-12 w-12 items-center justify-center rounded-full bg-elija-panel">
            <X className="h-6 w-6" aria-hidden />
          </button>
          {p.kind === "timer" ? (
            <motion.button type="button" data-promise-bear-target="" layoutId={`promise-${p.id}`} onClick={() => { pulseElijaHaptics(12); const l = bearLineFor(p, Date.now(), today); say(l.key, l.vars); }} className={cn("focus-ring promise-card-later flex flex-col items-center gap-4 rounded-[2.5rem] p-5 sm:flex-row sm:gap-6 sm:p-8", state === "due" && "promise-due-glow")}>
              <span className="h-36 w-36 overflow-hidden rounded-3xl sm:h-64 sm:w-64">
                <KidConceptImage src={img} fallback={<span className="text-6xl">⭐</span>} className="h-full w-full rounded-3xl" innerRoundedClassName="rounded-3xl" />
              </span>
              <span className="sm:hidden"><Hourglass fraction={sandFraction(p, now)} running={state === "running"} size={190} /></span>
              <span className="hidden sm:block"><Hourglass fraction={sandFraction(p, now)} running={state === "running"} size={260} /></span>
            </motion.button>
          ) : (
            <SleepChain marks={marks} promise={p} today={today} img={img} bedImg={bedImg} say={say} />
          )}
          {p.kind === "timer" ? (
            <div className="flex flex-col items-center gap-2">
              <p className="text-center text-3xl font-semibold">{p.label}</p>
              <p role="status" className="promise-card-later rounded-full px-4 py-2 text-center text-xl font-semibold">{timerText(p, now, true)}</p>
              {state === "due" && onQueueNext ? <DueQueueButton promise={p} img={img} onQueueNext={async (x) => { const ok = await onQueueNext(x); if (ok) onClose(); return ok; }} /> : null}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** TEACCH change card: the old wish greyed and struck through, the replacement glowing beside it. */
function ReplacedView({ promise: p, imageUrlByConcept, onClose }: { promise: WishPromise; imageUrlByConcept: Map<string, string | null | undefined>; onClose: () => void }) {
  const { t } = useTranslation(["live"]);
  const oldImg = p.conceptId ? imageUrlByConcept.get(p.conceptId) ?? undefined : undefined;
  const newImg = p.replacementConceptId ? imageUrlByConcept.get(p.replacementConceptId) ?? undefined : undefined;
  const bearSay = useBearSay();
  const hearPause = () => {
    pulseElijaHaptics(10);
    const line = pauseBearLine(p);
    bearSay(line.key, line.vars, "bear");
  };
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[230] flex flex-col items-center justify-center gap-6 overflow-y-auto bg-elija-void/95 p-6 text-elija-foreground focus:outline-none">
          <Dialog.Title className="sr-only">{p.replacementLabel ?? p.label}</Dialog.Title>
          <button type="button" onClick={onClose} aria-label={t("live:promise.close")} className="focus-ring absolute right-4 top-4 flex h-12 w-12 items-center justify-center rounded-full bg-elija-panel">
            <X className="h-6 w-6" aria-hidden />
          </button>
          {p.kind === "pause" ? (
            <figure className="promise-card-pause relative flex flex-col items-center gap-3 rounded-[2.5rem] p-5">
              <button type="button" onClick={hearPause} aria-label={t(pauseBearLine(p).key, pauseBearLine(p).vars)} className="focus-ring relative h-48 w-48 overflow-hidden rounded-3xl saturate-50 sm:h-64 sm:w-64">
                <KidConceptImage src={oldImg} fallback={<span className="text-6xl">⭐</span>} className="h-full w-full rounded-3xl" innerRoundedClassName="rounded-3xl" />
              </button>
              <span className="absolute right-2 top-2"><WishStatusBadge kind="pause" size="lg" /></span>
              <figcaption className="text-3xl font-semibold">{p.label}</figcaption>
              <p className="max-w-xs text-center text-lg leading-relaxed">{t(pauseBearLine(p).key, pauseBearLine(p).vars)}</p>
            </figure>
          ) : (
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <figure className="relative flex flex-col items-center gap-2 opacity-50 grayscale">
              <span className="relative h-36 w-36 overflow-hidden rounded-3xl sm:h-48 sm:w-48">
                <KidConceptImage src={oldImg} fallback={<span className="text-5xl">⭐</span>} className="h-full w-full rounded-3xl" innerRoundedClassName="rounded-3xl" />
                <span aria-hidden className="absolute left-[-10%] top-1/2 h-2 w-[120%] -rotate-[30deg] rounded-full bg-elija-foreground" />
              </span>
              <figcaption className="text-xl font-semibold line-through">{p.label}</figcaption>
            </figure>
            <motion.figure initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.6 }} className="promise-card-later flex flex-col items-center gap-2 rounded-[2.5rem] p-4">
              <span className="h-48 w-48 overflow-hidden rounded-3xl sm:h-64 sm:w-64">
                <KidConceptImage src={newImg} fallback={<span className="text-6xl">⭐</span>} className="h-full w-full rounded-3xl" innerRoundedClassName="rounded-3xl" />
              </span>
              <figcaption className="text-3xl font-semibold">{p.replacementLabel}</figcaption>
            </motion.figure>
          </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * Sleep chain: one row per day, top to bottom on phones (nothing hidden off-screen),
 * left to right on wide screens. Every day before the goal ends with the familiar
 * "Schlafen im Bett" card — the child counts real beds, not abstract moons.
 */
function SleepChain({ marks, promise: p, today, img, bedImg, say }: { marks: CalendarMark[]; promise: WishPromise; today: string; img?: string; bedImg?: string; say: ReturnType<typeof useBearSay> }) {
  const { t } = useTranslation(["live"]);
  const days = p.targetDate ? sleepChain(today, p.targetDate) : [today];
  return (
    <ol className="flex w-full max-w-md flex-col items-stretch gap-2 md:max-w-none md:flex-row md:justify-center md:gap-3">
      {days.map((d, i) => {
        const last = i === days.length - 1;
        const wd = weekdayOf(d);
        const dayName = i === 0 ? t("live:promise.today") : t(`live:promise.weekday.${wd}`);
        const speak = () => {
          pulseElijaHaptics(10);
          if (last) say("live:promise.bear.day", { label: p.label, count: i, weekday: wd });
          else say(i === 0 ? "live:promise.bear.chainToday" : "live:promise.bear.chainDay", { weekday: wd, count: i });
        };
        if (last) {
          return (
            <li key={d}>
              <motion.button type="button" data-promise-bear-target="" layoutId={`promise-${p.id}`} onClick={speak} className="focus-ring promise-card-future flex w-full items-center gap-4 rounded-[2rem] p-3 md:w-56 md:flex-col md:p-4">
                <span className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl md:h-44 md:w-44">
                  <KidConceptImage src={img} fallback={<span className="text-5xl">⭐</span>} className="h-full w-full rounded-2xl" innerRoundedClassName="rounded-2xl" />
                </span>
                <span className="flex min-w-0 flex-col items-start gap-1 md:items-center">
                  <span className="text-2xl font-bold">{dayName}</span>
                  <span className="text-xl font-semibold">{p.label}</span>
                  {p.targetTime ? <span className="text-lg">{p.targetTime}</span> : null}
                </span>
              </motion.button>
            </li>
          );
        }
        return (
          <li key={d} className="flex flex-col items-center md:flex-row">
            <button type="button" onClick={speak} className="focus-ring flex w-full items-center gap-3 rounded-3xl border border-elija-line bg-elija-panel p-2 pr-3 md:w-40 md:flex-col md:p-3">
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1 md:items-center">
                <span className="text-xl font-semibold">{dayName}</span>
                <DayKindBadge kind={schoolDayKind(d, marks).kind} />
              </span>
              <span className="flex shrink-0 flex-col items-center gap-1">
                <span className="h-16 w-16 overflow-hidden rounded-2xl md:h-20 md:w-20">
                  <KidConceptImage src={bedImg} fallback={<span className="flex h-full w-full items-center justify-center"><Moon className="h-8 w-8" aria-hidden /></span>} className="h-full w-full rounded-2xl" innerRoundedClassName="rounded-2xl" />
                </span>
                <span className="text-base font-semibold">{t("live:promise.sleepN", { count: i + 1 })}</span>
              </span>
            </button>
            <span aria-hidden className="my-1 h-4 w-1 rounded-full bg-elija-line md:mx-1 md:my-0 md:h-1 md:w-4" />
          </li>
        );
      })}
    </ol>
  );
}

const DAY_KIND_ICON: Record<SchoolDayKind, typeof Sun> = { school: Backpack, school_holiday: Sun, public_holiday: PartyPopper, weekend: Home };

/** Small school/holiday marker so the chain shows the week's rhythm, not just a count. */
export function DayKindBadge({ kind }: { kind: SchoolDayKind }) {
  const { t } = useTranslation(["live"]);
  const Icon = DAY_KIND_ICON[kind];
  return (
    <span className="flex items-center gap-1 rounded-full bg-elija-panel px-2 py-0.5 text-sm font-semibold text-elija-foreground">
      <Icon className="h-4 w-4" aria-hidden />{t(`live:promise.dayKind.${kind}`)}
    </span>
  );
}

/** Sand ran through: the child adds the promised activity as the next card. */
function DueQueueButton({ promise: p, img, onQueueNext, compact = false }: { promise: WishPromise; img?: string; onQueueNext: (p: WishPromise) => Promise<boolean>; compact?: boolean }) {
  const { t } = useTranslation(["live"]);
  const [busy, setBusy] = useState(false);
  return (
    <motion.button
      type="button"
      disabled={busy}
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileTap={{ scale: 0.95 }}
      onClick={async () => {
        if (busy) return;
        pulseElijaHaptics(14);
        setBusy(true);
        try { await onQueueNext(p); } finally { setBusy(false); }
      }}
      aria-label={t("live:promise.kidQueueNext", { label: p.label })}
      className={cn("focus-ring promise-due-glow flex shrink-0 items-center gap-2 rounded-3xl bg-emerald-500 text-emerald-950", compact ? "min-h-11 flex-col p-1.5 md:flex-row md:p-2 md:pr-4" : "min-h-16 p-2 pr-6")}
    >
      <span className={cn("relative shrink-0 overflow-hidden rounded-2xl bg-card", compact ? "h-12 w-12" : "h-14 w-14")}>
        <KidConceptImage src={img} fallback={<span className="text-2xl">⭐</span>} className="h-full w-full rounded-2xl" innerRoundedClassName="rounded-2xl" />
      </span>
      {busy ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden /> : <ListPlus className="h-7 w-7" aria-hidden />}
      <span className={cn("font-semibold leading-tight", compact ? "text-sm" : "text-xl")}>{t("live:promise.kidQueueNextShort")}</span>
    </motion.button>
  );
}

/**
 * Status pill on a talker tile: the round bear chip ("already talked about")
 * + the answer's symbol, in the same colour as the plan pills.
 */
export function WishStatusBadge({ kind, size = "md" }: { kind: "timer" | "day" | "replace" | "pause"; size?: "md" | "lg" }) {
  const { t } = useTranslation(["live"]);
  const Icon = kind === "timer" ? HourglassGlyph : kind === "day" ? CalendarDays : kind === "replace" ? Repeat : CirclePause;
  const tone = kind === "timer" ? "promise-card-later" : kind === "day" ? "promise-card-future" : kind === "replace" ? "talk-pill-replace" : "promise-card-pause";
  /* Same square card as the phone promise card in the day plan — no bear chip. */
  const box = size === "lg" ? "h-16 w-16 rounded-2xl" : "h-12 w-12 rounded-xl";
  return (
    <span role="img" data-wish-badge={kind} aria-label={t(`live:promise.badge.${kind}`)} className={`${tone} flex ${box} items-center justify-center shadow-lg`}>
      <Icon className={size === "lg" ? "h-9 w-9" : "h-7 w-7"} strokeWidth={2.25} aria-hidden />
    </span>
  );
}
