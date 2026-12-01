/**
 * KidMessageBubbles — the child's sentences inside the day's protocol.
 *
 * The live plan is plan AND conversation: a sentence hangs at the card it
 * belongs to, with its time and the energy it booked. Two sentences stand open;
 * a burst becomes one horizontally scrollable rail that a parent can expand —
 * the same principle as the tag rail in the activity editor, so a talkative
 * afternoon never makes the day unusable.
 */
import { useState, type ReactNode } from "react";
import { WishPromiseDrawer, type PromiseDrawerMode } from "@/components/live/WishPromiseDrawer";
import { useWishPromises } from "@/lib/kid/useWishPromises";
import { effectivePromise } from "@elija-os/core/kid/promisePlan";
import { berlinDay } from "@elija-os/core/kid/wishPromise";
import { useLiveState } from "@/lib/live/liveStateContext";
import { gentleNoForMessage, type WishPromise } from "@elija-os/core/kid/wishPromise";
import { messagePillTone, planMessagePill, type MessagePillAction } from "@elija-os/core/kid/messagePill";
import { toast } from "sonner";
import { saveAutoLogAnswerFn } from "@/server/autolog.functions";
import { requestEnergyAccountPane } from "@/lib/energy/accountPaneBus";
import { useTalkFoodLookup, type TalkFood } from "@/components/live/useTalkFoodLookup";
import { AlertTriangle, Brain, CirclePause, CalendarDays, Check, Hourglass as HourglassIcon, RotateCcw, ChevronDown, ChevronUp, Heart, ListPlus, Loader2, Megaphone, MessageCircleWarning, Mic, Play, Volume2, VolumeX, X } from "lucide-react";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { TalkSpeakingWave } from "@/components/kid/TalkSpeakingWave";
import { useTalkerAudioResolver } from "@/components/live/ParentTalkerAudio";
import { markTalkerHandled, playTalkerSentence, setParentTalkerMuted, useParentTalkerState } from "@/lib/kid/parentTalkerPlayer";
import { unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";
import { useServerFn } from "@tanstack/react-start";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { getParentAudioUrlFn } from "@/lib/kid/parentTalk.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { enqueueElijaSpeech, playElijaSpeech } from "@/lib/audio/elijaAudio";
import { stopClipPlayback } from "@/lib/voice/useClipPlayback";
import { useTranslation } from "react-i18next";

import type { KidMessage } from "@elija-os/core/kid/childMessages";
import { groupKidMessages, shortenSentence, stackRepeatedMessages } from "@elija-os/core/kid/messageGroup";
import { ChevronDown as StackChevron, Layers as StackIcon } from "lucide-react";
import { localizeKidSentence } from "@elija-os/core/talk/localizeKidSentence";
import { useLocalizedContent } from "@/lib/i18n/useLocalizedContent";
import { Button } from "@/components/ui/button";
import { CompactExpandButton } from "@/components/live/CompactExpandButton";
import { EnergyBookingPill } from "@/components/energy/EnergyBookingPill";
import { cn } from "@/lib/utils";

function timeLabel(iso: string, locale: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

/** The booked points, shown exactly like on the energy card and clickable. */
function EnergyPill({
  points,
  label,
  undoLabel,
  onUndo,
}: {
  points: number;
  label: string;
  undoLabel?: string;
  onUndo?: () => void;
}) {
  return <EnergyBookingPill points={points} label={label} undoLabel={undoLabel} onUndo={onUndo} />;
}

/** Replays a parent voice message in Live (signed URL fetched on tap). */
function ParentAudioPlay({ id }: { id: string }) {
  const { t } = useTranslation(["live"]);
  const fetchUrl = useServerFn(getParentAudioUrlFn);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  if (expired) return <span className="shrink-0 text-sm text-foreground/80">{t("live:parentTalk.bubble.expired")}</span>;
  return (
    <button
      type="button"
      aria-label={t("live:parentTalk.parent.listen")}
      disabled={busy}
      onClick={async (event) => {
        event.stopPropagation();
        setBusy(true);
        try {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) return;
          const res = await fetchUrl({ data: { accessToken, messageId: id } });
          if (res.expired) setExpired(true);
          else if (res.url) {
            // Replays wait for the current sentence, never overwrite it.
            stopClipPlayback();
            const url = res.url;
            const allowed = (): "allowed" | "muted" | "skipped" => document.documentElement.classList.contains("kid-parent-hidden") ? "skipped" : window.localStorage.getItem("elija.parentTalker.muted") === "1" ? "muted" : "allowed";
            await enqueueElijaSpeech({
              owner: {}, kind: "parent_audio", allowed,
              event: { kind: "parent_audio", source: "parent", trigger: "history_replay", text: null },
              play: (signal) => playElijaSpeech(signal, async () => url, { allowed }),
            });
          }
        } catch {
          /* replay is best effort */
        } finally {
          setBusy(false);
        }
      }}
      className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-foreground/15"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4" fill="currentColor" aria-hidden />}
    </button>
  );
}

