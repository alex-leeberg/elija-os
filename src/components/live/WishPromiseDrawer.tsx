/**
 * Parent answer to a wish that cannot happen now: start an hourglass for
 * later today, promise a day, or steer an existing promise (more sand,
 * pause, quietly end, or cancel with a TEACCH replacement that goes next).
 */
import { useState, type ReactNode } from "react";
import { Hourglass } from "@/components/kid/Hourglass";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { searchToolbox } from "@/lib/planner/toolboxSearch";
import { KidSearchOverlay } from "@/components/kid/KidSearchOverlay";
import { Search, Check, CirclePause, Snowflake, DoorClosed, Car, CloudRain, Wrench, Sun } from "lucide-react";
import { effectivePromise } from "@elija-os/core/kid/promisePlan";
import { useLiveState } from "@/lib/live/liveStateContext";
import { useSchoolCalendar } from "@/lib/kid/useSchoolCalendar";
import { schoolDayKind } from "@elija-os/core/kid/promisePlan";
import { useTranslation } from "react-i18next";
import { Clock, Moon } from "lucide-react";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { DEFAULT_PROMISE_TIME, PROMISE_TIME_PRESETS } from "@elija-os/core/kid/promisePlan";
import { CalendarDays, Hourglass as HourglassIcon, ListPlus, Pause, Play, Archive, MessageCircleWarning } from "lucide-react";
import { LightDrawerCard, LightDrawerShell, type LightHue } from "@/components/ui/light-drawer";
import { AsyncButton } from "@/components/ui/async-button";
import {
  TIMER_CUSTOM_MAX, TIMER_CUSTOM_MIN, TIMER_PRESETS_MIN, berlinDay, extendTimer, pauseTimer, promiseDayOptions, promiseState, resumeTimer, roughRemaining,
  remainingMs, sandFraction, sleepsUntil, startTimer, weekdayOf, recentAlternatives, PAUSE_REASONS, PAUSE_DURATIONS, PAUSE_SEASON_DURATIONS, suggestSeason, pauseBearLine, pauseUntil, pauseDurationFor, suggestPauseReason, type PauseReason, type PauseDuration, GENTLE_ALTERNATIVE_FAVOURITES, type WishPromise,
} from "@elija-os/core/kid/wishPromise";
import type { WishConcept } from "@/components/live/KidMessageBubbles";

export type PromiseDrawerMode = "timer" | "day" | "manage" | "gentle" | "pause";

