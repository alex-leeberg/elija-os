import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AnimatePresence, motion } from "framer-motion";
import {
  Loader2,
  MoreHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { KidPlannerCanvas } from "@/components/kid/KidPlannerCanvas";

import type { BuilderConcept } from "@/components/admin/BuilderBar";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { UnifiedDayTimeline, type UnifiedDayTimelineHandle } from "@/components/admin/UnifiedDayTimeline";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { SwitchViewButton } from "@/components/shell/SwitchViewButton";
import { ApplyTemplateDrawer } from "@/components/admin/ApplyTemplateDrawer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useLiveState } from "@/lib/live/LiveStateProvider";


import { useCompletedPlannedDay } from "@/lib/sync/useCompletedPlannedDay";
// AdminSymbolMatrixContext is now provided globally by <SharedAdminMatrixBridge>
// in src/routes/__root.tsx so every face (admin AND kid) resolves concept
// images from the same fresh signed URLs.

import { getAdminSymbols } from "@/server/adminSymbols.functions";
import { undoCompletePlannedItemFn } from "@/server/plannerSync.functions";
import {
  aiFillGapsFn,
  applyTemplateHardOverwriteFn,
} from "@/server/dayPlanCore.functions";
import { listDayTemplatesWithItemsFn } from "@/server/plannerSync.functions";
import { CalendarDrawer } from "@/components/admin/CalendarDrawer";
import { CompletedTodayDrawer } from "@/components/admin/CompletedTodayDrawer";
import { LiveBiometricsCard } from "@/components/admin/LiveBiometricsCard";
import { LiveTabSkeleton } from "@/components/admin/skeletons/LiveTabSkeleton";
import { getElijaTodayIso } from "@/lib/planner/today";

export const Route = createFileRoute("/admin/live")({ component: AdminLive });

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
};

type AdminMatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  asset: { signedUrl: string | null } | null;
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
      imageUrl: m?.asset?.signedUrl ?? undefined,
      tags: c.tags ?? [],
      defaultMinDurationSeconds: c.defaultMinDurationSeconds ?? 0,
      defaultEstimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
      priority: c.priority ?? 0,
      usageCount,
    };
  });
}

function AdminLive() {
  const { t } = useTranslation(["live", "common"]);
  const loadSymbols = useServerFn(getAdminSymbols);
  const listTemplates = useServerFn(listDayTemplatesWithItemsFn);
  const applyTemplate = useServerFn(applyTemplateHardOverwriteFn);
  const aiFillGaps = useServerFn(aiFillGapsFn);
  const undoPlannedFn = useServerFn(undoCompletePlannedItemFn);

  const todayStr = useMemo(() => getElijaTodayIso(), []);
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
  const [kidOverlay, setKidOverlay] = useState(false);
  const timelineRef = useRef<UnifiedDayTimelineHandle>(null);

  // Phase 4 — familyId + readiness + symbol matrix all come from the shared
  // <LiveStateProvider> so Admin and Kid faces render from the same in-memory
  // state instance (zero drift, no duplicate fetches).
  const { familyId } = useLiveState();
  const { completedToday } = useCompletedPlannedDay(familyId, todayStr);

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

  const handleUndoCompletion = useCallback(
    async (plannedDayItemId: string, label: string) => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("admin-auth-required");
        await undoPlannedFn({ data: { accessToken, plannedDayItemId } });
        toast.success(t("live:completed.restored", { label }));
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        toast.error(t("live:completed.undoFailed", { detail }));
      }
    },
    [undoPlannedFn, t],
  );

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
        {/* Top — Live biometrics (heart rate, SpO2, readiness). */}
        <LiveBiometricsCard familyId={familyId} />

        {/* Live Plan header — title on the left, SwitchView + More grouped
            into a single iOS-style glass island on the right. */}
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-primary">
            {t("live:routing.title")}
          </h2>
          <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-card/70 px-1.5 py-1 shadow-sm backdrop-blur-md">
            <SwitchViewButton
              onClick={() => setKidOverlay(true)}
              className="h-7 w-7"
            />
            <Drawer>
              <DrawerTrigger asChild>
                <Button
                  size="icon"
                  variant="secondary"
                  className="h-7 w-7"
                  aria-label={t("live:routing.actions")}
                  title={t("live:routing.actions")}
                  disabled={busyKind !== null}
                >
                  {busyKind ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MoreHorizontal className="h-4 w-4" />
                  )}
                </Button>
              </DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>{t("live:engine.menuTitle")}</DrawerTitle>
                </DrawerHeader>
                <div className="space-y-2 px-4 pb-2">
                  <DrawerClose asChild>
                    <button
                      type="button"
                      onClick={() => {
                        setTimeout(() => setTemplateDialogOpen(true), 0);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/70 px-4 py-3 text-left text-sm font-medium hover:bg-accent"
                    >
                      <Upload className="h-4 w-4" />
                      <span className="flex-1">
                        {t("live:routing.loadTemplate")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        ({templates.length})
                      </span>
                    </button>
                  </DrawerClose>
                  <DrawerClose asChild>
                    <button
                      type="button"
                      onClick={() => void handleAiFillDay()}
                      className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/70 px-4 py-3 text-left text-sm font-medium hover:bg-accent"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span className="flex-1">
                        {t("live:engine.aiFillGaps")}
                      </span>
                    </button>
                  </DrawerClose>
                </div>
                <DrawerFooter>
                  <DrawerClose asChild>
                    <Button variant="outline">{t("common:cancel")}</Button>
                  </DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
            <ApplyTemplateDrawer
              templates={templates}
              open={templateDialogOpen}
              onOpenChange={setTemplateDialogOpen}
              onApply={handleApplyTemplate}
            />
          </div>
        </div>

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
        />

        {/* Bottom — completed-today + shared calendar drawers. */}
        <CompletedTodayDrawer items={completedToday} onUndo={handleUndoCompletion} />
        <CalendarDrawer planDate={todayStr} />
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
                <KidPlannerCanvas embedded onExit={() => setKidOverlay(false)} />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
