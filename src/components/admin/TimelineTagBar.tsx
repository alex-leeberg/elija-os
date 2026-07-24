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
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Plus, Settings2, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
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

const METRICS_QUERY_KEY = ["filterable-metrics"] as const;

export function TimelineTagBar({
  conceptTags,
  activeTags,
  conditions,
  onTagsChange,
  onConditionsChange,
  matchedCount,
}: {
  conceptTags: string[];
  activeTags: string[];
  conditions: ActiveCondition[];
  onTagsChange: (tags: string[]) => void;
  onConditionsChange: (conditions: ActiveCondition[]) => void;
  /** Pure presentational — small "{n} matches" counter when filters are active. */
  matchedCount?: number;
}) {
  const { t } = useTranslation(["history", "common"]);
  const [expanded, setExpanded] = useState(false);
  const [deepFilterTag, setDeepFilterTag] = useState<TagDef | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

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

  const tagById = useMemo(
    () => new Map(allTags.map((t) => [t.id, t])),
    [allTags],
  );

  function toggleTag(id: string) {
    bump(id);
    onTagsChange(activeTags.includes(id) ? activeTags.filter((t) => t !== id) : [...activeTags, id]);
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

  const hasActive = activeTags.length > 0 || conditions.length > 0;
  const conditionByTag = new Map(conditions.map((c) => [c.tagId, c]));

  return (
    <div className="min-w-0 max-w-full rounded-2xl border border-border bg-card/60 px-3 py-2">
      <div className="flex min-w-0 max-w-full items-start gap-2">
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-wrap items-center gap-1.5 overflow-hidden transition-[max-height] duration-200",
            expanded ? "max-h-[400px]" : "max-h-10",
          )}
        >

          {allTags.map((tag) => {
            const isActive = activeTags.includes(tag.id);
            const hasDeep = supportsDeepFilter(tag);
            const cond = conditionByTag.get(tag.id);
            const Icon = tag.icon;
            return (
              <div key={tag.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  aria-pressed={isActive}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors",
                    isActive
                      ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                      : "border-border bg-muted/60 text-foreground hover:bg-muted dark:bg-muted/30",
                    hasDeep && isActive && "rounded-r-none border-r-0",
                  )}
                >
                  {tag.kind !== "concept" ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}
                  <span className="capitalize">{tag.label}</span>
                  {cond ? (
                    <span className="rounded bg-white/15 px-1 text-[10px] font-semibold dark:bg-slate-900/15">
                      {opSymbol(cond.op)}
                      {cond.value}
                    </span>
                  ) : null}
                </button>
                {hasDeep && isActive ? (
                  <button
                    type="button"
                    onClick={() => setDeepFilterTag(tag)}
                    aria-label={`Deep filter ${tag.label}`}
                    className={cn(
                      "inline-flex h-8 w-7 items-center justify-center rounded-r-full border border-l-0 text-[11px]",
                      "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900",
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
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            <span>
              {t("history:customMetric.addChip", { defaultValue: "New" })}
            </span>
          </button>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Collapse tags" : "Expand tags"}
            className="h-7 w-7 p-0"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
          {hasActive ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={clearAll}
              className="h-6 gap-1 px-2 text-[11px] text-muted-foreground"
            >
              <X className="h-3 w-3" />
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      {hasActive && typeof matchedCount === "number" ? (
        <p className="mt-1 px-1 text-[11px] text-muted-foreground">
          {matchedCount} {matchedCount === 1 ? "day matches" : "days match"}
        </p>
      ) : null}

      <TimelineDeepFilterDrawer
        open={deepFilterTag !== null}
        onOpenChange={(o) => {
          if (!o) setDeepFilterTag(null);
        }}
        tag={deepFilterTag}
        current={deepFilterTag ? conditionByTag.get(deepFilterTag.id) ?? null : null}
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
