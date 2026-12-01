/**
 * Review drawer for "Auto-Update für Vorlagen": a visual mini-waterfall per
 * change (neighbour → new steps, removed steps greyed), evidence, undo, the
 * read-only order check (pinch points, friction, buffers), versions (monthly +
 * before each update) and the sensitivity mode.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownUp,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Coffee,
  Flame,
  Gauge,
  History,
  MessageCircleQuestion,
  PowerOff,
  RefreshCcw,
  RotateCcw,
  Route,
  Undo2,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { cn } from "@/lib/utils";
import type { AutoUpdateApproval, AutoUpdateMode } from "@elija-os/core/planner/templateAutoUpdate";
import { ENERGY_STEP_V2_DELTA, type EnergyStepV2 } from "@elija-os/core/energy/energyModelV2";
import { SEQUENCE_BRIDGE_DELTA } from "@elija-os/core/energy/tideSequence";
import { EnergyImpactChip } from "@/components/energy/EnergyImpactChip";
import { openTideOverlay } from "@/lib/energy/tideOverlayStore";
import type { AutoUpdateAdded, InsightStepView, TemplateAutoUpdateEntry, TemplateInsightView, TemplateSnapshot } from "@/server/templateAutoUpdate.server";

import { useTemplateAutoUpdates } from "./useTemplateAutoUpdates";

const MODES: AutoUpdateMode[] = ["relaxed", "standard", "max", "off"];
const APPROVALS: AutoUpdateApproval[] = ["proposal", "auto"];

const isStep = (value: string | null | undefined): value is EnergyStepV2 => Boolean(value && value in ENERGY_STEP_V2_DELTA);

function StepChip({ step }: { step: string | null | undefined }) {
  const { t } = useTranslation(["planner"]);
  if (!isStep(step)) return null;
  return (
    <EnergyImpactChip
      delta={ENERGY_STEP_V2_DELTA[step]}
      label={t(`planner:energy.modelV2.steps.${step}`)}
      className="absolute -bottom-1.5 -left-1.5 min-w-7 px-1.5 text-sm ring-2 ring-white"
    />
  );
}

function Tile({ conceptKey, label, state, badge, step }: { conceptKey: string | null; label: string; state: "anchor" | "new" | "gone" | "friction" | "moved"; badge?: string; step?: string | null }) {
  return (
    <span className="flex w-20 shrink-0 flex-col items-center gap-1">
      <span
        className={cn(
          "relative rounded-2xl p-0.5",
          state === "new" && "ring-2 ring-emerald-500",
          state === "anchor" && "ring-1 ring-slate-200",
          state === "friction" && "ring-2 ring-rose-400",
          state === "moved" && "ring-2 ring-sky-500",
          state === "gone" && "opacity-45 grayscale",
        )}
      >
        <UniversalIcon source={{ kind: "concept", conceptId: conceptKey ?? "", fallbackGlyph: null }} size="lg" crop className="rounded-2xl" />
        {badge ? (
          <span className="absolute -right-1.5 -top-2.5 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-white shadow-sm ring-2 ring-white">{badge}</span>
        ) : null}
        {state === "moved" ? (
          <span className="absolute -right-1.5 -top-2.5 grid h-7 w-7 place-items-center rounded-full bg-sky-600 text-white ring-2 ring-white" aria-hidden>
            <ArrowDownUp className="h-4 w-4" />
          </span>
        ) : null}
        {state !== "gone" ? <StepChip step={step} /> : null}
      </span>
      <span className={cn("line-clamp-2 hyphens-auto text-center text-sm leading-tight [overflow-wrap:anywhere]", state === "gone" ? "text-slate-600 line-through" : "text-slate-800")}>{label}</span>
    </span>
  );
}

/**
 * Horizontal step chain. Inner padding keeps badges and energy chips whole
 * (overflow clips them otherwise); while more steps hide to the right, the
 * edge fades out and a round arrow says "swipe" — tapping it scrolls on.
 */
