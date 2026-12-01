/**
 * Phase 3 + Custom metrics — Timeline tag filter bar.
 *
 * Chips are assembled dynamically via `buildTagBar()` from:
 *  - synthetic boolean flags + Tier A mood/sleep (always present)
 *  - Tier B promoted DB metrics (weight, height, heart_rate, sleep_score)
 *  - remaining DB metrics as Tier C presence-only chips
 *  - concept tags from `DayRow.dominantTags`
 *
 * A trailing `+` chip opens `CreateMetricDrawer` so the PO can register a
 * new tracker on the fly. Tier C chips hide the deep-filter gear (operator
 * support requires per-day aggregates).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Plus, Settings2, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/icon-chip";
import { cn } from "@/lib/utils";
import {
  buildTagBar,
  supportsDeepFilter,
  type ActiveCondition,
  type DbMetric,
  type TagDef,
} from "@/lib/timeline/tagRegistry";
import { TimelineDeepFilterDrawer } from "@/components/admin/TimelineDeepFilterDrawer";
import { CreateMetricDrawer } from "@/components/admin/CreateMetricDrawer";
import { listFilterableMetricsFn } from "@/server/customMetrics.functions";
import { useTagMru } from "@/lib/preferences/useTagMru";
import { useBrandLogo } from "@/lib/branding/useBrandLogo";

const METRICS_QUERY_KEY = ["filterable-metrics"] as const;

export function TimelineTagBar({
  conceptTags,
  activeTags,
  conditions,
  onTagsChange,
  onConditionsChange,
  matchedCount,
  compact = false,
}: {
  conceptTags: string[];
  activeTags: string[];
  conditions: ActiveCondition[];
  onTagsChange: (tags: string[]) => void;
  onConditionsChange: (conditions: ActiveCondition[]) => void;
  /** Pure presentational — small "{n} matches" counter when filters are active. */
  matchedCount?: number;
  /** Brain command-bar mode: one mobile filter action, pills from tablet up. */
  compact?: boolean;
}) {
  const { t } = useTranslation(["history", "common"]);
  const [expanded, setExpanded] = useState(false);
  const [deepFilterTag, setDeepFilterTag] = useState<TagDef | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [railEdges, setRailEdges] = useState({ left: false, right: true });
  const railRef = useRef<HTMLDivElement>(null);
  const brandLogo = useBrandLogo();

  const listFn = useServerFn(listFilterableMetricsFn);
  const queryClient = useQueryClient();

  const metricsQuery = useQuery({
    queryKey: METRICS_QUERY_KEY,
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) return { ok: true as const, metrics: [] };
      return listFn({ data: { accessToken } });
    },
    staleTime: 60_000,
  });

  const dbMetrics: DbMetric[] = useMemo(
    () =>
      (metricsQuery.data?.metrics ?? []).map((m) => ({
        key: m.key,
        label: m.label,
        category: m.category,
        unit: m.unit,
      })),
    [metricsQuery.data],
  );

  const allTagsRaw = useMemo<TagDef[]>(
    () => buildTagBar({ conceptTags, dbMetrics }),
    [conceptTags, dbMetrics],
  );

  const { bump, order } = useTagMru();
  const allTags = useMemo<TagDef[]>(() => {
    const byId = new Map(allTagsRaw.map((t) => [t.id, t]));
    const ordered = order(allTagsRaw.map((t) => t.id));
    return ordered.map((id) => byId.get(id)!).filter(Boolean);
  }, [allTagsRaw, order]);

  const tagById = useMemo(() => new Map(allTags.map((t) => [t.id, t])), [allTags]);

  function toggleTag(id: string) {
    bump(id);
    onTagsChange(
      activeTags.includes(id) ? activeTags.filter((t) => t !== id) : [...activeTags, id],
    );
  }

  function applyCondition(next: ActiveCondition) {
    bump(next.tagId);
    const without = conditions.filter((c) => c.tagId !== next.tagId);
    onConditionsChange([...without, next]);
    if (!activeTags.includes(next.tagId)) onTagsChange([...activeTags, next.tagId]);
  }

  function clearCondition(tagId: string) {
    onConditionsChange(conditions.filter((c) => c.tagId !== tagId));
  }

  function clearAll() {
    onTagsChange([]);
    onConditionsChange([]);
  }

  useEffect(() => {
    if (deepFilterTag && !tagById.has(deepFilterTag.id)) setDeepFilterTag(null);
  }, [deepFilterTag, tagById]);

  function syncRailEdges() {
    const rail = railRef.current;
    if (!rail) return;
    const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
    setRailEdges({ left: rail.scrollLeft > 2, right: rail.scrollLeft < max - 2 });
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(syncRailEdges);
    window.addEventListener("resize", syncRailEdges);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", syncRailEdges);
    };
  }, [expanded, allTags.length]);

  const hasActive = activeTags.length > 0 || conditions.length > 0;
  const conditionByTag = new Map(conditions.map((c) => [c.tagId, c]));
  return (
    <div className={cn("min-w-0 max-w-full", compact ? "brain-filter-compact" : "rounded-2xl border border-border glass-slate px-2 py-2")}>
      <div className="grid min-w-0 max-w-full grid-cols-[auto_auto_minmax(0,1fr)] items-start gap-1.5">
        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-background shadow-sm" aria-hidden="true">
          <img src={brandLogo} alt="" className="h-full w-full object-contain p-1" />
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setExpanded((v) => !v)}
          aria-label={t(expanded ? "history:timeline.filters.collapse" : "history:timeline.filters.expand")}
          className="relative h-11 w-11 rounded-full p-0"
        >
          {compact && hasActive ? <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-foreground px-1 text-sm font-semibold text-background">{activeTags.length + conditions.length}</span> : null}
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
        <div
          className={cn(
            "relative min-w-0 overflow-hidden transition-[max-height] duration-200",
            expanded ? "max-h-[9rem]" : "max-h-12",
          )}
        >
          {railEdges.left ? <span className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-linear-to-r from-background/95 to-transparent" aria-hidden /> : null}
          {railEdges.right ? <span className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-linear-to-l from-background/95 to-transparent" aria-hidden /> : null}
           <div ref={railRef} onScroll={syncRailEdges} className={cn("horizontal-pan-rail hide-scrollbar flex min-w-0 gap-1.5", railEdges.left && "pl-7", railEdges.right && "pr-10", expanded ? "max-h-[9rem] flex-wrap overflow-y-auto" : "items-center overflow-x-auto")}>
          {allTags.map((tag) => {
            const isActive = activeTags.includes(tag.id);
            const hasDeep = supportsDeepFilter(tag);
            const cond = conditionByTag.get(tag.id);
            const Icon = tag.icon;
            const label = tag.labelKey ? t(`history:timeline.filters.${tag.labelKey}`) : tag.label;
            return (
              <div key={tag.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  aria-pressed={isActive}
                  className={cn(
                    "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border glass-slate pl-1.5 pr-3 text-sm font-medium shadow-sm transition-colors",
                    isActive
                      ? "border-foreground bg-foreground text-primary-foreground ring-2 ring-foreground/25"
                      : "border-border glass-slate text-slate-700 hover:text-foreground",
                    hasDeep && isActive && "rounded-r-none border-r-0",
                  )}
                >
                  {tag.kind !== "concept" ? (
                    <IconChip
                      size="sm"
                      tone={isActive ? "slate" : "blue"}
                      className={cn(
                        "h-8 w-8 rounded-full",
                        // On the filled active pill the chip must not go
                        // light-on-light: it keeps the pill's own ink colour.
                        isActive && "bg-primary-foreground/20 text-primary-foreground",
                      )}
                    >
                      <Icon aria-hidden />
                    </IconChip>
                  ) : null}
                  <span className="whitespace-nowrap">{label}</span>
                  {cond ? (
                    <span className="rounded bg-white/15 px-1 text-sm font-semibold">
                      {opSymbol(cond.op)}
                      {cond.value}
                    </span>
                  ) : null}
                </button>
                {hasDeep && isActive ? (
                  <button
                    type="button"
                    onClick={() => setDeepFilterTag(tag)}
                    aria-label={t("history:timeline.filters.deep", { label })}
                    className={cn(
                      "inline-flex h-11 w-9 items-center justify-center rounded-r-full border border-l-0 text-sm",
                      "border-foreground bg-foreground text-primary-foreground",
                    )}
                  >
                    <Settings2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            aria-label={t("history:customMetric.addTooltip", {
              defaultValue: "Add a custom tracker",
            })}
            title={t("history:customMetric.addTooltip", {
              defaultValue: "Add a custom tracker",
            })}
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full border border-dashed border-border bg-background px-3 text-sm font-medium text-slate-700 transition-colors hover:glass-slate hover:text-foreground"
          >
            <Plus className="h-4 w-4" aria-hidden />
            <span>{t("history:customMetric.addChip", { defaultValue: "New" })}</span>
          </button>
          </div>
        </div>

        {hasActive ? (
          <div className={cn("flex justify-end", compact ? "col-span-2" : "col-span-3")}>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={clearAll}
              aria-label={t("history:timeline.filters.reset")}
              title={t("history:timeline.filters.reset")}
              className="h-9 w-9 rounded-full p-0 text-muted-foreground"
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        ) : null}
      </div>

      {hasActive && typeof matchedCount === "number" ? (
        <p className="mt-1 px-1 text-sm text-muted-foreground">
          {t("history:timeline.filters.matches", { count: matchedCount })}
        </p>
      ) : null}

      <TimelineDeepFilterDrawer
        open={deepFilterTag !== null}
        onOpenChange={(o) => {
          if (!o) setDeepFilterTag(null);
        }}
        tag={deepFilterTag}
        current={deepFilterTag ? (conditionByTag.get(deepFilterTag.id) ?? null) : null}
        onApply={applyCondition}
        onClear={() => deepFilterTag && clearCondition(deepFilterTag.id)}
      />

      <CreateMetricDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(key) => {
          void queryClient.invalidateQueries({ queryKey: METRICS_QUERY_KEY });
          if (!activeTags.includes(key)) onTagsChange([...activeTags, key]);
        }}
      />
    </div>
  );
}

function opSymbol(op: ActiveCondition["op"]): string {
  return op === "gt" ? ">" : op === "gte" ? "≥" : op === "lt" ? "<" : op === "lte" ? "≤" : "=";
}
