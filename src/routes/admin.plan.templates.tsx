import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, Copy, Plus, Rocket, Sprout, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, useContext } from "react";
import { toast } from "sonner";
import { Trans, useTranslation } from "react-i18next";
import { effectiveEnergyDelta } from "@elija-os/core/energy/impactScale";

import { ApplyTemplateDrawer } from "@/components/admin/ApplyTemplateDrawer";
import type { BuilderConcept } from "@/components/admin/BuilderBar";
import { DayTypePicker, type DayType } from "@/components/admin/DayTypePicker";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { TemplateTimelineEditor } from "@/components/admin/TemplateTimelineEditor";
import { TemplateAutoUpdateTemplateNote } from "@/components/admin/templateAutoUpdate/TemplateAutoUpdateBubble";
import { Button } from "@/components/ui/button";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { format, parseISO } from "date-fns";
import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import { cn } from "@/lib/utils";
import { AdminSymbolMatrixContext } from "@/lib/symbols/useConceptImageMap";
import { TemplatesSkeleton } from "@/components/admin/plan/skeletons/PlanMirrorSkeletons";
import { getAdminSymbols } from "@/server/adminSymbols.functions";
import {
  createDayTemplateV2Fn,
  deleteDayTemplateV2Fn,
  duplicateDayTemplateV2Fn,
  listDayTemplatesV2Fn,
  listDayTemplatesWithItemsFn,
  pushTemplateToFutureDaysFn,
  updateDayTemplateMetaFn,
} from "@/server/plannerSync.functions";

export const Route = createFileRoute("/admin/plan/templates")({ component: AdminTemplates });

const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

type Template = {
  id: string;
  name: string;
  defaultWeekdays: string;
  appliesOnVacation: boolean;
  dayType: DayType;
  learnedFrom?: string | null;
};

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
};
type AdminMatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  asset: { signedUrl: string | null } | null;
  fallbackSignedUrl?: string | null;
};

function buildConceptsFromAdminState(
  concepts: AdminConcept[],
  matrixAssets: AdminMatrixAsset[],
  tagUsage: Map<string, number>,
): BuilderConcept[] {
  const byKey = new Map(matrixAssets.map((m) => [m.conceptKey, m]));
  return concepts.map((c) => {
    const usage = (c.tags ?? []).reduce((sum, t) => sum + (tagUsage.get(t) ?? 0), 0);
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
      usageCount: usage,
    };
  });
}