/** Replay + device mute for the child's own sentence (parent device only). */
function ChildVoiceControls({ id, sentence, withMute = true, vertical = false }: { id: string; sentence: string; withMute?: boolean; vertical?: boolean }) {
  const { t } = useTranslation(["live"]);
  const { playingId } = useParentTalkerState();
  const resolver = useTalkerAudioResolver();
  const playing = playingId === id;
  return (
    <span className={vertical ? "talk-glass-pill flex shrink-0 flex-col items-center gap-0.5 rounded-full p-1" : "ml-auto flex shrink-0 items-center gap-1"}>
      {playing && !vertical ? <TalkSpeakingWave active label={t("live:parentTalker.playing")} className="h-5" /> : null}
      <button
        type="button"
        aria-label={t("live:parentTalker.listen")}
        onClick={(event) => {
          event.stopPropagation();
          unlockElijaMediaChannel();
          markTalkerHandled([id]);
          void playTalkerSentence(id, resolver(id), sentence);
        }}
        className={cn("focus-ring flex h-11 w-11 items-center justify-center rounded-full text-foreground", vertical ? "bg-foreground/20" : "bg-foreground/15")}
      >
        {playing && vertical ? <TalkSpeakingWave active label={t("live:parentTalker.playing")} className="h-4" /> : playing ? <Volume2 className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" fill="currentColor" aria-hidden />}
      </button>
      {withMute ? <TalkerMuteToggle /> : null}
    </span>
  );
}

export type WishConcept = { conceptId: string; conceptKey?: string | null; label: string; glyph?: string | null };

/**
 * One horizontal glass pill per child sentence, never more than two slots
 * (`planMessagePill`) so the bubble keeps its play+mute height. Extra actions
 * float in a small glass menu below the pill — the bubble never grows, so the
 * plan underneath never jumps.
 */
/** Joy sentence / bear answer of a promised wish: white pill, activity picture + calendar (or hourglass). */
function PromiseChatPill({ promise: raw, concept, promises, childName, replacementOptions, onQueueReplacement }: { promise: WishPromise | null; concept: WishConcept | null; promises?: ReturnType<typeof useWishPromises>; childName?: string; replacementOptions?: WishConcept[]; onQueueReplacement?: (c: WishConcept) => Promise<boolean> | void }) {
  const [open, setOpen] = useState(false);
  // On its day a calendar promise is a running hourglass — same rule as Kid View.
  const promise = raw ? effectivePromise(raw, berlinDay(Date.now())) : null;
  const Icon = promise?.kind === "timer" ? HourglassIcon : CalendarDays;
  const conceptId = concept?.conceptId ?? promise?.conceptId ?? null;
  const drawerConcept: WishConcept | null = conceptId ? { conceptId, label: concept?.label ?? promise?.label ?? "", glyph: concept?.glyph ?? null } : null;
  const editable = !!(raw && raw.status === "active" && promises && drawerConcept);
  return (
    <>
      <button type="button" disabled={!editable} onClick={() => setOpen(true)} aria-label={promise?.label ?? concept?.label ?? ""} className={cn("flex shrink-0 items-center gap-0.5 rounded-full p-0.5 transition-transform active:scale-95", promise?.kind === "timer" ? "promise-card-later" : "talk-pill-future")}>
        {conceptId ? (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-card" title={concept?.label ?? promise?.label}>
            <UniversalIcon source={{ kind: "concept", conceptId, fallbackGlyph: concept?.glyph ?? null }} size="sm" crop className="h-full w-full" />
          </span>
        ) : null}
        <span className="flex h-11 w-11 items-center justify-center rounded-full"><Icon className="h-5 w-5" aria-hidden /></span>
      </button>
      {editable && open ? (
        <WishPromiseDrawer open mode="manage" concept={drawerConcept!} messageId={raw!.messageId ?? ""} promise={raw} onOpenChange={(o) => { if (!o) setOpen(false); }} create={promises!.create} update={promises!.update} history={promises!.list} childName={childName} replacementOptions={replacementOptions} onQueueReplacement={onQueueReplacement} />
      ) : null}
    </>
  );
}

function MessagePill({ id, sentence, loggedEntryId, voice, concept: wishConcept, food, energy, childName, onQueue, promise, promises, replacementOptions, onQueueReplacement, declined, onMenuOpenChange }: { declined?: WishPromise | null; replacementOptions?: WishConcept[]; onQueueReplacement?: (c: WishConcept) => Promise<boolean> | void; promise?: WishPromise | null; promises?: ReturnType<typeof useWishPromises>; id: string; sentence: string; loggedEntryId?: string | null; voice: boolean; concept: WishConcept | null; food?: TalkFood | null; energy?: { points: number; onUndo?: () => void } | null; childName?: string; onQueue?: () => Promise<boolean> | void; onMenuOpenChange?: (open: boolean) => void }) {
  const { t } = useTranslation(["live"]);
  const { playingId, muted } = useParentTalkerState();
  const resolver = useTalkerAudioResolver();
  const saveAnswer = useServerFn(saveAutoLogAnswerFn);
  const [open, setOpenState] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const setOpen = (next: boolean) => { setOpenState(next); onMenuOpenChange?.(next); };
  const [drawer, setDrawer] = useState<PromiseDrawerMode | null>(null);
  const [queue, setQueue] = useState<"idle" | "busy" | "done">("idle");
  const [log, setLog] = useState<{ busy: boolean; entryId: string | null }>({ busy: false, entryId: loggedEntryId ?? null });
  const [seenLinked, setSeenLinked] = useState(loggedEntryId ?? null);
  if ((loggedEntryId ?? null) !== seenLinked && !log.busy) {
    setSeenLinked(loggedEntryId ?? null);
    setLog({ busy: false, entryId: loggedEntryId ?? null });
  }
  /* Gentle no answered: the pill turns yellow and shows the alternative's picture. */
  const altConcept: WishConcept | null = declined && wishConcept
    ? replacementOptions?.find((c) => c.conceptId === declined.replacementConceptId) ?? { ...wishConcept, conceptId: declined.replacementConceptId ?? wishConcept.conceptId, label: declined.replacementLabel ?? wishConcept.label }
    : null;
  const concept = altConcept ?? wishConcept;
  const playing = playingId === id;
  const logged = log.entryId != null;
  const available: MessagePillAction[] = [];
  const picture = concept || food?.imageUrl ? true : false;
  if (energy) available.push("energy");
  if (energy?.onUndo) available.push("undoEnergy");
  if (picture) available.push("picture");
  if (food) available.push("log");
  else if (concept && onQueue && !declined) available.push("queue");
  if (!food && concept && promises) {
    if (promise) available.push("promise");
    else if (!declined) available.push("later", "future");
  }
  if (!food && concept && promises && !declined && replacementOptions?.length) available.push("replace");
  if (!food && concept && promises && !declined && !promise) available.push("pause");
  if (voice) available.push("play", "mute");
  if (!available.length) return null;
  const layout = planMessagePill(available);
  const tone = messagePillTone({ energyPoints: energy?.points ?? null, logged, queued: queue === "done", promise: promise?.kind ?? null, replaced: !!declined });
  const play = () => {
    unlockElijaMediaChannel();
    markTalkerHandled([id]);
    void playTalkerSentence(id, resolver(id), sentence);
  };
  const runQueue = async () => {
    if (!onQueue) return;
    setQueue("busy");
    try {
      const ok = await onQueue();
      setQueue(ok === false ? "idle" : "done");
      if (ok !== false) {
        setOpen(false);
        // Pulled forward: the waiting hourglass / day promise is fulfilled.
        if (promise && promises) void promises.update(promise.id, { status: "done" });
      }
    } catch {
      setQueue("idle");
    }
  };
  const runLog = async () => {
    if (!food || log.busy) return;
    setLog((l) => ({ ...l, busy: true }));
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("no-token");
      const res = await saveAnswer({ data: { accessToken, kind: "food", optionKey: food.key, desired: logged ? "off" : "on", entryId: log.entryId, messageId: id } });
      setLog({ busy: false, entryId: res.state === "on" ? res.entryId : null });
      setOpen(false);
    } catch {
      setLog((l) => ({ ...l, busy: false }));
      toast.error(t("live:kidMessages.logFailed"));
    }
  };
  const slot = "focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground";
  const circle = (extra?: string) => cn(slot, "bg-foreground/20", extra);
  /* Each menu icon wears the colour its answer gives the pill. */
  const ACCENT: Partial<Record<MessagePillAction, string>> = {
    queue: "bg-emerald-500/25 text-emerald-300", later: "bg-amber-500/25 text-amber-300", future: "bg-sky-400/25 text-sky-100",
    log: "bg-emerald-400/25 text-emerald-300", replace: "bg-yellow-400/25 text-yellow-200", pause: "bg-slate-200/45 text-white ring-1 ring-white/25",
    undoEnergy: energy && energy.points < 0 ? "bg-rose-500/25 text-rose-300" : "bg-emerald-500/25 text-emerald-300",
    promise: promise?.kind === "pause" ? "bg-slate-200/45 text-white ring-1 ring-white/25" : promise?.kind === "day" ? "bg-sky-400/25 text-sky-100" : "bg-amber-500/25 text-amber-300",
  };
  const accent = (a: MessagePillAction) => cn(slot, ACCENT[a] ?? "bg-foreground/20");
  const signed = energy ? `${energy.points < 0 ? "−" : "+"}${Math.abs(energy.points)}` : "";
  const render = (action: MessagePillAction, inMenu: boolean) => {
    const stop = (fn: () => void) => (event: { stopPropagation: () => void }) => { event.stopPropagation(); fn(); if (inMenu && action !== "log" && action !== "queue") setOpen(false); };
    const label = (text: string) => (inMenu ? <span className="min-w-0 pr-3 text-base leading-snug text-foreground">{text}</span> : null);
    const rowCls = inMenu ? "focus-ring flex min-h-11 w-full items-center gap-2 rounded-full pr-1 text-left hover:bg-foreground/10 active:bg-foreground/15" : "";
    switch (action) {
      case "energy":
        return (
          <button key="energy" type="button" aria-label={t("live:kidMessages.energyBooked", { value: `${signed} %` })} onClick={(event) => { event.stopPropagation(); requestEnergyAccountPane(energy!.points < 0 ? "minus" : "plus"); }} className={cn(slot, "w-auto min-w-11 bg-foreground/15 px-2 text-sm font-semibold tabular-nums")}>
            {signed}<span className="text-sm font-semibold">%</span>
          </button>
        );
      case "picture":
        return (
          <span key="picture" className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-card" title={concept?.label ?? food?.label}>
            {concept ? (
              <UniversalIcon source={{ kind: "concept", conceptId: concept.conceptId, fallbackGlyph: concept.glyph ?? null }} size="sm" crop className="h-full w-full" />
            ) : (
              <img src={food!.imageUrl!} alt={food!.label} className="h-full w-full object-cover" loading="lazy" />
            )}
          </span>
        );
      case "undoEnergy":
        return (
          <button key="undoEnergy" type="button" aria-label={t("live:kidMessages.energyUndo")} onClick={stop(() => energy?.onUndo?.())} className={rowCls}>
            <span className={accent("undoEnergy")}><RotateCcw className="h-4 w-4" aria-hidden /></span>
            {label(t("live:kidMessages.energyUndo"))}
          </button>
        );
      case "log": {
        const text = logged ? t("live:kidMessages.logUndo") : t(food?.isDrink ? "live:kidMessages.logDrank" : "live:kidMessages.logAte", { name: childName ?? "" });
        return (
          <button key="log" type="button" disabled={log.busy} aria-label={text} onClick={stop(() => void runLog())} className={rowCls}>
            <span className={accent("log")}>
              {log.busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : logged ? <RotateCcw className="h-4 w-4" aria-hidden /> : <Brain className="h-4 w-4" aria-hidden />}
            </span>
            {label(text)}
          </button>
        );
      }
      case "play":
        return (
          <button key="play" type="button" aria-label={t("live:parentTalker.listen")} onClick={stop(play)} className={inMenu ? rowCls : circle()}>
            <span className={cn(slot, inMenu && "bg-foreground/20")}>
              {playing ? <TalkSpeakingWave active label={t("live:parentTalker.playing")} className="h-4" /> : <Play className="h-4 w-4" fill="currentColor" aria-hidden />}
            </span>
            {label(t("live:parentTalker.listen"))}
          </button>
        );
      case "mute":
        return (
          <button key="mute" type="button" aria-pressed={muted} aria-label={muted ? t("live:parentTalker.unmute") : t("live:parentTalker.mute")} onClick={stop(() => setParentTalkerMuted(!muted))} className={inMenu ? rowCls : slot}>
            <span className={cn(slot, inMenu && "bg-foreground/20")}>{muted ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}</span>
            {label(muted ? t("live:parentTalker.unmute") : t("live:parentTalker.mute"))}
          </button>
        );
      case "later":
      case "future":
      case "promise": {
        const text = action === "later" ? t("live:promise.parent.later") : action === "future" ? t("live:promise.parent.future") : t("live:promise.parent.manage");
        const Icon = action === "promise" && promise?.kind === "pause" ? CirclePause : action === "future" || (action === "promise" && promise?.kind === "day") ? CalendarDays : HourglassIcon;
        return (
          <button key={action} type="button" aria-label={text} onClick={stop(() => setDrawer(action === "promise" ? "manage" : action === "later" ? "timer" : "day"))} className={rowCls}>
            <span className={accent(action)}><Icon className="h-5 w-5" aria-hidden /></span>
            {label(text)}
          </button>
        );
      }
      case "replace":
        return (
          <button key="replace" type="button" aria-label={t("live:promise.parent.replace")} onClick={stop(() => setDrawer("gentle"))} className={rowCls}>
            <span className={accent("replace")}><MessageCircleWarning className="h-5 w-5" aria-hidden /></span>
            {label(t("live:promise.parent.replace"))}
          </button>
        );
      case "pause":
        return (
          <button key="pause" type="button" aria-label={t("live:promise.parent.pauseAction")} onClick={stop(() => setDrawer("pause"))} className={rowCls}>
            <span className={accent("pause")}><CirclePause className="h-5 w-5" aria-hidden /></span>
            {label(t("live:promise.parent.pauseAction"))}
          </button>
        );
      case "queue":
        return (
          <button key="queue" type="button" disabled={queue === "busy" || queue === "done"} aria-label={queue === "done" ? t("live:kidMessages.queuedNext", { label: concept?.label ?? "" }) : t("live:kidMessages.queueNext")} onClick={stop(() => void runQueue())} className={rowCls}>
            <span className={accent("queue")}>
              {queue === "busy" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : queue === "done" ? <Check className="h-4 w-4" aria-hidden /> : <ListPlus className="h-5 w-5" aria-hidden />}
            </span>
            {label(queue === "done" ? t("live:kidMessages.queuedNext", { label: concept?.label ?? "" }) : t("live:kidMessages.queueNext"))}
          </button>
        );
    }
  };
  const toneCls = tone === "energyPlus" ? "value-energy-plus" : tone === "energyMinus" ? "value-energy-minus" : tone === "logged" || tone === "queued" ? "talk-pill-logged" : tone === "later" ? "talk-pill-later" : tone === "future" ? "talk-pill-future" : tone === "replaced" ? "talk-pill-replace" : tone === "paused" ? "talk-pill-paused" : "talk-glass-pill";
  const done = queue === "done" || logged;
  const DoneIcon = declined ? MessageCircleWarning : queue === "done" ? ListPlus : promise?.kind === "pause" ? CirclePause : promise?.kind === "timer" ? HourglassIcon : promise?.kind === "day" ? CalendarDays : Check;
  return (
    <span className="shrink-0">
      <span className={cn(toneCls, "flex items-center gap-0.5 rounded-full p-0.5")}>
        {layout.inline.map((a) => render(a, false))}
        {layout.menu.length ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={t("live:kidMessages.moreActions")}
            onClick={(event) => {
              event.stopPropagation();
              if (open) { setOpen(false); return; }
              const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
              const toolboxBottom = document.querySelector<HTMLElement>("[data-planner-toolbox]")?.getBoundingClientRect().bottom ?? 0;
              const spaceBelow = window.innerHeight - r.bottom;
              const spaceAbove = r.top - toolboxBottom;
              setOpenUp(spaceBelow < 260 && spaceAbove > spaceBelow);
              setOpen(true);
            }}
            className={slot}
          >
            {(done || promise || declined) && !open ? <DoneIcon className="h-4 w-4" aria-hidden /> : open ? <ChevronUp className="h-5 w-5" aria-hidden /> : <ChevronDown className="h-5 w-5" aria-hidden />}
          </button>
        ) : null}
      </span>
      {concept && promises && drawer ? (
        <WishPromiseDrawer open mode={drawer} concept={concept} messageId={id} promise={promise ?? null} onOpenChange={(o) => { if (!o) setDrawer(null); }} create={promises.create} update={promises.update} replacementOptions={replacementOptions} onQueueReplacement={onQueueReplacement} history={promises.list} childName={childName} />
      ) : null}
      {declined ? <span className="sr-only" role="status">{t("live:promise.parent.gentleChosen", { replacement: declined.replacementLabel ?? "" })}</span> : null}
      {logged ? <span className="sr-only" role="status">{t(food?.isDrink ? "live:kidMessages.loggedDrink" : "live:kidMessages.loggedFood")}</span> : null}
      {open && layout.menu.length ? (
        <>
          <span className="fixed inset-0 z-20" aria-hidden onClick={(event) => { event.stopPropagation(); setOpen(false); }} />
          <span role="menu" className={cn("talk-menu-glass absolute right-0 z-30 flex w-max max-w-full flex-col gap-1 rounded-[1.6rem] p-1.5", openUp ? "bottom-full mb-1" : "top-full mt-1")}>
            {layout.menu.map((a) => render(a, true))}
          </span>
        </>
      ) : null}
    </span>
  );
}