export function ChainScroller({ children, className }: { children: ReactNode; className?: string }) {
  const { t } = useTranslation(["planner"]);
  const ref = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => ro?.disconnect();
  }, [measure]);
  return (
    <div className="relative">
      <div
        ref={ref}
        onScroll={measure}
        data-chain-scroller=""
        className={cn(
          "-mx-1 overflow-x-auto overscroll-x-contain px-2 pb-2 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          more && "[mask-image:linear-gradient(to_right,black_calc(100%-3.5rem),transparent)]",
        )}
      >
        <div className={cn("flex w-max items-start gap-1", className)}>{children}</div>
      </div>
      {more ? (
        <button
          type="button"
          aria-label={t("planner:autoUpdate.chainMore")}
          onClick={() => ref.current?.scrollBy({ left: 168, behavior: "smooth" })}
          className="absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-md"
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function groupByAnchor(added: AutoUpdateAdded[]) {
  const groups = new Map<string, AutoUpdateAdded[]>();
  for (const a of added) {
    const k = a.afterItemId ?? a.afterConceptId ?? "__start";
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  return [...groups.values()];
}

export function EntryCard({ entry, onRevert, onAccept, onDismiss }: { entry: TemplateAutoUpdateEntry; onRevert: () => Promise<void>; onAccept: () => Promise<void>; onDismiss: () => Promise<void> }) {
  const { t, i18n } = useTranslation(["planner"]);
  const date = new Date(entry.createdAt).toLocaleDateString(i18n.language, { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Berlin" });
  const reverted = entry.status === "reverted";
  const proposed = entry.status === "proposed";
  const dismissed = entry.status === "dismissed";
  return (
    <section className={cn("rounded-3xl border bg-white p-4 shadow-sm", reverted || dismissed ? "border-slate-200" : proposed ? "border-sky-300" : "border-amber-200")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{date}</p>
          <h3 className="text-lg font-bold text-slate-900">{entry.templateName}</h3>
        </div>
        {reverted ? <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">{t("planner:autoUpdate.reverted")}</span> : null}
        {dismissed ? <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">{t("planner:autoUpdate.dismissed")}</span> : null}
        {proposed ? <span className="rounded-full bg-sky-100 px-3 py-1 text-sm font-semibold text-sky-900">{t("planner:autoUpdate.proposedBadge")}</span> : null}
      </div>

      {entry.demoExample ? <p className="mt-2 text-base text-muted-foreground">{t("planner:autoUpdate.demoEvidence")}</p> : null}

      {groupByAnchor(entry.added).map((chain) => {
        const first = chain[0];
        const bridge = chain.some((a) => a.bridge);
        return (
          <div key={`${first.afterConceptId}-${first.conceptId}`} className="mt-3 rounded-2xl bg-emerald-50/60 p-3">
            <ChainScroller>
              {first.afterConceptId ? (
                <>
                  <Tile conceptKey={first.afterConceptKey} label={first.afterLabel ?? ""} state="anchor" step={first.afterStep} />
                  <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-slate-500" aria-hidden />
                </>
              ) : null}
              {chain.map((a, idx) => (
                <span key={a.conceptId} className="flex items-start gap-1">
                  {idx > 0 ? <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-emerald-600" aria-hidden /> : null}
                  <Tile conceptKey={a.conceptKey} label={a.label} state="new" badge={t("planner:autoUpdate.new")} step={a.step} />
                </span>
              ))}
            </ChainScroller>
            <p className="mt-2 text-sm leading-snug text-slate-700">
              {first.afterLabel
                ? t("planner:autoUpdate.evidenceAfter", { days: first.days, total: first.daysSeen, after: first.afterLabel })
                : t("planner:autoUpdate.evidenceStart", { days: first.days, total: first.daysSeen })}
            </p>
            {bridge ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-sm font-semibold text-sky-900">
                <Waves className="h-4 w-4" aria-hidden />
                {t("planner:autoUpdate.bridge")}
              </p>
            ) : null}
          </div>
        );
      })}

      {(entry.moved ?? []).map((m) => (
        <div key={m.itemId} className="mt-3 rounded-2xl bg-sky-50/70 p-3">
          <ChainScroller>
            {m.afterLabel ? (
              <>
                <Tile conceptKey={m.afterConceptKey} label={m.afterLabel} state="anchor" step={m.afterStep} />
                <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-sky-700" aria-hidden />
              </>
            ) : null}
            <Tile conceptKey={m.conceptKey} label={m.label} state="moved" step={m.step} />
          </ChainScroller>
          <p className="mt-2 text-sm leading-snug text-slate-700">
            {m.afterLabel
              ? t("planner:autoUpdate.evidenceMoved", { days: m.days, total: m.daysSeen, label: m.label, after: m.afterLabel })
              : t("planner:autoUpdate.evidenceMovedStart", { days: m.days, total: m.daysSeen, label: m.label })}{" "}
            {m.fromAfterLabel ? t("planner:autoUpdate.movedFrom", { label: m.fromAfterLabel }) : t("planner:autoUpdate.movedFromStart")}
          </p>
          {m.bridge ? (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-sm font-semibold text-sky-900">
              <Waves className="h-4 w-4" aria-hidden />
              {t("planner:autoUpdate.bridge")}
            </p>
          ) : null}
        </div>
      ))}

      {entry.removed.length ? (
        <div className="mt-3 rounded-2xl bg-slate-50 p-3">
          <ChainScroller className="gap-2">
            {entry.removed.map((r) => (
              <Tile key={r.conceptId} conceptKey={r.conceptKey} label={r.label} state="gone" />
            ))}
          </ChainScroller>
          <p className="mt-2 text-sm leading-snug text-slate-700">
            {t("planner:autoUpdate.evidenceRemoved", { days: entry.removed[0].days, total: entry.removed[0].daysSeen })}
          </p>
        </div>
      ) : null}

      {proposed ? (
        <div className="mt-3 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
          <AsyncButton type="button" onClick={onAccept} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-amber-700 px-4 text-base font-semibold text-white">
            <Check className="h-4 w-4" aria-hidden />
            {t("planner:autoUpdate.accept")}
          </AsyncButton>
          <AsyncButton type="button" onClick={onDismiss} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800">
            {t("planner:autoUpdate.dismiss")}
          </AsyncButton>
        </div>
      ) : null}

      {!reverted && !proposed && !dismissed ? (
        <AsyncButton type="button" onClick={onRevert} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800">
          <Undo2 className="h-4 w-4" aria-hidden />
          {t("planner:autoUpdate.undo")}
        </AsyncButton>
      ) : null}
    </section>
  );
}

function SnapshotRow({ snap, onRestore }: { snap: TemplateSnapshot; onRestore: () => Promise<void> }) {
  const { t, i18n } = useTranslation(["planner"]);
  const date = new Date(snap.createdAt).toLocaleDateString(i18n.language, { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-semibold text-slate-900">{snap.templateName}</p>
          <p className="text-sm text-slate-700">
            {t(`planner:autoUpdate.snapshotReason.${snap.reason}`, { date })} · {t("planner:autoUpdate.snapshotCount", { count: snap.itemCount })}
          </p>
        </div>
        <AsyncButton type="button" onClick={onRestore} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 text-sm font-semibold text-amber-900">
          <RotateCcw className="h-4 w-4" aria-hidden />
          {t("planner:autoUpdate.restore")}
        </AsyncButton>
      </div>
      <div className="mt-2 flex gap-1 overflow-x-auto" aria-hidden>
        {snap.preview.map((p, idx) => (
          <span key={`${p.conceptKey}-${idx}`} className="shrink-0 overflow-hidden rounded-lg">
            <UniversalIcon source={{ kind: "concept", conceptId: p.conceptKey ?? "", fallbackGlyph: null }} size="sm" crop />
          </span>
        ))}
      </div>
    </li>
  );
}

function SequenceSlot({ label }: { label: string }) {
  return (
    <span className="mt-2 flex w-16 shrink-0 flex-col items-center gap-1" aria-hidden>
      <span className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50 text-sky-800">
        <Waves className="h-5 w-5" />
      </span>
      <span className="text-center text-xs font-bold uppercase tracking-wide text-sky-800">{label}</span>
    </span>
  );
}

function InsightTile({ step, state }: { step: InsightStepView; state: "anchor" | "friction" }) {
  return <Tile conceptKey={step.conceptKey} label={step.label} state={state} step={step.step} />;
}

/** Hints of one kind shown before "show all" — a long list reads as blame, not help. */
const FRICTION_PREVIEW = 3;

export function TemplateSequenceCard({ insight }: { insight: TemplateInsightView }) {
  const { t } = useTranslation(["planner"]);
  const [allFrictions, setAllFrictions] = useState(false);
  const [allStacks, setAllStacks] = useState(false);
  const stacks = allStacks ? insight.stacks : insight.stacks.slice(0, FRICTION_PREVIEW);
  const hiddenStacks = insight.stacks.length - stacks.length;
  const clean = !insight.stacks.length && !insight.frictions.length;
  const frictions = allFrictions ? insight.frictions : insight.frictions.slice(0, FRICTION_PREVIEW);
  const hiddenFrictions = insight.frictions.length - frictions.length;
  return (
    <section className={cn("rounded-3xl border bg-white p-4 shadow-sm", clean ? "border-emerald-200" : "border-amber-200")}>
      <h3 className="text-lg font-bold text-slate-900">{insight.templateName}</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">{t("planner:autoUpdate.sequence.days", { count: insight.daysSeen })}</span>
        {insight.stacks.length ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900"><Zap className="h-4 w-4" aria-hidden />{t("planner:autoUpdate.sequence.stacks", { count: insight.stacks.length })}</span> : null}
        {insight.frictions.length ? <span className="rounded-full bg-rose-100 px-3 py-1 text-sm font-semibold text-rose-900">{t("planner:autoUpdate.sequence.frictions", { count: insight.frictions.length })}</span> : null}
        {insight.bridges.length ? <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-3 py-1 text-sm font-semibold text-sky-900"><Waves className="h-4 w-4" aria-hidden />{t("planner:autoUpdate.sequence.bridges", { count: insight.bridges.length })}</span> : null}
      </div>

      {insight.stacks.length ? (
        <div className="mt-3 rounded-2xl bg-amber-50/70 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{t("planner:autoUpdate.sequence.stackTitle", { count: insight.stacks.length })}</p>
          <ul className="mt-2 space-y-2">
            {stacks.map((stack) => (
              <li key={`${stack.first.conceptId}-${stack.second.conceptId}`}>
                <ChainScroller>
                  <InsightTile step={stack.first} state="anchor" />
                  <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-amber-700" aria-hidden />
                  <SequenceSlot label={t("planner:autoUpdate.sequence.slot")} />
                  <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-amber-700" aria-hidden />
                  <InsightTile step={stack.second} state="anchor" />
                </ChainScroller>
              </li>
            ))}
          </ul>
          {hiddenStacks > 0 ? (
            <button
              type="button"
              onClick={() => setAllStacks(true)}
              className="inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-base font-semibold text-amber-900"
            >
              <ChevronDown className="h-4 w-4" aria-hidden />
              {t("planner:autoUpdate.sequence.moreStacks", { count: hiddenStacks })}
            </button>
          ) : null}
          <p className="mt-2 text-sm leading-snug text-slate-700">
            {t("planner:autoUpdate.sequence.stackBody", { count: insight.stacks.length, value: SEQUENCE_BRIDGE_DELTA })}
          </p>
        </div>
      ) : null}

      {frictions.map((friction) => (
        <div key={friction.itemId} className="mt-3 rounded-2xl bg-rose-50/70 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-rose-800">{t("planner:autoUpdate.sequence.frictionTitle")}</p>
          <ChainScroller>
            {friction.before ? (
              <>
                <InsightTile step={friction.before} state="anchor" />
                <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-rose-700" aria-hidden />
              </>
            ) : null}
            <InsightTile step={friction.step} state="friction" />
          </ChainScroller>
          <p className="mt-2 text-sm leading-snug text-slate-700">
            {friction.vetoDays && friction.removedDays
              ? t("planner:autoUpdate.sequence.frictionMixed", { days: friction.days, total: friction.presentDays })
              : friction.vetoDays
                ? t("planner:autoUpdate.sequence.frictionVeto", { days: friction.vetoDays, total: friction.presentDays })
                : t("planner:autoUpdate.sequence.frictionRemoved", { days: friction.removedDays, total: friction.presentDays })}{" "}
            {friction.afterDrain && friction.before
              ? t("planner:autoUpdate.sequence.frictionAfterDrain", { before: friction.before.label })
              : t("planner:autoUpdate.sequence.frictionElsewhere")}
          </p>
        </div>
      ))}
      {hiddenFrictions > 0 ? (
        <button
          type="button"
          onClick={() => setAllFrictions(true)}
          className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-base font-semibold text-rose-900"
        >
          <ChevronDown className="h-4 w-4" aria-hidden />
          {t("planner:autoUpdate.sequence.moreFrictions", { count: hiddenFrictions })}
        </button>
      ) : null}

      {insight.bridges.length ? (
        <div className="mt-3 rounded-2xl bg-sky-50/70 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-sky-800">{t("planner:autoUpdate.sequence.bridgeTitle")}</p>
          <ul className="mt-2 space-y-3">
            {insight.bridges.map((bridge) => (
              <li key={`${bridge.after.conceptId}-${bridge.bridge.conceptId}`}>
                <ChainScroller>
                  <InsightTile step={bridge.after} state="anchor" />
                  <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-sky-700" aria-hidden />
                  <InsightTile step={bridge.bridge} state="anchor" />
                </ChainScroller>
                <p className="mt-1 text-sm leading-snug text-slate-700">{t("planner:autoUpdate.sequence.bridgeBody", { after: bridge.after.label })}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {clean ? (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-900">
          <Check className="h-4 w-4" aria-hidden />
          {t("planner:autoUpdate.sequence.allGood")}
        </p>
      ) : null}
    </section>
  );
}

function SequenceTab({ insights, loading }: { insights: TemplateInsightView[]; loading: boolean }) {
  const { t } = useTranslation(["planner"]);
  return (
    <div className="space-y-4">
      <p className="rounded-3xl border border-sky-100 bg-sky-50/60 p-4 text-base leading-relaxed text-slate-800">{t("planner:autoUpdate.sequence.intro")}</p>
      {loading ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-4 text-base text-slate-700">{t("planner:autoUpdate.sequence.loading")}</p>
      ) : insights.length ? (
        insights.map((insight) => <TemplateSequenceCard key={insight.templateId} insight={insight} />)
      ) : (
        <p className="rounded-3xl border border-slate-200 bg-white p-4 text-base text-slate-700">{t("planner:autoUpdate.sequence.noTemplates")}</p>
      )}
      <button
        type="button"
        onClick={() => openTideOverlay("sequence")}
        className="inline-flex min-h-11 items-center gap-1 text-base font-semibold text-amber-900 underline underline-offset-4"
      >
        {t("planner:autoUpdate.sequence.why")}
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

const APPROVAL_ICON: Record<AutoUpdateApproval, LucideIcon> = { proposal: MessageCircleQuestion, auto: Zap };
const MODE_ICON: Record<AutoUpdateMode, LucideIcon> = { relaxed: Coffee, standard: Gauge, max: Flame, off: PowerOff };

/** One settings choice: icon chip, label, a hint that may wrap (never overflow on a 375px phone). */
function OptionTile({ icon: Icon, label, hint, selected, onSelect, muted = false }: { icon: LucideIcon; label: string; hint: string; selected: boolean; onSelect: () => Promise<void>; muted?: boolean }) {
  return (
    <AsyncButton
      type="button"
      variant="ghost"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "relative h-auto min-h-[4.75rem] w-full items-start justify-start gap-3 whitespace-normal rounded-2xl border px-3 py-3 pr-9 text-left font-normal [&_svg]:size-5",
        selected
          ? "border-amber-600 bg-amber-50 text-slate-900 ring-1 ring-amber-600 hover:bg-amber-50 hover:text-slate-900"
          : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50 hover:text-slate-900",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
          selected ? (muted ? "bg-slate-700 text-white" : "bg-amber-700 text-white") : muted ? "bg-slate-100 text-slate-700" : "bg-amber-100 text-amber-900",
        )}
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-snug">{label}</span>
        <span className="mt-0.5 block text-sm leading-snug text-slate-700">{hint}</span>
      </span>
      {selected ? (
        <span aria-hidden className="absolute right-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full bg-amber-700 text-white [&_svg]:size-3.5">
          <Check />
        </span>
      ) : null}
    </AsyncButton>
  );
}

/** How (ask first / adjust directly) and how fast the bear adapts — shared by every review drawer. */
export function AutoUpdateSettings({
  approval,
  mode,
  onApproval,
  onMode,
  onLeave,
}: {
  approval: AutoUpdateApproval | null;
  mode: AutoUpdateMode | null;
  onApproval: (approval: AutoUpdateApproval) => Promise<void>;
  onMode: (mode: AutoUpdateMode) => Promise<void>;
  onLeave?: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  return (
    <section className="rounded-3xl border border-amber-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{t("planner:autoUpdate.approvalTitle")}</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {APPROVALS.map((a) => (
          <OptionTile
            key={a}
            icon={APPROVAL_ICON[a]}
            label={t(`planner:autoUpdate.approvals.${a}.label`)}
            hint={t(`planner:autoUpdate.approvals.${a}.hint`)}
            selected={approval === a}
            onSelect={() => onApproval(a)}
          />
        ))}
      </div>
      <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-amber-800">{t("planner:autoUpdate.modeTitle")}</p>
      <div className="mt-3 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        {MODES.map((m) => (
          <OptionTile
            key={m}
            icon={MODE_ICON[m]}
            label={t(`planner:autoUpdate.modes.${m}.label`)}
            hint={t(`planner:autoUpdate.modes.${m}.hint`)}
            selected={mode === m}
            muted={m === "off"}
            onSelect={() => onMode(m)}
          />
        ))}
      </div>
      <details className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
        <summary className="min-h-11 cursor-pointer content-center text-base font-semibold text-slate-800">{t("planner:autoUpdate.howTitle")}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-base leading-relaxed text-slate-700">
          <li>{t("planner:autoUpdate.how1")}</li>
          <li>{t("planner:autoUpdate.howArchetype")}</li>
          <li>{t("planner:autoUpdate.how2")}</li>
          <li>{t("planner:autoUpdate.how3")}</li>
          <li>{t("planner:autoUpdate.how4")}</li>
          <li>{t("planner:autoUpdate.how5")}</li>
        </ul>
      </details>
      <Link to="/admin/plan/templates" onClick={onLeave} className="mt-3 inline-flex min-h-11 items-center text-base font-semibold text-amber-900 underline underline-offset-4">
        {t("planner:autoUpdate.openTemplates")}
      </Link>
    </section>
  );
}

/** "2 Schritte ergänzt, einen verschoben und einen entfernt" — only what happened. */
export function changeList(entry: Pick<TemplateAutoUpdateEntry, "added" | "removed" | "moved">, t: TFunction, language: string) {
  const parts = [
    entry.added.length ? t("planner:autoUpdate.changeAdded", { count: entry.added.length }) : null,
    entry.moved?.length ? t("planner:autoUpdate.changeMoved", { count: entry.moved.length }) : null,
    entry.removed.length ? t("planner:autoUpdate.changeRemoved", { count: entry.removed.length }) : null,
  ].filter((part): part is string => Boolean(part));
  try {
    return new Intl.ListFormat(language, { style: "long", type: "conjunction" }).format(parts);
  } catch {
    return parts.join(", ");
  }
}

export function TemplateAutoUpdateDrawer({ open, onOpenChange, nested = false }: { open: boolean; onOpenChange: (open: boolean) => void; nested?: boolean }) {
  const { t, i18n } = useTranslation(["planner"]);
  const { state, revert, setMode, setApproval, acknowledge, restore, accept, dismiss } = useTemplateAutoUpdates(open);
  const [tab, setTab] = useState<"changes" | "sequence" | "versions">("changes");
  const entries = state?.entries ?? [];
  const snapshots = state?.snapshots ?? [];
  const unseen = entries.filter((e) => (e.status === "applied" || e.status === "proposed") && !e.seenAt);
  const newest = entries.find((e) => e.status === "proposed") ?? unseen[0] ?? entries.find((e) => e.status === "applied");
  const intro = newest
    ? t(newest.status === "proposed" ? "planner:autoUpdate.introProposal" : "planner:autoUpdate.introChanges", { name: newest.templateName, changes: changeList(newest, t, i18n.language), days: newest.daysSeen })
    : t("planner:autoUpdate.intro");

  return (
    <LightDrawerShell
      open={open}
      onOpenChange={(v) => {
        if (!v && unseen.length) void acknowledge(unseen.map((e) => e.id));
        onOpenChange(v);
      }}
      hue="amber"
      nested={nested}
      icon={RefreshCcw}
      title={t("planner:autoUpdate.title")}
      description={t("planner:autoUpdate.subtitle")}
    >
      <div className="mx-auto w-full max-w-3xl space-y-4 overflow-y-auto px-4 pt-4 sm:px-6" style={{ paddingBottom: "calc(2rem + env(safe-area-inset-bottom))" }}>
        <div className="flex items-end gap-2">
          <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
          <p className="bubble-bear-update bubble-bear-update-title chat-bubble p-3 text-base leading-relaxed">{intro}</p>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-full bg-amber-50 p-1" role="tablist">
          {(["changes", "sequence", "versions"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn("inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-full px-1 text-sm font-semibold min-[400px]:text-base", tab === k ? "bg-white text-slate-900 shadow-sm" : "text-amber-900")}
            >
              {k === "changes" ? <RefreshCcw className="hidden h-4 w-4 shrink-0 min-[400px]:block" aria-hidden /> : k === "sequence" ? <Route className="hidden h-4 w-4 shrink-0 min-[400px]:block" aria-hidden /> : <History className="hidden h-4 w-4 shrink-0 min-[400px]:block" aria-hidden />}
              {t(`planner:autoUpdate.tabs.${k}`)}
            </button>
          ))}
        </div>

        {tab === "sequence" ? (
          <SequenceTab insights={state?.insights ?? []} loading={!state} />
        ) : tab === "changes" ? (
          entries.length ? (
            entries.map((e) => <EntryCard key={e.id} entry={e} onRevert={() => revert(e.id)} onAccept={() => accept(e.id)} onDismiss={() => dismiss(e.id)} />)
          ) : (
            <p className="rounded-3xl border border-slate-200 bg-white p-4 text-base text-slate-700">{t("planner:autoUpdate.empty")}</p>
          )
        ) : snapshots.length ? (
          <ul className="space-y-2">
            {snapshots.map((s) => (
              <SnapshotRow key={s.id} snap={s} onRestore={() => restore(s.id)} />
            ))}
          </ul>
        ) : (
          <p className="rounded-3xl border border-slate-200 bg-white p-4 text-base text-slate-700">{t("planner:autoUpdate.noSnapshots")}</p>
        )}

        <AutoUpdateSettings
          approval={state?.approval ?? null}
          mode={state?.mode ?? null}
          onApproval={setApproval}
          onMode={setMode}
          onLeave={() => onOpenChange(false)}
        />
      </div>
    </LightDrawerShell>
  );
}