/** `embedded`: opened in the Plan hub's fullscreen overlay, which owns title and X. */
export function AdminTemplates({ embedded = false }: { embedded?: boolean } = {}) {
  const { t, i18n } = useTranslation(["planner", "common"]);
  const loadSymbols = useServerFn(getAdminSymbols);

  const listFn = useServerFn(listDayTemplatesV2Fn);
  const listWithItemsFn = useServerFn(listDayTemplatesWithItemsFn);
  const createFn = useServerFn(createDayTemplateV2Fn);
  const deleteFn = useServerFn(deleteDayTemplateV2Fn);
  const metaFn = useServerFn(updateDayTemplateMetaFn);
  const duplicateFn = useServerFn(duplicateDayTemplateV2Fn);
  const pushFn = useServerFn(pushTemplateToFutureDaysFn);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Anti-FOES: gate empty state until first refresh round-trip completes.
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [availableTags, setAvailableTags] = useState<AvailableTag[]>([]);
  const [adminConcepts, setAdminConcepts] = useState<AdminConcept[] | null>(null);
  const [adminMatrix, setAdminMatrix] = useState<AdminMatrixAsset[]>([]);
  // Keep the already-loaded global pictures until our own matrix arrives.
  const inheritedMatrix = useContext(AdminSymbolMatrixContext);
  const [conceptMeta, setConceptMeta] = useState<Map<string, ConceptMeta>>(new Map());
  const [pushBusy, setPushBusy] = useState(false);
  const [pushDialogOpen, setPushDialogOpen] = useState(false);
  const [pushBlocks, setPushBlocks] = useState<
    Array<{ id?: string; label?: string; isRoutine?: boolean; parentItemId?: string | null }>
  >([]);

  const selected = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? null,
    [templates, selectedId],
  );

  async function refresh(nextSelectId?: string) {
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const list = (await listFn({ data: { accessToken } })) as Template[];
      setTemplates(list);
      if (nextSelectId) setSelectedId(nextSelectId);
      else if (!selectedId && list.length) setSelectedId(list[0].id);
    } finally {
      setLoadedOnce(true);
    }
  }

  useEffect(() => {
    void refresh();
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const r = (await loadSymbols({ data: { accessToken } })) as {
          availableTags?: AvailableTag[];
          concepts?: AdminConcept[];
          matrixAssets?: AdminMatrixAsset[];
        };
        setAvailableTags(r.availableTags ?? []);
        setAdminConcepts(r.concepts ?? []);
        setAdminMatrix(r.matrixAssets ?? []);
        const meta = new Map<string, ConceptMeta>();
        for (const c of r.concepts ?? []) {
          meta.set(c.conceptKey, {
            tags: c.tags ?? [],
            defaultMinDurationSeconds: c.defaultMinDurationSeconds ?? 0,
            defaultEstimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
          });
        }
        setConceptMeta(meta);
      } catch {
        /* ignore */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const concepts: BuilderConcept[] = useMemo(() => {
    if (adminConcepts && adminConcepts.length > 0) {
      const tagUsage = new Map<string, number>();
      for (const t of availableTags) tagUsage.set(t.tag, t.usageCount);
      return buildConceptsFromAdminState(adminConcepts, adminMatrix, tagUsage);
    }
    // Wave 2 — offline-snapshot fallback removed; live cloud is the source.
    return [];
  }, [adminConcepts, adminMatrix, availableTags]);

  async function handleCreate() {
    const name = window.prompt(
      t("planner:templates.promptName"),
      t("planner:templates.defaultName"),
    );
    if (!name) return;
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const created = (await createFn({ data: { accessToken, name } })) as Template;
      await refresh(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:templates.createFailed"));
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm(t("planner:templates.confirmDelete"))) return;
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      await deleteFn({ data: { accessToken, templateId: id } });
      if (selectedId === id) setSelectedId(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:templates.deleteFailed"));
    }
  }

  async function handleDuplicate(id: string) {
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const created = (await duplicateFn({ data: { accessToken, templateId: id } })) as Template;
      await refresh(created.id);
      toast.success(t("planner:templates.duplicated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:templates.duplicateFailed"));
    }
  }

  async function openPushDialog(id: string) {
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const list = (await listWithItemsFn({ data: { accessToken } })) as Array<{
        id: string;
        blocks?: Array<{
          id?: string;
          label?: string;
          isRoutine?: boolean;
          parentItemId?: string | null;
        }>;
      }>;
      const match = list.find((x) => x.id === id);
      setPushBlocks(match?.blocks ?? []);
    } catch {
      setPushBlocks([]);
    }
    setPushDialogOpen(true);
  }

  async function handleConfirmPushLive(templateId: string, templateName: string) {
    setPushBusy(true);
    const tid = toast.loading(t("planner:templates.merging"));
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      const r = (await pushFn({ data: { accessToken, templateId } })) as {
        updatedDays?: number;
      };
      toast.success(
        t("planner:templates.pushedNamed", { name: templateName, count: r.updatedDays ?? 0 }),
        { id: tid },
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:templates.pushFailed"), {
        id: tid,
      });
      throw err;
    } finally {
      setPushBusy(false);
    }
  }

  async function patchMeta(id: string, patch: Partial<Template>) {
    setTemplates((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      await metaFn({
        data: {
          accessToken,
          templateId: id,
          ...("name" in patch ? { name: patch.name } : {}),
          ...("defaultWeekdays" in patch ? { defaultWeekdays: patch.defaultWeekdays } : {}),
          ...("dayType" in patch ? { dayType: patch.dayType } : {}),
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:templates.updateFailed"));
      void refresh();
    }
  }

  function toggleWeekday(t: Template, day: string) {
    const set = new Set(
      t.defaultWeekdays
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
    if (set.has(day)) set.delete(day);
    else set.add(day);
    void patchMeta(t.id, { defaultWeekdays: Array.from(set).join(",") });
  }

  const selectedDays = useMemo(() => {
    if (!selected) return new Set<string>();
    return new Set(
      selected.defaultWeekdays
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
  }, [selected]);

  if (!loadedOnce) return <TemplatesSkeleton />;

  return (
    <AdminSymbolMatrixContext.Provider value={adminMatrix.length > 0 ? adminMatrix : inheritedMatrix}>
      <section className="space-y-3">
        {/* Compact spoke header: back chevron to the Plan Hub, no header card. */}
        <div className="flex items-end justify-between gap-2 px-1 pt-1">
          {embedded ? (
            <p className="min-w-0 text-base text-muted-foreground">{t("planner:templates.overlayHint")}</p>
          ) : (
            <div className="min-w-0">
              <Link
                to="/admin/plan"
                className="-ml-1 inline-flex items-center gap-1 text-sm font-semibold text-bright"
              >
                <ChevronLeft className="h-4 w-4" />
                {t("nav:plan")}
              </Link>
              <h1 className="mt-1 text-[28px] font-bold tracking-tight text-foreground">
                {t("planner:templates.title")}
              </h1>
            </div>
          )}
          <Button
            size="sm"
            variant="bright"
            className="rounded-full"
            onClick={() => void handleCreate()}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> {t("planner:templates.new")}
          </Button>
        </div>

        {/* Horizontal pill row of templates */}
        <div className="-mx-1 flex snap-x snap-mandatory items-center gap-1.5 overflow-x-auto px-1 pb-1">
          {templates.length === 0 ? (
            <p className="px-2 py-4 text-sm text-muted-foreground">
              <Trans i18nKey="planner:templates.empty" components={{ 1: <strong /> }} />
            </p>
          ) : null}
          {templates.map((t) => {
            const active = t.id === selectedId;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={cn(
                  "shrink-0 snap-start rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "border-transparent bg-bright text-bright-foreground shadow-sm"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {t.learnedFrom != null ? <Sprout className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : null}
                <LocalizedLabel entity="day_template" id={t.id} text={t.name} />
              </button>
            );
          })}
        </div>

        {/* Selected template editor */}
        {selected ? (
          <div className="rounded-2xl bg-card ring-1 ring-black/[0.04] p-3 text-card-foreground">
            {/* Meta strip */}
            <div className="mb-3 space-y-3">
              {selected.learnedFrom != null ? (
                <p className="learn-origin-note flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold">
                  <Sprout className="h-4 w-4 shrink-0" aria-hidden />
                  {selected.learnedFrom
                    ? t("planner:learning.templateOrigin", { date: format(parseISO(selected.learnedFrom), "EEEE, d. MMMM", { locale: dateLocaleFor(i18n.language) }) })
                    : t("planner:learning.templateOriginNoDate")}
                </p>
              ) : null}
              <div className="flex items-center gap-2">
                <input
                  value={selected.name}
                  onChange={(e) =>
                    setTemplates((prev) =>
                      prev.map((t) => (t.id === selected.id ? { ...t, name: e.target.value } : t)),
                    )
                  }
                  onBlur={(e) => void patchMeta(selected.id, { name: e.target.value })}
                  className="min-w-0 flex-1 bg-transparent text-lg font-semibold tracking-tight outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleDuplicate(selected.id)}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={t("planner:templates.duplicateAria")}
                  title={t("planner:templates.duplicateTitle")}
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(selected.id)}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={t("planner:templates.deleteAria")}
                  title={t("planner:templates.deleteTitle")}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* Weekday toggles */}
              <div className="flex flex-wrap gap-1">
                {WEEKDAY_KEYS.map((dayKey) => (
                  <button
                    key={dayKey}
                    type="button"
                    onClick={() => toggleWeekday(selected, dayKey)}
                    className={cn(
                      "h-7 w-9 rounded-md text-sm font-semibold transition-colors",
                      selectedDays.has(dayKey)
                        ? "bg-bright text-bright-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/70",
                    )}
                  >
                    {t(`planner:templates.weekdays.${dayKey}`)}
                  </button>
                ))}
              </div>

              {/* Day type picker */}
              <DayTypePicker
                value={selected.dayType}
                onChange={(next) => void patchMeta(selected.id, { dayType: next })}
                size="sm"
              />

              {/* Push live */}
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pushBusy}
                  onClick={() => void openPushDialog(selected.id)}
                >
                  <Rocket className="mr-1.5 h-3.5 w-3.5" />
                  {t("planner:templates.pushLive")}
                </Button>
              </div>
            </div>

            <TemplateAutoUpdateTemplateNote templateId={selected.id} />
            <TemplateTimelineEditor
              templateId={selected.id}
              concepts={concepts}
              availableTags={availableTags}
            />
          </div>
        ) : (
          <p className="rounded-2xl bg-card ring-1 ring-black/[0.04] p-8 text-center text-sm text-muted-foreground">
            {t("planner:templates.selectHint")}
          </p>
        )}
      </section>
      {selected ? (
        <ApplyTemplateDrawer
          templates={[{ id: selected.id, name: selected.name, blocks: pushBlocks }]}
          open={pushDialogOpen}
          onOpenChange={setPushDialogOpen}
          onApply={handleConfirmPushLive}
        />
      ) : null}
    </AdminSymbolMatrixContext.Provider>
  );
}