/** Per-device talker mute — reused in the Live bar so it works before any sentence. */
export function TalkerMuteToggle({ className }: { className?: string }) {
  const { t } = useTranslation(["live"]);
  const { muted } = useParentTalkerState();
  return (
      <button
        type="button"
        aria-pressed={muted}
        aria-label={muted ? t("live:parentTalker.unmute") : t("live:parentTalker.mute")}
        title={muted ? t("live:parentTalker.unmute") : t("live:parentTalker.mute")}
        onClick={(event) => {
          event.stopPropagation();
          setParentTalkerMuted(!muted);
        }}
        className={cn("focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-foreground/10", className)}
      >
        {muted ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}
      </button>
  );
}

export function KidMessageBubbles({
  messages,
  childName,
  childPhotoUrl,
  onDismiss,
  onUndoEnergy,
  resolveWishConcept,
  onQueueWish,
  replacementOptions,
}: {
  /** Family activities offered as a replacement when a promise cannot happen. */
  replacementOptions?: WishConcept[];
  /** Finds the activity a "Ich möchte …" sentence is about (display only). */
  resolveWishConcept?: (msg: KidMessage) => WishConcept | null;
  /** Parent puts that activity right after Now. */
  onQueueWish?: (concept: WishConcept) => Promise<boolean> | void;
  messages: KidMessage[];
  childName?: string;
  childPhotoUrl?: string | null;
  onDismiss?: (id: string) => void;
  /** Parent takes back the energy this sentence booked. */
  onUndoEnergy?: (id: string) => void;
}) {
  const { t, i18n } = useTranslation(["live"]);
  const { tl } = useLocalizedContent();
  // Chat-first: every sentence stands open by default; the parent may collapse.
  const [expanded, setExpanded] = useState(true);
  // Back-to-back repeats fold into one stack; the parent can unfold each one.
  const [openStacks, setOpenStacks] = useState<Set<string>>(() => new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const group = groupKidMessages(messages, { expanded });
  const resolveFood = useTalkFoodLookup();
  const { familyId } = useLiveState();
  const promises = useWishPromises(familyId);
  if (!messages.length) return null;

  const portrait = (size: "sm" | "md", msg?: KidMessage) =>
    msg && msg.sender !== "child" ? (
      <span className={cn("relative z-10 flex shrink-0 overflow-hidden rounded-full ring-2 ring-white/70 ring-offset-2 ring-offset-sky-950/60", size === "md" ? "h-9 w-9 sm:h-10 sm:w-10" : "h-6 w-6")}>
        {msg.sender === "bear" ? (
          <BearPersonaAvatar size={size === "md" ? 44 : 24} shape="circle" className="h-full w-full" />
        ) : msg.senderAvatarUrl ? (
          <img src={msg.senderAvatarUrl} alt={msg.senderName ?? ""} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <span className="flex h-full w-full items-center justify-center bg-app-control text-foreground"><Mic className="h-4 w-4" aria-hidden /></span>
        )}
      </span>
    ) : (
    <span
      className={cn(
        "relative z-10 flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-sky-500/30 text-sky-50 ring-2 ring-white/70 ring-offset-2 ring-offset-sky-950/60",
        size === "md" ? "h-9 w-9 sm:h-10 sm:w-10" : "h-6 w-6",
      )}
    >
      {childPhotoUrl ? (
        <img
          src={childPhotoUrl}
          alt={childName ?? ""}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <Heart className={size === "md" ? "h-5 w-5" : "h-3.5 w-3.5"} aria-hidden />
      )}
    </span>
    );

  /* Every signal the child can send reads with its own short label, so the
     parent row distinguishes a pause from a wish at a glance. */
  const KIND_LABEL_KEYS: Partial<Record<KidMessage["kind"], string>> = {
    refuse: "live:kidMessages.kindRefuse",
    want: "live:kidMessages.kindWant",
    pause: "live:kidMessages.kindPause",
    continue: "live:kidMessages.kindContinue",
    help: "live:kidMessages.kindHelp",
    delay: "live:kidMessages.kindDelay",
    flow: "live:kidMessages.kindFlow",
  };

  const kindSuffix = (msg: KidMessage) => {
    if (msg.sender !== "child") {
      const who = msg.sender === "bear" ? t("live:parentTalk.bubble.bear") : t("live:parentTalk.bubble.voice");
      return ` · ${who}${msg.delivery ? ` · ${t(`live:parentTalk.status.${msg.delivery}`)}` : ""}`;
    }
    const key = KIND_LABEL_KEYS[msg.kind];
    return key ? ` · ${t(key)}` : "";
  };

  const stackRender = (renderOne: (msg: KidMessage) => ReactNode) =>
    stackRepeatedMessages(group.messages).flatMap((stack) => {
      if (stack.count < 2) return stack.all.map(renderOne);
      const key = stack.all[0]!.id;
      const open = openStacks.has(key);
      const toggle = (
        <div key={`stack-${key}`} className="flex justify-center">
          <button
            type="button"
            aria-expanded={open}
            aria-label={t(open ? "live:kidMessages.stackCollapse" : "live:kidMessages.stackExpand")}
            onClick={() => setOpenStacks((cur) => { const next = new Set(cur); if (next.has(key)) next.delete(key); else next.add(key); return next; })}
            className="kid-stack-pill focus-ring inline-flex min-h-11 items-center gap-1 rounded-full bg-app-raised px-3 text-sm font-semibold text-foreground ring-1 ring-white/15 hover:bg-app-control"
          >
            <StackIcon className="h-3.5 w-3.5" aria-hidden />
            <span>{t("live:kidMessages.stackCount", { count: stack.count })}</span>
            <StackChevron className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        </div>
      );
      if (open) return [...stack.all.map(renderOne), toggle];
      // Closed: newest occurrence stays fully usable; the pill below carries the pile look.
      return [
        ...stack.unit.map(renderOne),
        toggle,
      ];
    });

  return (
    <div className="my-1 space-y-1">
      {group.layout === "rail" ? (
        /* Compact protocol strip: every sentence stays reachable, the plan keeps
           its vertical space. Scrolls sideways, expands on demand. */
        <div
          className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="list"
          aria-label={t("live:kidMessages.pillTitle", { name: childName ?? "" })}
        >
          {group.messages.map((msg) => (
            /* Surface, not one big button: the sentence area expands the group,
               the energy pill keeps its own 44px target and opens the
               minus/plus list exactly like in the open bubble. */
            <div
              key={msg.id}
              role="listitem"
              className={cn(msg.sender === "bear" ? "bubble-family flex-row-reverse" : msg.sender === "child" ? "bubble-kid" : "bubble-kid flex-row-reverse", "flex min-h-11 max-w-[18rem] shrink-0 snap-start items-center gap-2 rounded-full pr-2 pl-3")}
            >
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="focus-ring flex min-h-11 min-w-0 items-center gap-2 rounded-full text-left"
              >
                {portrait("sm", msg)}
                <span className="text-xs font-semibold uppercase tabular-nums tracking-wide text-muted-foreground">
                  {timeLabel(msg.createdAt, i18n.language)}
                </span>
                <span className="truncate text-base text-foreground">
                  {shortenSentence(localizeKidSentence(msg.sentence, i18n.language, (l) => tl(l) ?? l))}
                </span>
              </button>
              {msg.energyBooked != null ? (
                <EnergyPill
                  points={msg.energyBooked}
                  label={t("live:talk.energy.openAccount")}
                  undoLabel={t("live:talk.energy.undo")}
                  onUndo={onUndoEnergy ? () => onUndoEnergy(msg.id) : undefined}
                />
              ) : null}
              {msg.sender === "child" ? <ChildVoiceControls id={msg.id} sentence={msg.sentence} withMute={false} /> : null}
            </div>
          ))}

        </div>
      ) : (
        stackRender((msg) => (
          <div key={msg.id} className={cn("relative flex items-end gap-2", msg.sender !== "child" && "flex-row-reverse", openMenuId === msg.id && "z-[45]")}>
            {/* Portrait, not a colour blob: bright ring plus a dark offset so
                the face reads against the navy shell. */}
            {portrait("md", msg)}
            {/* A dark bubble dissolves into the dark Live shell, so the child's
                voice gets its own saturated sky surface (`bubble-kid` also flips
                the text tokens to light). */}
            {(() => {
              const wish = msg.sender === "child" ? resolveWishConcept?.(msg) ?? null : null;
              const voice = msg.sender === "child";
              const food = msg.sender === "child" && (msg.kind === "want" || msg.area === "food" || Boolean(msg.phraseId?.startsWith("talk.food."))) ? resolveFood(msg) : null;
              const pillEnergy = msg.sender === "child" && msg.energyBooked != null ? { points: msg.energyBooked, onUndo: onUndoEnergy ? () => onUndoEnergy(msg.id) : undefined } : null;
              return (
            <div
              className={cn(
                "flex min-w-0 max-w-full flex-1 items-center gap-2 sm:flex-none sm:max-w-xl",
                msg.sender === "bear" ? "bubble-family" : "bubble-kid",
                msg.sender !== "child" && "chat-bubble-right",
                "chat-bubble relative px-3 py-2",
                msg.urgency === "urgent" && "ring-2 ring-destructive",
                msg.urgency === "important" && "ring-2 ring-primary",
              )}
            >
              <div className="min-w-0 flex-1">
              {msg.urgency === "urgent" || msg.urgency === "important" ? (
                <p className="mb-0.5 flex items-center gap-1 text-sm font-semibold text-foreground">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                  {t(
                    msg.urgency === "urgent"
                      ? "live:kidMessages.urgent"
                      : "live:kidMessages.important",
                  )}
                </p>
              ) : null}
              <p className="flex items-center gap-1.5 text-base leading-snug text-foreground">
                {msg.sender === "bear" ? <Megaphone className="h-4 w-4 shrink-0" aria-hidden /> : null}
                {msg.sender === "parent" ? <ParentAudioPlay id={msg.id} /> : null}
                <span>{localizeKidSentence(msg.sentence, i18n.language, (l) => tl(l) ?? l)}</span>
              </p>

              {/* One flowing meta line: time, kind, booked energy and undo —
                  instead of three stacked rows that stretch the bubble. */}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={cn("tabular-nums text-muted-foreground", msg.sender === "child" ? "text-xs font-semibold uppercase tracking-wide" : "text-sm font-medium")}>
                  {timeLabel(msg.createdAt, i18n.language)}
                  {kindSuffix(msg)}
                </span>
                {msg.energyBooked != null && msg.sender !== "child" ? (
                  <EnergyPill
                    points={msg.energyBooked}
                    label={t("live:talk.energy.openAccount")}
                    undoLabel={t("live:talk.energy.undo")}
                    onUndo={onUndoEnergy ? () => onUndoEnergy(msg.id) : undefined}
                  />
                ) : null}
              </div>

              {msg.energyBooked == null && msg.energyUndone ? (
                <p className="mt-1 text-sm leading-snug text-muted-foreground">
                  {t("live:talk.energy.undone")}
                </p>
              ) : msg.energyBooked == null && msg.energyThrottled ? (
                <p className="mt-1 text-sm leading-snug text-muted-foreground">
                  {t("live:talk.energy.notBooked")}
                </p>
              ) : null}
              {msg.energyHint ? (
                <p className="mt-1 text-sm leading-snug text-muted-foreground">
                  {t(`live:${msg.energyHint.reasonKey}`)}
                </p>
              ) : null}
              </div>
              {msg.promiseId ? <PromiseChatPill promise={promises.list.find((p) => p.id === msg.promiseId) ?? null} concept={resolveWishConcept?.(msg) ?? null} promises={promises} childName={childName} replacementOptions={replacementOptions} onQueueReplacement={onQueueWish} /> : null}
              {msg.sender === "child" && !msg.promiseId ? <MessagePill id={msg.id} sentence={msg.sentence} loggedEntryId={msg.loggedFoodEntryId} voice={voice} concept={food ? null : wish} food={food} energy={pillEnergy} childName={childName} onQueue={wish && msg.kind === "want" && onQueueWish ? () => onQueueWish(wish) : undefined} promises={wish && msg.kind === "want" ? promises : undefined} replacementOptions={replacementOptions} onQueueReplacement={onQueueWish} promise={promises.list.find((p) => p.messageId === msg.id && p.status === "active") ?? null} declined={wish && msg.kind === "want" ? gentleNoForMessage(promises.list, msg.id) : null} onMenuOpenChange={(isOpen) => setOpenMenuId((cur) => (isOpen ? msg.id : cur === msg.id ? null : cur))} /> : null}
            </div>
              );
            })()}

            {onDismiss ? (
              <Button
                type="button"
                variant="ghost"
                aria-label={t("live:kidMessages.dismissOne")}
                onClick={(event) => {
                  event.stopPropagation();
                  onDismiss(msg.id);
                }}
                className="focus-ring flex h-11 w-11 shrink-0 self-center items-center justify-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden />
              </Button>
            ) : null}
          </div>
        ))
      )}

      {group.collapsible ? (
        <CompactExpandButton expanded={expanded} onClick={() => setExpanded((open) => !open)} expandLabel={t("live:kidMessages.groupExpand")} collapseLabel={t("live:kidMessages.groupCollapse")} className="text-muted-foreground hover:text-foreground" />
      ) : null}
    </div>
  );
}
