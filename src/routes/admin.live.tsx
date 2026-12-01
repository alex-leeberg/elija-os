import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AnimatePresence, motion } from "framer-motion";
import {
  Loader2,
  MoreHorizontal,
  Volume2,
  VolumeX,
  Sparkles,
  Upload,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { effectiveEnergyDelta } from "@elija-os/core/energy/impactScale";

import { trackEvent } from "@/lib/analytics/track";
import { KidPlannerCanvas } from "@/components/kid/KidPlannerCanvas";
import { liveViewSearch, shouldOpenKidView } from "@/lib/demo/liveViewSearch";


import type { BuilderConcept } from "@/components/admin/BuilderBar";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { UnifiedDayTimeline, type UnifiedDayTimelineHandle } from "@/components/admin/UnifiedDayTimeline";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/icon-chip";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { LiveCommandBar } from "@/components/admin/LiveCommandBar";
import { setParentTalkerMuted, useParentTalkerState } from "@/lib/kid/parentTalkerPlayer";
import { ApplyTemplateDrawer } from "@/components/admin/ApplyTemplateDrawer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { useLiveState } from "@/lib/live/LiveStateProvider";


// AdminSymbolMatrixContext is now provided globally by <SharedAdminMatrixBridge>
// in src/routes/__root.tsx so every face (admin AND kid) resolves concept
// images from the same fresh signed URLs.

import { getAdminSymbols } from "@/server/adminSymbols.functions";

import {
  aiFillGapsFn,
  applyTemplateHardOverwriteFn,
} from "@/server/dayPlanCore.functions";
import { listDayTemplatesWithItemsFn } from "@/server/plannerSync.functions";
import { CalendarDrawer } from "@/components/admin/CalendarDrawer";
import { TalkInterpreterPanel } from "@/components/live/TalkInterpreterPanel";
import { UpcomingMedicalStrip } from "@/components/admin/medical/UpcomingMedicalStrip";
import { LiveTabSkeleton } from "@/components/admin/skeletons/LiveTabSkeleton";
import { useElijaDayKey } from "@/lib/planner/useElijaDayKey";
import { berlinDateISO } from "@/lib/time/berlinNow";
import { DayRolloverBox } from "@/components/admin/DayRolloverBox";
import { resolveLiveDayKey } from "@elija-os/core/planner/dayRollover";
import { DEMO_MASTER_FAMILY_ID, DEMO_SANDBOX_FAMILY_ID } from "@/lib/demo/sandboxPolicy";
import { getDayRolloverStateFn } from "@/server/dayRollover.functions";
import { setKidViewActive } from "@/lib/demo/demoHighlightStore";
import { FounderRegieBox } from "@/components/demo/FounderRegieBox";
import { DayAdjustDrawer } from "@/components/admin/templateAutoUpdate/DayAdjustDrawer";
import { StreakProtection } from "@/components/admin/live/StreakProtection";
import { HardHat, Shuffle } from "lucide-react";



export const Route = createFileRoute("/admin/live")({
  head: () => ({ meta: [
    { title: "Eltern-Live | Elija OS" },
    { name: "description", content: "Der aktuelle Tagesplan und die Kommunikation deiner Familie in Elija OS." },
    { property: "og:title", content: "Eltern-Live | Elija OS" },
    { property: "og:description", content: "Tagesplan und Familienkommunikation in der Elternansicht von Elija OS." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  // `?view=kid` seeds the in-place Kid View overlay on the first render, so the
  // public demo can land directly on the child face without a redirect or a
  // post-mount effect (both flicker the cockpit).
  // Optional by construction: `{ view?: "kid" }` (never `view: undefined`), so
  // every existing link/redirect to `/admin/live` stays valid without a
  // `search` prop.
  validateSearch: (search: Record<string, unknown>): { view?: "kid" } =>
    search.view === "kid" ? { view: "kid" } : {},

  component: AdminLive,
});

type ConceptMeta = {
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes?: number | null;
};

type AdminConcept = {
  id: string;
  conceptKey: string;
  label: string;
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes?: number | null;
  priority?: number;
  energyImpact?: "charge" | "drain" | "neutral" | null;
  cognitiveLoadInt?: 1 | 2 | 3 | null;
  energyDelta?: number | null;
  autologKind?: string | null;
  autologEnabled?: boolean | null;
};

type AdminMatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  asset: { signedUrl: string | null } | null;
  fallbackSignedUrl?: string | null;
};

type DayTemplateLite = {
  id: string;
  name: string;
  blocks: Array<unknown>;
};

function buildConceptsFromAdmin(
  concepts: AdminConcept[],
  matrix: AdminMatrixAsset[],
  tagUsage: Map<string, number>,
): BuilderConcept[] {
  const byKey = new Map(matrix.map((m) => [m.conceptKey, m]));
  return concepts.map((c) => {
    const usageCount = (c.tags ?? []).reduce(
      (sum, tag) => sum + (tagUsage.get(tag) ?? 0),
      0,
    );
    const m = byKey.get(c.conceptKey);
    return {
      conceptId: c.conceptKey,
      label: c.label,
      glyph: m?.glyph ?? "□",
      imageUrl: m?.asset?.signedUrl ?? m?.fallbackSignedUrl ?? undefined,
      tags: c.tags ?? [],
      defaultMinDurationSeconds: c.defaultMinDurationSeconds ?? 0,
      defaultEstimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
      energyDelta: effectiveEnergyDelta({
        energyDelta: c.energyDelta ?? null,
        energyImpact: c.energyImpact ?? null,
        cognitiveLoad: c.cognitiveLoadInt ?? null,
      }),
      priority: c.priority ?? 0,
      usageCount,
      autologKind: c.autologKind ?? null,
      autologEnabled: c.autologEnabled ?? true,
    };
  });
}

function AdminLive() {
  const { t, i18n } = useTranslation(["live", "common"]);
  const { muted: talkerMuted } = useParentTalkerState();
  const loadSymbols = useServerFn(getAdminSymbols);
  const listTemplates = useServerFn(listDayTemplatesWithItemsFn);
  const applyTemplate = useServerFn(applyTemplateHardOverwriteFn);
  const aiFillGaps = useServerFn(aiFillGapsFn);

  // Ticking day key (03:00 Berlin rollover) — an app left open overnight now
  // switches to the new day by itself instead of showing yesterday's protocol.
  const dayKey = useElijaDayKey();
  // Display-only look-ahead: when the parent ended the day early, the live view
  // renders tomorrow's plan_date. Expires by itself once the rollover catches up.
  const [overrideDate, setOverrideDate] = useState<string | null>(null);
  // Phase 4 — familyId + readiness + symbol matrix all come from the shared
  // <LiveStateProvider> so Admin and Kid faces render from the same state.
  const { familyId } = useLiveState();
  const isDemoFamily =
    familyId === DEMO_MASTER_FAMILY_ID || familyId === DEMO_SANDBOX_FAMILY_ID;
  const todayStr = resolveLiveDayKey({ dayKey, overrideDate, isDemo: isDemoFamily }).dayKey;
  const _router = useRouter();
  void _router; // reserved for future use; refresh is handled by useServerFn calls.





  const [availableTags, setAvailableTags] = useState<AvailableTag[]>([]);
  const [adminConcepts, setAdminConcepts] = useState<AdminConcept[] | null>(null);
  const [adminMatrix, setAdminMatrix] = useState<AdminMatrixAsset[]>([]);
  const [conceptMeta, setConceptMeta] = useState<Map<string, ConceptMeta>>(new Map());
  const [templates, setTemplates] = useState<DayTemplateLite[]>([]);
  const [busyKind, setBusyKind] = useState<null | "template" | "ai">(null);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  // Phase 4.3 — in-place Kid View overlay. Tapping <SwitchViewButton>
  // sets this true, mounting <KidPlannerCanvas embedded /> over the
  // admin UI inside an AnimatePresence crossfade. The route never
  // changes, so there's zero auth re-check and zero state teardown.
  const { view } = Route.useSearch();
  const [kidOverlay, setKidOverlay] = useState(() => shouldOpenKidView(view));
  const [nowFocusRequestKey, setNowFocusRequestKey] = useState(0);
  const navigate = useNavigate();
  // Keep the URL in step with the visible face so a reload (or a shared demo
  // link) reopens the same view. Replace, never push — this is not history.
  const showKidView = useCallback(
    (next: boolean) => {
      setKidOverlay(next);
      if (!next) setNowFocusRequestKey((current) => current + 1);
      trackEvent(next ? "view_switched_kid" : "view_switched_parent");
      void navigate({ to: ".", search: liveViewSearch(next), replace: true });
    },
    [navigate],
  );
  // The header's child avatar navigates here with `?view=kid`, which may not be
  // a fresh mount (the parent was already on this page editing the plan). Only
  // opens — closing writes a non-kid search, so this can never fight the parent.
  useEffect(() => {
    if (shouldOpenKidView(view)) setKidOverlay(true);
  }, [view]);
  // The public demo's Founder's Hub needs to know which face is on screen to
  // pick its guidance copy. No-op for a paying parent.
  useEffect(() => {
    setKidViewActive(kidOverlay);
    return () => setKidViewActive(false);
  }, [kidOverlay]);

  const timelineRef = useRef<UnifiedDayTimelineHandle>(null);
  const [dayAdjustOpen, setDayAdjustOpen] = useState(false);
  const [streakOpen, setStreakOpen] = useState(false);

  // Hydrate the look-ahead once per day key, so a reload (or a second device)
  // keeps showing tomorrow after the parent ended the day early.
  const loadRolloverState = useServerFn(getDayRolloverStateFn);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      try {
        const state = (await loadRolloverState({ data: { accessToken } })) as {
          overrideDate: string | null;
        };
        if (!cancelled) setOverrideDate(state.overrideDate);
      } catch {
        // Non-critical: without it the live view simply shows the real today.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadRolloverState, dayKey]);

  const { sharedCalendarAvailable } = useAdminFamilyId();

  // Load concepts + matrix for the BuilderBar embedded inside UnifiedDayTimeline.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const result = (await loadSymbols({ data: { accessToken } })) as {
          availableTags?: AvailableTag[];
          concepts?: AdminConcept[];
          matrixAssets?: AdminMatrixAsset[];
        };
        if (cancelled) return;
        setAvailableTags(result.availableTags ?? []);
        setAdminConcepts(result.concepts ?? []);
        setAdminMatrix(result.matrixAssets ?? []);
        const meta = new Map<string, ConceptMeta>();
        for (const c of result.concepts ?? []) {
          meta.set(c.conceptKey, {
            tags: c.tags ?? [],
            defaultMinDurationSeconds: c.defaultMinDurationSeconds ?? 0,
            defaultEstimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
          });
        }
        setConceptMeta(meta);
      } catch {
        /* offline / non-fatal */
      }
    }
    void load();
    function onVisibility() {
      if (document.visibilityState === "visible") void load();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadSymbols]);

  // Fetch new-system day templates (Standardtage) for the header dropdown.
  const refreshTemplates = useCallback(async () => {
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const result = (await listTemplates({ data: { accessToken } })) as DayTemplateLite[];
      setTemplates(result ?? []);
    } catch {
      /* non-fatal */
    }
  }, [listTemplates]);

  useEffect(() => {
    void refreshTemplates();
  }, [refreshTemplates]);

  const builderConcepts: BuilderConcept[] = useMemo(() => {
    if (adminConcepts && adminConcepts.length > 0) {
      const tagUsage = new Map<string, number>();
      for (const t of availableTags) tagUsage.set(t.tag, t.usageCount);
      return buildConceptsFromAdmin(adminConcepts, adminMatrix, tagUsage);
    }
    // Wave 2 — offline-snapshot fallback removed. The live cloud fetch above
    // is the single source of truth; we render an empty builder briefly until
    // the server-fn returns.
    return [];
  }, [adminConcepts, adminMatrix, availableTags]);


  const handleApplyTemplate = useCallback(
    async (templateId: string, templateName: string) => {
      setBusyKind("template");
      const tid = toast.loading(t("live:engine.applyingTemplate", { name: templateName }));
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("admin-auth-required");
        const result = (await applyTemplate({
          data: { accessToken, planDate: todayStr, templateId },
        })) as {
          preservedCount: number;
          deletedCount: number;
          insertedCount: number;
        };
        // Refresh BEFORE resolving so the drawer only closes once the
        // timeline shows the new rows.
        await timelineRef.current?.refresh();
        toast.success(
          t("live:engine.templateApplied", {
            preserved: result.preservedCount,
            inserted: result.insertedCount,
          }),
          { id: tid },
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("live:engine.templateFailed"), {
          id: tid,
        });
        // Re-throw so AsyncButton stops the spinner via its own catch path
        // instead of hanging on a swallowed rejection.
        throw err;
      } finally {
        setBusyKind(null);
      }
    },
    [applyTemplate, todayStr, t],
  );

  const handleAiFillDay = useCallback(async () => {
    setBusyKind("ai");
    const tid = toast.loading(t("live:engine.aiFilling"));
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      const result = (await aiFillGaps({
        data: { accessToken, planDate: todayStr },
      })) as {
        ok: boolean;
        locked?: boolean;
        gapCount: number;
        insertedCount: number;
        rejectedOutsideGapCount: number;
        rejectedUnknownConceptCount?: number;
        unknownConceptKeys?: string[];
      };
      if (!result.ok && result.locked) {
        toast.error(t("live:engine.locked"), { id: tid });
        return;
      }
      toast.success(
        t("live:engine.aiFilled", {
          inserted: result.insertedCount,
          rejected: result.rejectedOutsideGapCount,
        }),
        { id: tid },
      );
      const unknown = result.rejectedUnknownConceptCount ?? 0;
      if (unknown > 0) {
        toast.warning(
          t("live:engine.aiUnknownConcepts", {
            count: unknown,
            keys: (result.unknownConceptKeys ?? []).join(", "),
          }),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("live:engine.aiFailed"), {
        id: tid,
      });
    } finally {
      setBusyKind(null);
    }
  }, [aiFillGaps, todayStr, t]);


  // Anti-FOES: until both the symbols catalogue and the live family id are
  // ready, the Live tab would render an empty Builder and a "Noch kein Plan…"
  // strip. Show the geometric placeholder instead.
  const isFirstPaint = adminConcepts === null || !familyId;

  return (
    <>
      {isFirstPaint ? <LiveTabSkeleton /> : null}
      <section
        className="space-y-2 pb-[calc(6rem+env(safe-area-inset-bottom))]"
        style={isFirstPaint ? { display: "none" } : undefined}
      >
        <ApplyTemplateDrawer
          templates={templates}
          open={templateDialogOpen}
          onOpenChange={setTemplateDialogOpen}
          onApply={handleApplyTemplate}
        />

        {/* Unified timeline — embeds the Activity Toolbox pills above the queue
            and the TikTok + Clear-Day footer pill at the bottom. */}
        <UnifiedDayTimeline
          ref={timelineRef}
          planDate={todayStr}
          theme="blue"
          mode="live"
          concepts={builderConcepts}
          availableTags={availableTags}
          autoBootstrap
          familyId={familyId}
          nowFocusRequestKey={nowFocusRequestKey}
          renderLiveCommandBar={({ collapsed, toggle }) => (
            <LiveCommandBar
              familyId={familyId}
              planDate={todayStr}
              dateLabel={`${new Date(`${isDemoFamily ? berlinDateISO() : todayStr}T12:00:00Z`).toLocaleDateString(i18n.language, {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}${todayStr !== dayKey ? ` · ${t("live:rollover.tomorrowBadge")}` : ""}`}
              collapsed={collapsed}
              onToggleToolbox={toggle}
              onSwitchToKid={() => showKidView(true)}
              actions={
                <Drawer>
                  <DrawerTrigger asChild>
                    <Button
                      size="icon"
                      aria-label={t("live:routing.actions")}
                      variant="ghost"
                      className="relative h-11 w-11 rounded-full focus-ring"
                      title={t("live:routing.actions")}
                      disabled={busyKind !== null}
                    >
                      {busyKind ? <Loader2 className="h-5 w-5 animate-spin" /> : <MoreHorizontal className="h-5 w-5" />}
                      {talkerMuted ? (
                        <span aria-hidden className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-elija-void text-elija-foreground ring-2 ring-background">
                          <VolumeX className="h-3 w-3" />
                        </span>
                      ) : null}
                    </Button>
                  </DrawerTrigger>
                  <DrawerContent>
                    <DrawerHeader><DrawerTitle>{t("live:engine.menuTitle")}</DrawerTitle></DrawerHeader>
                    <div className="space-y-2 px-4 pb-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!talkerMuted}
                        onClick={() => setParentTalkerMuted(!talkerMuted)}
                        className="glass-slate focus-ring flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-medium transition-shadow hover:shadow-md"
                      >
                        <IconChip size="sm">{talkerMuted ? <VolumeX /> : <Volume2 />}</IconChip>
                        <span className="flex-1">{t("live:parentTalker.soundRow")}</span>
                        <span className="text-sm font-semibold text-slate-700">{talkerMuted ? t("live:parentTalker.soundOff") : t("live:parentTalker.soundOn")}</span>
                        <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${talkerMuted ? "bg-slate-300" : "bg-bright"}`}>
                          <span className={`absolute top-1 h-5 w-5 rounded-full bg-background shadow transition-all ${talkerMuted ? "left-1" : "left-6"}`} />
                        </span>
                      </button>
                      <DrawerClose asChild>
                        <button type="button" onClick={() => setTimeout(() => setTemplateDialogOpen(true), 0)} className="glass-slate focus-ring flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-medium transition-shadow hover:shadow-md">
                          <IconChip size="sm"><Upload /></IconChip>
                          <span className="flex-1">{t("live:routing.loadTemplate")}</span>
                          <span className="text-sm tabular-nums text-muted-foreground">({templates.length})</span>
                        </button>
                      </DrawerClose>
                      <DrawerClose asChild>
                        <button type="button" onClick={() => setTimeout(() => setDayAdjustOpen(true), 0)} className="glass-slate focus-ring flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-medium transition-shadow hover:shadow-md">
                          <IconChip size="sm"><Shuffle /></IconChip>
                          <span className="flex-1">{t("planner:dayAdjust.open")}</span>
                        </button>
                      </DrawerClose>
                      <DrawerClose asChild>
                        <button type="button" onClick={() => setTimeout(() => setStreakOpen(true), 0)} className="glass-slate focus-ring flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-medium transition-shadow hover:shadow-md">
                          <IconChip size="sm"><HardHat /></IconChip>
                          <span className="flex-1">{t("live:streak.title")}</span>
                        </button>
                      </DrawerClose>
                      <DrawerClose asChild>
                        <button type="button" onClick={() => void handleAiFillDay()} className="glass-slate focus-ring flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-medium transition-shadow hover:shadow-md">
                          <IconChip size="sm"><Sparkles /></IconChip>
                          <span className="flex-1">{t("live:engine.aiFillGaps")}</span>
                        </button>
                      </DrawerClose>
                      <DrawerClose asChild>
                        <button type="button" onClick={() => setTimeout(() => timelineRef.current?.openClearDay(), 0)} className="glass-slate focus-ring flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-medium text-red-700 transition-shadow hover:shadow-md">
                          <IconChip size="sm"><Trash2 className="text-red-700" /></IconChip>
                          <span className="flex-1">{t("planner:timeline.clearDay.button")}</span>
                        </button>
                      </DrawerClose>
                    </div>
                    <DrawerFooter><DrawerClose asChild><Button variant="outline">{t("common:cancel")}</Button></DrawerClose></DrawerFooter>
                  </DrawerContent>
                </Drawer>
              }
            />
          )}
          beforeControlBox={
            <>
              <UpcomingMedicalStrip planDate={todayStr} surface="live" />
              {/* Directly after the day plan, above the Kid-View control box.
                  The old "Heute erledigt" drawer is gone: completed rows now
                  stay in the day plan itself as protocol lines. */}
              {sharedCalendarAvailable ? <CalendarDrawer planDate={todayStr} /> : null}
              {/* Tageswechsel — when does the day flip, what comes next, and
                  may I end the day early? Above the Kid-View control box. */}
            </>
          }
          afterControlButton={
            <DayRolloverBox
              planDate={todayStr}
              onDayChange={(next) => setOverrideDate(next)}
            />
          }
        />

        {/* What the bear noticed in the child's own sentences — parents only.
            Lives at the very bottom, under the Kid-View control box. */}
        <TalkInterpreterPanel />

        {/* Founder-only Regie-Kasten — renders nothing for visitors or tenants. */}
        <FounderRegieBox />
        {streakOpen ? <StreakProtection bannerless open={streakOpen} onOpenChange={setStreakOpen} onChanged={() => timelineRef.current?.refresh()} /> : null}
        <DayAdjustDrawer open={dayAdjustOpen} onOpenChange={setDayAdjustOpen} planDate={todayStr} onChanged={() => timelineRef.current?.refresh()} />
      </section>








      {/* Phase 4.3 — in-place Kid View overlay. Portaled to document.body
          so it escapes the admin shell (header/nav) and covers the full
          viewport with the highest z-index. */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {kidOverlay && (
              <motion.div
                key="kid-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="fixed inset-0 z-[100] h-full w-full overflow-y-auto bg-background"
              >
                <KidPlannerCanvas embedded onExit={() => showKidView(false)} />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