export function WishPromiseDrawer({
  open, mode: modeIn, concept, messageId, promise, onOpenChange, create, update, replacementOptions, onQueueReplacement, history = [], childName, nested = false, contentClassName, overlayClassName,
}: {
  /** Opened from inside another drawer (Kid View talker). */
  nested?: boolean;
  contentClassName?: string;
  overlayClassName?: string;
  open: boolean;
  mode: PromiseDrawerMode;
  /** Recent promises of the family — earlier chosen alternatives come back first. */
  history?: readonly WishPromise[];
  childName?: string;
  concept: WishConcept;
  messageId: string;
  promise: WishPromise | null;
  onOpenChange: (open: boolean) => void;
  create: (p: Omit<WishPromise, "id" | "status"> & { status?: WishPromise["status"] }) => Promise<boolean>;
  update: (id: string, patch: Partial<WishPromise>) => Promise<boolean>;
  /** Family activities a parent can offer instead (TEACCH change plan). */
  replacementOptions?: WishConcept[];
  /** Puts the replacement right after Now. */
  onQueueReplacement?: (concept: WishConcept) => Promise<boolean> | void;
}) {
  const [replacing, setReplacing] = useState(false);
  /* One gentle-no workflow: a fresh wish and an existing promise both use it. */
  const isGentleEdit = !!promise && promise.status === "cancelled" && !!promise.replacementConceptId;
  const mode: PromiseDrawerMode = replacing || (modeIn === "manage" && isGentleEdit) ? "gentle" : modeIn;
  const { t, i18n } = useTranslation(["live"]);
  const now = Date.now();
  const today = berlinDay(now);
  const done = (ok: boolean) => { if (ok) onOpenChange(false); };
  const [timeless, setTimeless] = useState<boolean>(promise?.timeless ?? false);
  const [pickedMin, setPickedMin] = useState<number | null>(null);
  const startT = async (min: number) => done(await create({ conceptId: concept.conceptId, label: concept.label, kind: "timer", targetDate: null, messageId, timeless, ...startTimer(Date.now(), min) }));
  const { familyId } = useLiveState();
  const marks = useSchoolCalendar(familyId);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [customTime, setCustomTime] = useState<string>("16:00");
  const [customMin, setCustomMin] = useState<number>(25);
  const startD = async (day: string, time: string | null) => done(await create({ conceptId: concept.conceptId, label: concept.label, kind: "day", startedAt: new Date().toISOString(), targetAt: null, pausedAt: null, targetDate: day, targetTime: time, messageId }));
  const timeLabel = (tm: string) => t(`live:promise.parent.timePreset.${tm.replace(":", "")}`, { time: tm });
  const changed = (kind: "moved" | "cancelled") => ({ changeKind: kind, changedAt: new Date().toISOString() });
  const row = "focus-ring wish-option";
  const [extendMin, setExtendMin] = useState<number | null>(null);
  const [customExtend, setCustomExtend] = useState(15);
  const [announce, setAnnounce] = useState(false);
  /* Silent by default: only more minutes, no bear line. */
  const extendNow = async () => { if (!promise) return; done(await update(promise.id, extendMin ? { ...extendTimer(promise, Date.now(), extendMin), timeless, ...(announce ? changed("moved") : {}) } : { timeless })); };
  const timerDirty = extendMin !== null || timeless !== (promise?.timeless ?? false);
  const timelessToggle = (
    <label className={`${row} cursor-pointer`}>
      <input type="checkbox" className="h-5 w-5 shrink-0 accent-current" checked={timeless} onChange={(e) => setTimeless(e.target.checked)} />
      <span className="min-w-0"><span className="block">{t("live:promise.parent.timeless")}</span><span className="block text-sm font-normal text-slate-600">{t("live:promise.parent.timelessHint")}</span></span>
    </label>
  );
  const [dayTime, setDayTime] = useState<string | null>(DEFAULT_PROMISE_TIME);
  /* Existing calendar promise: stage day/time, save with "Aktualisieren". */
  const [moveDay, setMoveDay] = useState<string | null>(null);
  const [moveTime, setMoveTime] = useState<string | null>(null);
  const saveMove = async () => { if (!promise || (!moveDay && !moveTime)) return; done(await update(promise.id, { ...(moveDay ? { targetDate: moveDay } : {}), ...(moveTime ? { targetTime: moveTime === NO_TIME ? null : moveTime } : {}), ...changed("moved") })); };
  const NO_TIME = "none";
  const preview = (art: ReactNode, line: string) => (
    <div className="flex items-center gap-3 rounded-2xl bg-slate-100 p-3 text-slate-800" aria-live="polite">
      {art}
      <span className="min-w-0">
        <span className="block text-sm font-semibold uppercase tracking-wide text-slate-600">{t("live:promise.parent.previewTitle", { childName: childName ?? "" })}</span>
        <span className="block text-base">{line}</span>
      </span>
    </div>
  );
  const ic = (I: typeof Snowflake) => <span className="wish-option-icon" aria-hidden><I className="h-5 w-5" /></span>;
  /* Gentle no: pick an alternative, then when (next / hourglass / day). */
  const [alt, setAlt] = useState<WishConcept | null>(() => {
    /* Editing an existing gentle no: preselect the stored alternative. */
    const id = promise?.replacementConceptId;
    return id ? (replacementOptions ?? []).find((c) => c.conceptId === id) ?? { conceptId: id, label: promise?.replacementLabel ?? "" } : null;
  });
  const [altWhen, setAltWhen] = useState<{ k: "next" } | { k: "timer"; m: number } | { k: "day"; d: string } | null>(null);
  const [altQuery, setAltQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const decline = (c: WishConcept) => promise
    ? update(promise.id, { status: "cancelled", ...changed("cancelled"), replacementConceptId: c.conceptId, replacementLabel: c.label })
    : create({ conceptId: concept.conceptId, label: concept.label, kind: "timer", startedAt: new Date().toISOString(), targetAt: new Date().toISOString(), targetDate: null, pausedAt: null, messageId, status: "cancelled", ...changed("cancelled"), replacementConceptId: c.conceptId, replacementLabel: c.label });
  const opts = (replacementOptions ?? []).filter((c) => c.conceptId !== concept.conceptId);
  const fav = GENTLE_ALTERNATIVE_FAVOURITES.map((k) => opts.find((c) => c.conceptId === k || c.conceptKey === k)).filter((c): c is WishConcept => !!c);
  const recent = recentAlternatives(history).map((k) => opts.find((c) => c.conceptId === k)).filter((c): c is WishConcept => !!c && !fav.includes(c));
  const searchHits = (() => {
    /* Same ranked, typo-tolerant engine as the Kid Pro search. */
    if (!altQuery.trim()) return opts.slice(0, 60);
    const byId = new Map(opts.map((c) => [c.conceptId, c]));
    return searchToolbox({ concepts: opts.map((c) => ({ id: c.conceptId, label: c.label })), routines: [] as Array<{ name: string }>, query: altQuery }).concepts
      .map((h) => byId.get(h.id)).filter((c): c is WishConcept => !!c).slice(0, 60);
  })();
  const altTile = (c: WishConcept, onPick: () => void, dark = false) => (
    <button key={c.conceptId} type="button" className={dark ? "focus-ring promise-card-later flex min-h-28 flex-col items-center justify-center gap-2 rounded-3xl p-2 text-center text-base font-semibold shadow-md" : "focus-ring wish-option wish-option-tile"} onClick={onPick}>
      <span className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl"><UniversalIcon source={{ kind: "concept", conceptId: c.conceptId, fallbackGlyph: c.glyph ?? null }} size="md" crop className="h-full w-full" /></span>
      <span className="line-clamp-2">{c.label}</span>
    </button>
  );
  const gentleRow = row;
  /* Macht Pause: a calm reason + how long, no alternative, no countdown. */
  const isPauseManage = mode === "manage" && promise?.kind === "pause";
  const [reason, setReason] = useState<PauseReason>(promise?.pauseReason ?? suggestPauseReason(concept.label));
  const storedDuration = promise?.kind === "pause" ? pauseDurationFor(promise.targetDate ?? null, today, [...PAUSE_DURATIONS, ...PAUSE_SEASON_DURATIONS]) : null;
  const [duration, setDuration] = useState<PauseDuration>(storedDuration ?? (suggestPauseReason(concept.label) === "season" ? suggestSeason(concept.label) : "today"));
  const REASON_ICON: Record<PauseReason, typeof Snowflake> = { general: CirclePause, season: Snowflake, closed: DoorClosed, distance: Car, weather: CloudRain, maintenance: Wrench, not_today: Sun };
  const savePause = async () => {
    const until = pauseUntil(duration, today);
    if (promise?.kind === "pause") return done(await update(promise.id, { pauseReason: reason, targetDate: until, changeKind: null, changedAt: null }));
    return done(await create({ conceptId: concept.conceptId, label: concept.label, kind: "pause", startedAt: new Date().toISOString(), targetAt: null, pausedAt: null, targetDate: until, messageId, pauseReason: reason }));
  };
  const pauseEditor = (
    <>
      <LightDrawerCard eyebrow={t("live:promise.parent.pauseWhy")}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PAUSE_REASONS.map((r) => { const I = REASON_ICON[r]; return (
            <button key={r} type="button" aria-pressed={reason === r} onClick={() => { setReason(r); if (r === "season" && !(PAUSE_SEASON_DURATIONS as readonly string[]).includes(duration)) setDuration(suggestSeason(concept.label)); if (r !== "season" && (PAUSE_SEASON_DURATIONS as readonly string[]).includes(duration)) setDuration("today"); }} className={row}>
              {ic(I)}
              <span className="min-w-0"><span className="block">{t(`live:promise.parent.pauseReason.${r}`)}</span><span className="block text-sm font-normal text-slate-600">{t(`live:promise.pauseBear.${r}`, { label: concept.label })}</span></span>
              {reason === r ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}
            </button>
          ); })}
        </div>
      </LightDrawerCard>
      <LightDrawerCard eyebrow={t("live:promise.parent.pauseHowLong")}>
        <div className="grid grid-cols-2 gap-2">
          {(reason === "season" ? [...PAUSE_SEASON_DURATIONS, ...PAUSE_DURATIONS] : PAUSE_DURATIONS).map((d) => (
            <button key={d} type="button" aria-pressed={duration === d} onClick={() => setDuration(d)} className={`${row} justify-center text-center`}>
              {t(`live:promise.parent.pauseDuration.${d}`)}
            </button>
          ))}
        </div>
        <p className="mt-3 text-base text-slate-700">{t("live:promise.parent.pauseHint", { childName: childName ?? "" })}</p>
        <div className="mt-3">{preview(<span className="text-slate-700">{(() => { const I = REASON_ICON[reason]; return <I className="h-10 w-10 shrink-0" aria-hidden />; })()}</span>, (() => { const l = pauseBearLine({ ...(promise ?? {}), label: concept.label, kind: "pause", pauseReason: reason, targetDate: pauseUntil(duration, today) } as WishPromise); return t(l.key, l.vars); })())}</div>
      </LightDrawerCard>
      {isPauseManage && promise ? (
        <AsyncButton variant="ghost" className={`${row} justify-center`} onClick={async () => done(await update(promise.id, { status: "done" }))}>{t("live:promise.parent.pauseLift")}</AsyncButton>
      ) : null}
    </>
  );
  const commitGentle = async () => {
    if (!alt || !altWhen) return;
    if (!(await decline(alt))) return;
    if (altWhen.k === "next") { const r = onQueueReplacement ? await onQueueReplacement(alt) : false; return done(r !== false); }
    if (altWhen.k === "timer") return done(await create({ conceptId: alt.conceptId, label: alt.label, kind: "timer", targetDate: null, messageId: promise?.messageId ?? messageId, ...startTimer(Date.now(), altWhen.m) }));
    return done(await create({ conceptId: alt.conceptId, label: alt.label, kind: "day", startedAt: new Date().toISOString(), targetAt: null, pausedAt: null, targetDate: altWhen.d, targetTime: DEFAULT_PROMISE_TIME, messageId: promise?.messageId ?? messageId }));
  };
  const title = mode === "pause" || isPauseManage ? t("live:promise.parent.pauseTitle", { label: concept.label })
    : mode === "gentle" ? t("live:promise.parent.gentleTitle", { label: concept.label })
    : mode === "timer" ? t("live:promise.parent.timerTitle", { label: concept.label })
    : mode === "day" ? t("live:promise.parent.dayTitle", { label: concept.label })
    : t("live:promise.parent.manageTitle", { label: concept.label });

  let status = "";
  // On its day a calendar promise reads as the running hourglass (same as Kid View).
  const eff = promise ? effectivePromise(promise, today) : null;
  if (promise && eff) {
    const s = promiseState(eff, now, today);
    if (eff.kind === "timer") {
      const r = roughRemaining(remainingMs(eff, now));
      status = s === "paused" ? t("live:promise.parent.paused") : s === "due" ? t("live:promise.parent.due")
        : r.unit === "soon" ? t("live:promise.parent.soon") : t(`live:promise.parent.${r.unit}`, { count: r.value });
    } else if (promise.targetDate) {
      status = t("live:promise.parent.dayStatus", { weekday: t(`live:promise.weekday.${weekdayOf(promise.targetDate)}`), count: sleepsUntil(promise.targetDate, today) });
      if (promise.targetTime) status += ` · ${t("live:promise.parent.atTime", { time: promise.targetTime })}`;
    }
  }

  const kindForLook = mode === "manage" ? (promise?.status === "cancelled" && promise.replacementLabel ? "gentle" : promise?.kind ?? "timer") : mode;
  const hue: LightHue = kindForLook === "timer" ? "amber" : kindForLook === "day" ? "blue" : kindForLook === "gentle" ? "sun" : "slate";
  const HeadIcon = kindForLook === "timer" ? HourglassIcon : kindForLook === "day" ? CalendarDays : kindForLook === "gentle" ? MessageCircleWarning : CirclePause;
  const description = mode === "pause" ? t("live:promise.parent.pauseIntro", { childName: childName ?? "" }) : mode === "manage" ? status : mode === "gentle" ? t("live:promise.parent.gentleHint", { childName: childName ?? "" }) : t("live:promise.parent.hint");
  const conceptChip = (
    <span className="light-drawer-chip relative inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl">
      <span className="h-12 w-12 overflow-hidden rounded-xl"><UniversalIcon source={{ kind: "concept", conceptId: concept.conceptId, fallbackGlyph: concept.glyph ?? null }} size="md" crop className="h-full w-full" /></span>
      <span aria-hidden className="wish-head-badge"><HeadIcon className="h-4 w-4" /></span>
    </span>
  );

  return (
    <>
    {/* Same as Kid Pro: the search lives outside the sheet and the sheet steps
        aside while it is open — otherwise Vaul treats the tap as "outside" and
        closes the drawer before the keyboard ever appears. */}
              {open && searchOpen ? (
                <KidSearchOverlay query={altQuery} onQueryChange={setAltQuery} onClose={() => setSearchOpen(false)} placeholder={t("live:promise.parent.gentleSearch")} label={t("live:promise.parent.gentlePick")} closeLabel={t("live:promise.parent.gentleAll")} layerClassName={nested ? "z-[170]" : undefined}>
                  {searchHits.length ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{searchHits.map((c) => altTile(c, () => { setAlt(c); setSearchOpen(false); }, true))}</div>
                  ) : <p className="px-1 text-base text-elija-foreground">{t("live:promise.parent.gentleNone")}</p>}
                </KidSearchOverlay>
              ) : null}
    <LightDrawerShell open={open && !searchOpen} onOpenChange={onOpenChange} hue={hue} iconNode={conceptChip} title={title} description={description} nested={nested} contentClassName={contentClassName} overlayClassName={overlayClassName} reserveHeaderAction headerAction={
      (mode === "manage" && promise?.kind === "timer" && timerDirty) || mode === "pause" || (isPauseManage && (reason !== promise?.pauseReason || duration !== storedDuration))
        ? <AsyncButton className="wish-primary wish-header-action" onClick={mode === "manage" && promise?.kind === "timer" ? extendNow : savePause}>{t("live:promise.parent.update")}</AsyncButton>
        : mode === "manage" && promise?.kind === "day" && (moveDay || moveTime)
        ? <AsyncButton className="wish-primary wish-header-action" onClick={saveMove}>{t("live:promise.parent.update")}</AsyncButton>
        : mode === "timer" && pickedMin
        ? <AsyncButton className="wish-primary wish-header-action" onClick={() => startT(pickedMin)}>{t("live:promise.parent.update")}</AsyncButton>
        : mode === "day" && pickedDay
        ? <AsyncButton className="wish-primary wish-header-action" onClick={() => startD(pickedDay, dayTime)}>{t("live:promise.parent.update")}</AsyncButton>
        : mode === "gentle" && alt && altWhen
        ? <AsyncButton className="wish-primary wish-header-action" onClick={commitGentle}>{t("live:promise.parent.update")}</AsyncButton>
        : null}>
          {mode === "pause" || isPauseManage ? pauseEditor : null}
          {replacing ? (
            <button type="button" onClick={() => { setReplacing(false); setAlt(null); setAltWhen(null); }} className="focus-ring min-h-11 self-start rounded-xl px-2 text-base font-semibold text-slate-700 underline">{t("live:promise.parent.backToPromise")}</button>
          ) : null}
          {mode === "gentle" && !alt ? (
            <LightDrawerCard eyebrow={t("live:promise.parent.gentlePick")}>
              <button type="button" onClick={() => { setAltQuery(""); setSearchOpen(true); }} className={row}>
                {ic(Search)}{t("live:promise.parent.gentleSearchOpen")}
              </button>
              {fav.length ? <p className="agent-detail-eyebrow mb-2 mt-4">{t("live:promise.parent.gentleFavourites")}</p> : null}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{fav.map((c) => altTile(c, () => setAlt(c)))}</div>
              {recent.length ? <p className="agent-detail-eyebrow mb-2 mt-4">{t("live:promise.parent.gentleRecent")}</p> : null}
              {recent.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{recent.map((c) => altTile(c, () => setAlt(c)))}</div> : null}
            </LightDrawerCard>
          ) : null}
          {mode === "gentle" && alt ? (
            <>
              <LightDrawerCard>
                <div className="flex items-center gap-3">
                  <span className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl"><UniversalIcon source={{ kind: "concept", conceptId: alt.conceptId, fallbackGlyph: alt.glyph ?? null }} size="md" crop className="h-full w-full" /></span>
                  <p className="min-w-0 flex-1 text-lg font-semibold text-slate-900">{t("live:promise.parent.gentleWhen", { replacement: alt.label })}</p>
                  <button type="button" onClick={() => { setAlt(null); setAltWhen(null); }} className="focus-ring min-h-11 rounded-xl px-3 text-base font-semibold text-slate-700 underline">{t("live:promise.parent.gentleAll")}</button>
                </div>
                <div className="mt-3">{preview(<MessageCircleWarning className="h-10 w-10 shrink-0 text-amber-600" aria-hidden />, !altWhen ? t("live:promise.parent.gentlePickWhen") : altWhen.k === "next" ? t("live:promise.change.replaced", { label: concept.label, replacement: alt.label }) : altWhen.k === "timer" ? t("live:promise.change.replacedTimer", { label: concept.label, replacement: alt.label }) : t("live:promise.change.replacedDay", { label: concept.label, replacement: alt.label, weekday: t(`live:promise.weekday.${weekdayOf(altWhen.d)}`) }))}</div>
              </LightDrawerCard>
              <LightDrawerCard>
                <div className="flex flex-col gap-2">
              {onQueueReplacement ? (
                <button type="button" aria-pressed={altWhen?.k === "next"} className={gentleRow} onClick={() => setAltWhen({ k: "next" })}>{ic(ListPlus)}{t("live:promise.parent.gentleNext")}{altWhen?.k === "next" ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}</button>
              ) : null}
              {TIMER_PRESETS_MIN.slice(0, 3).map((m) => { const on = altWhen?.k === "timer" && altWhen.m === m; return (
                <button key={m} type="button" aria-pressed={on} className={gentleRow} onClick={() => setAltWhen({ k: "timer", m })}>{ic(HourglassIcon)}{t("live:promise.parent.gentleLater")} · {m < 60 ? t("live:promise.parent.minutes", { count: m }) : t("live:promise.parent.hours", { count: m / 60 })}{on ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}</button>
              ); })}
              {promiseDayOptions(today).slice(0, 7).map((d, i) => { const on = altWhen?.k === "day" && altWhen.d === d; return (
                <button key={d} type="button" aria-pressed={on} className={gentleRow} onClick={() => setAltWhen({ k: "day", d })}>{ic(CalendarDays)}{t("live:promise.parent.gentleDay")} · {i === 0 ? t("live:promise.parent.tomorrow") : t(`live:promise.weekday.${weekdayOf(d)}`)}{on ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}</button>
              ); })}
                </div>
              </LightDrawerCard>
            </>
          ) : null}
          {mode === "gentle" && isGentleEdit && promise && !replacing ? (
            <LightDrawerCard eyebrow={t("live:promise.parent.manageEnd", { defaultValue: "Beenden" })}>
              <AsyncButton variant="ghost" className={row} onClick={async () => done(await update(promise.id, { status: "done", changeKind: null, changedAt: null }))}>
                {ic(Archive)}<span className="min-w-0"><span className="block">{t("live:promise.parent.gentleEnd")}</span><span className="block text-sm font-normal text-slate-600">{t("live:promise.parent.gentleEndHint", { childName: childName ?? "" })}</span></span>
              </AsyncButton>
            </LightDrawerCard>
          ) : null}
          {mode === "timer" ? (
            <>
              <LightDrawerCard eyebrow={t("live:promise.parent.timerPick", { defaultValue: "Wie lange warten?" })}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {TIMER_PRESETS_MIN.map((m) => (
                    <button key={m} type="button" aria-pressed={pickedMin === m} className={`${row} wish-option-tile`} onClick={() => setPickedMin(m)}>
                      {ic(HourglassIcon)}
                      <span className="text-lg">{m < 60 ? t("live:promise.parent.minutes", { count: m }) : t("live:promise.parent.hours", { count: m / 60 })}</span>
                    </button>
                  ))}
                </div>
              </LightDrawerCard>
              <LightDrawerCard eyebrow={t("live:promise.parent.timerCustom")}>
                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                  <NumberDrawerField variant="duration" value={customMin} min={TIMER_CUSTOM_MIN} max={TIMER_CUSTOM_MAX} onChange={(v) => { if (typeof v === "number") setCustomMin(v); }} label={t("live:promise.parent.timerCustom")} />
                  <button type="button" className="wish-primary" onClick={() => setPickedMin(Math.min(TIMER_CUSTOM_MAX, Math.max(TIMER_CUSTOM_MIN, Math.round(customMin))))}>{t("live:promise.parent.timerCustomSave", { count: customMin })}</button>
                </div>
              </LightDrawerCard>
              <LightDrawerCard>
                {timelessToggle}
                <div className="mt-3">{preview(<Hourglass fraction={1} running={false} size={56} />, pickedMin ? (timeless ? t("live:promise.bear.timeless", { label: concept.label }) : t("live:promise.bear.minutes", { label: concept.label, count: pickedMin })) : t("live:promise.parent.timerPickFirst"))}</div>
              </LightDrawerCard>
            </>
          ) : null}
          {mode === "manage" && promise && eff?.kind === "timer" && !replacing && promiseState(eff, now, today) === "due" && onQueueReplacement ? (
            <AsyncButton variant="ghost" className={`${row} promise-due-glow`} onClick={async () => {
              const r = await onQueueReplacement(concept);
              if (r === false) return;
              done(await update(promise.id, { status: "done" }));
            }}>
              {ic(ListPlus)}{t("live:promise.parent.dueQueue")}
            </AsyncButton>
          ) : null}
          {mode === "day" && !pickedDay ? (
            <LightDrawerCard eyebrow={t("live:promise.parent.dayPick", { defaultValue: "Welcher Tag?" })}>
              <div className="flex flex-col gap-2">
              {promiseDayOptions(today).map((d, i) => (
                <button key={d} type="button" className={row} onClick={() => setPickedDay(d)}>
                  {ic(Moon)}
                  {i === 0 ? t("live:promise.parent.tomorrow") : t(`live:promise.weekday.${weekdayOf(d)}`)}
                  <span className="ml-auto flex flex-col items-end text-sm font-normal text-slate-600">
                    <span>{t("live:promise.sleeps", { count: i + 1 })}</span>
                    <span>{(() => { const k = schoolDayKind(d, marks); return k.name ?? t(`live:promise.dayKind.${k.kind}`); })()}</span>
                  </span>
                </button>
              ))}
              </div>
            </LightDrawerCard>
          ) : null}
          {mode === "day" && pickedDay ? (
            <>
              <LightDrawerCard eyebrow={t("live:promise.parent.timeTitle", { weekday: t(`live:promise.weekday.${weekdayOf(pickedDay)}`) })}>
                <div className="flex flex-col gap-2">
                  {preview(<Moon className="h-10 w-10 shrink-0 text-sky-700" aria-hidden />, `${t("live:promise.sleeps", { count: sleepsUntil(pickedDay, today) })} · ${t(`live:promise.weekday.${weekdayOf(pickedDay)}`)}${dayTime ? ` · ${dayTime}` : ""}`)}
                  {PROMISE_TIME_PRESETS.map((tm) => (
                    <button key={tm} type="button" aria-pressed={dayTime === tm} className={row} onClick={() => setDayTime(tm)}>
                      {ic(Clock)}{timeLabel(tm)}
                      {dayTime === tm ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : tm === DEFAULT_PROMISE_TIME ? <span className="ml-auto text-sm font-normal text-slate-600">{t("live:promise.parent.timeDefault")}</span> : null}
                    </button>
                  ))}
                  <button type="button" aria-pressed={dayTime === null} className={row} onClick={() => setDayTime(null)}>
                    {ic(CalendarDays)}{t("live:promise.parent.timeNone")}
                    {dayTime === null ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}
                  </button>
                </div>
              </LightDrawerCard>
              <LightDrawerCard eyebrow={t("live:promise.parent.timeCustom")}>
                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                  <NumberDrawerField variant="time" value={customTime} onChange={(v) => { if (typeof v === "string") setCustomTime(v); }} label={t("live:promise.parent.timeCustom")} />
                  <button type="button" className="wish-primary" onClick={() => setDayTime(customTime)}>{t("live:promise.parent.timeCustomSave", { time: customTime })}</button>
                </div>
                <p className="mt-3 text-base text-slate-700">{t("live:promise.parent.timeHint")}</p>
              </LightDrawerCard>
              <button type="button" onClick={() => setPickedDay(null)} className="focus-ring min-h-11 self-start rounded-xl px-2 text-base font-semibold text-slate-700 underline">{t("live:promise.parent.dayBack", { defaultValue: "Anderen Tag wählen" })}</button>
            </>
          ) : null}
          {mode === "manage" && promise && promise.kind !== "pause" ? (
            <>
              <LightDrawerCard eyebrow={t("live:promise.parent.manageChange", { defaultValue: "Ändern" })}>
                <div className="flex flex-col gap-2">
              {promise.kind === "timer" ? (
                <>
                  <div className="grid grid-cols-4 gap-2">
                    {[5, 10, 15, 30].map((m) => (
                      <button key={m} type="button" aria-pressed={extendMin === m} onClick={() => setExtendMin(extendMin === m ? null : m)} className={`${row} justify-center text-center`}>{t("live:promise.parent.extendMin", { count: m })}</button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-slate-800">
                    <NumberDrawerField variant="duration" value={extendMin ?? customExtend} min={1} max={240} onChange={(v) => { if (typeof v === "number") { const m = Math.max(1, Math.min(240, Math.round(v))); setCustomExtend(m); setExtendMin(m); } }} label={t("live:promise.parent.timerCustom")} />
                    {extendMin !== null ? <button type="button" onClick={() => setExtendMin(null)} className="focus-ring min-h-11 rounded-xl px-3 text-base font-semibold text-slate-700 underline">{t("live:promise.parent.noExtend")}</button> : null}
                  </div>
                  <label className={`${row} cursor-pointer`}>
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-current" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} />
                    <span className="min-w-0"><span className="block">{t("live:promise.parent.announce")}</span><span className="block text-sm font-normal text-slate-600">{t("live:promise.parent.announceHint")}</span></span>
                  </label>
                  {timelessToggle}
                  <div className="flex items-center gap-3 rounded-2xl bg-slate-100 p-3 text-slate-800" aria-live="polite">
                    <Hourglass fraction={sandFraction(promise, now)} running={!promise.pausedAt} size={56} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold uppercase tracking-wide text-slate-600">{t("live:promise.parent.previewTitle", { childName: childName ?? "" })}</span>
                      <span className="block text-base">{!extendMin ? (timeless !== (promise.timeless ?? false) ? (timeless ? t("live:promise.bear.timeless", { label: concept.label }) : t("live:promise.parent.previewMinutesBack")) : t("live:promise.parent.previewNoChange")) : announce ? t("live:promise.change.movedTimer", { label: concept.label }) : t("live:promise.parent.previewSilent")}</span>
                    </span>
                  </div>
                  {promise.pausedAt ? (
                    <AsyncButton variant="ghost" className={row} onClick={async () => done(await update(promise.id, resumeTimer(promise, Date.now())))}>
                      {ic(Play)}{t("live:promise.parent.resume")}
                    </AsyncButton>
                  ) : (
                    <AsyncButton variant="ghost" className={row} onClick={async () => done(await update(promise.id, pauseTimer(Date.now())))}>
                      {ic(Pause)}{t("live:promise.parent.pause")}
                    </AsyncButton>
                  )}
                </>
              ) : (
                <>
                {(() => { const d = moveDay ?? promise.targetDate; const tm = moveTime === NO_TIME ? null : moveTime ?? promise.targetTime; return d ? preview(<Moon className="h-10 w-10 shrink-0 text-sky-700" aria-hidden />, moveDay || moveTime ? `${t("live:promise.sleeps", { count: sleepsUntil(d, today) })} · ${t(`live:promise.weekday.${weekdayOf(d)}`)}${tm ? ` · ${tm}` : ""}` : t("live:promise.parent.previewNoChange")) : null; })()}
                {PROMISE_TIME_PRESETS.filter((tm) => tm !== promise.targetTime).map((tm) => (
                  <button key={tm} type="button" aria-pressed={moveTime === tm} className={row} onClick={() => setMoveTime(moveTime === tm ? null : tm)}>
                    {ic(Clock)}{t("live:promise.parent.moveTime", { time: tm })}{moveTime === tm ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}
                  </button>
                ))}
                {promise.targetTime ? (
                  <button type="button" aria-pressed={moveTime === NO_TIME} className={row} onClick={() => setMoveTime(moveTime === NO_TIME ? null : NO_TIME)}>
                    {ic(Clock)}{t("live:promise.parent.removeTime")}{moveTime === NO_TIME ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}
                  </button>
                ) : null}
                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                  <NumberDrawerField variant="time" value={customTime} onChange={(v) => { if (typeof v === "string") setCustomTime(v); }} label={t("live:promise.parent.timeCustom")} />
                  <button type="button" aria-pressed={moveTime === customTime} className="wish-primary" onClick={() => setMoveTime(customTime)}>{t("live:promise.parent.moveTime", { time: customTime })}</button>
                </div>
                {promiseDayOptions(today).slice(0, 7).map((d) => d === promise.targetDate ? null : (
                  <button key={d} type="button" aria-pressed={moveDay === d} className={row} onClick={() => setMoveDay(moveDay === d ? null : d)}>
                    {ic(CalendarDays)}{t("live:promise.parent.moveTo", { weekday: t(`live:promise.weekday.${weekdayOf(d)}`) })}{moveDay === d ? <Check className="ml-auto h-5 w-5 shrink-0" aria-hidden /> : null}
                  </button>
                ))}
                </>
              )}
                </div>
              </LightDrawerCard>
              <LightDrawerCard eyebrow={t("live:promise.parent.manageEnd", { defaultValue: "Beenden" })}>
                <div className="flex flex-col gap-2">
                  <AsyncButton variant="ghost" className={row} onClick={async () => done(await update(promise.id, { status: "done" }))}>
                    {ic(Check)}<span className="min-w-0"><span className="block">{t("live:promise.parent.doneTitle")}</span><span className="block text-sm font-normal text-slate-600">{t("live:promise.parent.doneHint")}</span></span>
                  </AsyncButton>
                  <AsyncButton variant="ghost" className={row} onClick={async () => done(await update(promise.id, { status: "cancelled", ...changed("cancelled") }))}>
                    {ic(Archive)}<span className="min-w-0"><span className="block">{t("live:promise.parent.cancelTitle")}</span><span className="block text-sm font-normal text-slate-600">{t("live:promise.parent.cancelHint")}</span></span>
                  </AsyncButton>
                  <button type="button" className={row} onClick={() => setReplacing(true)}>
                    {ic(MessageCircleWarning)}{t("live:promise.parent.replaceOffer")}
                  </button>
                </div>
                <p className="mt-3 text-base text-slate-700">{t("live:promise.parent.changeHint")}</p>
              </LightDrawerCard>
            </>
          ) : null}
    </LightDrawerShell>
    </>
  );
}
