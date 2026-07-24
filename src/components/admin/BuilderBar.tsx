import { LayoutGrid, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { UniversalIcon } from "@/components/admin/UniversalIcon";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { TagFilterBar, matchesSingleTag } from "@/components/admin/TagFilterBar";
import { useTagDisplayMode } from "@/lib/preferences/useTagDisplayMode";
import type { ActiveSymbol } from "@/types/elija";
import {
  SAVED_ROUTINE_DRAG_MIME,
  type SavedRoutine,
} from "@/lib/admin/useSavedRoutines";
import { setOpaqueDragImage } from "@/lib/dragImage";
import { cn } from "@/lib/utils";

const ROUTINE_CARD_BG: Record<string, string> = {
  blue: "bg-[var(--routine-blue-bg)] text-[var(--routine-blue-fg)]",
  pink: "bg-[var(--routine-pink-bg)] text-[var(--routine-pink-fg)]",
  mint: "bg-[var(--routine-mint-bg)] text-[var(--routine-mint-fg)]",
  peach: "bg-[var(--routine-peach-bg)] text-[var(--routine-peach-fg)]",
  lavender: "bg-[var(--routine-lavender-bg)] text-[var(--routine-lavender-fg)]",
};

export type BuilderConcept = {
  conceptId: string;
  label: string;
  glyph: string;
  imageUrl?: string;
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes?: number | null;
  priority?: number;
  usageCount?: number;
};

export type BuilderBarProps = {
  concepts: BuilderConcept[];
  availableTags: AvailableTag[];
  savedRoutines?: SavedRoutine[];
  onDeleteSavedRoutine?: (savedRoutineId: string) => void;
  /** Click-to-add for desktop / non-drag interaction. */
  onPickConcept?: (concept: BuilderConcept) => void;
};

export function buildConceptsFromState(
  activeSymbols: ActiveSymbol[],
  conceptMeta: Map<
    string,
    { tags: string[]; defaultMinDurationSeconds: number; defaultEstimatedDurationMinutes?: number | null }
  >,
): BuilderConcept[] {
  return activeSymbols.map((symbol) => {
    const meta = conceptMeta.get(symbol.conceptId);
    const imageUrl =
      symbol.imageDataUrl ??
      (symbol.imageBlob ? URL.createObjectURL(symbol.imageBlob) : undefined);
    return {
      conceptId: symbol.conceptId,
      label: symbol.label,
      glyph: symbol.glyph,
      imageUrl,
      tags: meta?.tags ?? [],
      defaultMinDurationSeconds: meta?.defaultMinDurationSeconds ?? 0,
      defaultEstimatedDurationMinutes: meta?.defaultEstimatedDurationMinutes ?? null,
    };
  });
}

export function BuilderBar({
  concepts,
  availableTags,
  savedRoutines,
  onDeleteSavedRoutine,
  onPickConcept,
}: BuilderBarProps) {
  const { t } = useTranslation(["planner"]);
  const [selected, setSelected] = useState<string | null>(null);
  const [routinesActive, setRoutinesActive] = useState(false);
  const { mode: displayMode, setMode: setDisplayMode } = useTagDisplayMode();
  const userTouchedRef = useRef(false);

  useEffect(() => {
    if (userTouchedRef.current) return;
    if (availableTags.length === 0) return;
    setSelected(availableTags[0].tag);
  }, [availableTags]);

  const filtered = useMemo(() => {
    const matched = concepts.filter((c) => matchesSingleTag(c.tags, selected));
    return matched.slice().sort((a, b) => {
      const pa = a.priority ?? 0;
      const pb = b.priority ?? 0;
      if (pa !== pb) return pb - pa;
      const ua = a.usageCount ?? 0;
      const ub = b.usageCount ?? 0;
      if (ua !== ub) return ub - ua;
      return a.label.localeCompare(b.label);
    });
  }, [concepts, selected]);

  function handleSelect(next: string | null) {
    userTouchedRef.current = true;
    setRoutinesActive(false);
    setSelected(next);
  }

  const showAllForLoading = availableTags.length === 0;
  const visibleConcepts = showAllForLoading ? concepts : filtered;
  const hasRoutines = (savedRoutines?.length ?? 0) > 0;

  const routinesChip = (
    <button
      type="button"
      onClick={() => {
        userTouchedRef.current = true;
        setRoutinesActive((v) => !v);
      }}
      aria-pressed={routinesActive}
      title={t("planner:builder.savedRoutinesTitle")}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
        routinesActive
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-foreground hover:bg-accent",
      )}
    >
      <LayoutGrid className="h-3.5 w-3.5" />
      {t("planner:builder.routines")}
      {hasRoutines ? (
        <span
          className={cn(
            "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none",
            routinesActive
              ? "bg-primary-foreground/20 text-primary-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {savedRoutines!.length}
        </span>
      ) : null}
    </button>
  );

  return (
    <div className="space-y-1">
      <TagFilterBar
        tags={availableTags}
        selected={routinesActive ? null : selected}
        onSelect={handleSelect}
        displayMode={displayMode}
        onDisplayModeChange={setDisplayMode}
        leadingChip={routinesChip}
      />
      <div className="rounded-2xl border border-zinc-200 bg-slate-100 p-1.5 dark:border-blue-700 dark:bg-blue-900/40">
        <div className="hide-scrollbar flex w-full flex-nowrap gap-2 overflow-x-auto overflow-y-hidden pb-1 touch-pan-x">
          {routinesActive ? (
            hasRoutines ? (
              savedRoutines!.map((r) => (
                <RoutineCard
                  key={r.id}
                  routine={r}
                  onDelete={onDeleteSavedRoutine ? () => onDeleteSavedRoutine(r.id) : undefined}
                />
              ))
            ) : (
              <p className="px-2 py-3 text-xs text-muted-foreground">
                {t("planner:builder.noSavedRoutines")}
              </p>
            )
          ) : (
            <>
              {visibleConcepts.map((concept) => (
                <ConceptCard
                  key={concept.conceptId}
                  concept={concept}
                  onPick={onPickConcept ? () => onPickConcept(concept) : undefined}
                />
              ))}
              {visibleConcepts.length === 0 ? (
                <p className="px-2 py-3 text-xs text-muted-foreground">
                  {t("planner:builder.noActivities")}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function RoutineCard({
  routine,
  onDelete,
}: {
  routine: SavedRoutine;
  onDelete?: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  function handleDragStart(event: React.DragEvent<HTMLDivElement>) {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(SAVED_ROUTINE_DRAG_MIME, routine.id);
    event.dataTransfer.setData(
      "application/json",
      JSON.stringify({ savedRoutineId: routine.id, name: routine.name }),
    );
    // iOS/WebKit black-corner hotfix — clone with an opaque backdrop.
    setOpaqueDragImage(event, { backgroundColor: "#f8fafc" });
  }
  const bg = ROUTINE_CARD_BG[routine.routine_color] ?? ROUTINE_CARD_BG.blue;
  const childGlyphs = routine.items.slice(0, 4);
  return (
    <div
      draggable
      onDragStart={handleDragStart}
      title={t("planner:builder.dragHint", { name: routine.name })}
      className={cn(
        "relative flex w-28 h-24 shrink-0 cursor-grab select-none touch-pan-x flex-col items-center justify-between rounded-xl border border-transparent p-2 text-center shadow-sm",
        bg,
        "hover:ring-2 hover:ring-primary/40 active:cursor-grabbing",
      )}
      style={{
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        WebkitTapHighlightColor: "transparent",
        touchAction: "manipulation",
      }}
    >
      {onDelete ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={t("planner:builder.deleteSavedRoutineAria")}
          className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/10 text-current hover:bg-black/20"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
      <UniversalIcon
        source={{ kind: "routine", symbol: routine.symbol, fallbackGlyph: routine.symbol }}
        size="md"
        className="bg-white/40"
      />
      <span className="pointer-events-none line-clamp-1 select-none text-[11px] font-semibold leading-tight">
        {routine.name}
      </span>
      <div className="flex items-center gap-0.5 leading-none opacity-90">
        {childGlyphs.length === 0 ? (
          <span className="text-[11px] opacity-60">{t("planner:library.empty")}</span>
        ) : (
          childGlyphs.map((c) => (
            <UniversalIcon
              key={c.id}
              source={{ kind: "concept", conceptId: c.concept_key, fallbackGlyph: c.symbol }}
              size="sm"
              className="!h-5 !w-5 !rounded-sm !text-[10px]"
            />
          ))
        )}
        {routine.items.length > childGlyphs.length ? (
          <span className="text-[11px] opacity-60">+{routine.items.length - childGlyphs.length}</span>
        ) : null}
      </div>
    </div>
  );
}

function ConceptCard({ concept, onPick }: { concept: BuilderConcept; onPick?: () => void }) {
  const { t } = useTranslation(["planner"]);
  function handleDragStart(event: React.DragEvent<HTMLDivElement>) {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-elija-concept", concept.conceptId);
    event.dataTransfer.setData(
      "application/json",
      JSON.stringify({
        conceptId: concept.conceptId,
        label: concept.label,
        glyph: concept.glyph,
        defaultMinDurationSeconds: concept.defaultMinDurationSeconds,
        defaultEstimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
      }),
    );
    // iOS/WebKit black-corner hotfix — clone with an opaque backdrop.
    setOpaqueDragImage(event, { backgroundColor: "#ffffff" });
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={onPick}
      role={onPick ? "button" : undefined}
      tabIndex={onPick ? 0 : undefined}
      onKeyDown={
        onPick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick();
              }
            }
          : undefined
      }
      className={cn(
        "relative flex w-24 h-28 shrink-0 cursor-grab select-none overflow-hidden rounded-2xl border shadow-sm",
        "bg-white border-zinc-200 text-zinc-900",
        "dark:bg-blue-800 dark:border-blue-700 dark:text-zinc-100",
        "hover:border-primary hover:shadow-md active:cursor-grabbing",
      )}
      title={t("planner:builder.dragHint", { name: concept.label })}
      style={{
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        WebkitTapHighlightColor: "transparent",
        touchAction: "manipulation",
      }}
    >
      {/* Full-bleed image */}
      {concept.imageUrl ? (
        <img
          src={concept.imageUrl}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 select-none object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-3xl text-muted-foreground">
          <span aria-hidden className="pointer-events-none select-none">{concept.glyph}</span>
        </div>
      )}
      {/* Bottom fade-to-white gradient holding the label */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center justify-end bg-gradient-to-t from-white via-white/90 to-transparent px-1.5 pb-1.5 pt-6 dark:from-blue-950 dark:via-blue-950/90">
        <span className="line-clamp-2 select-none text-center text-[12px] font-semibold leading-tight text-zinc-900 dark:text-zinc-100">
          {concept.label}
        </span>
      </div>
    </div>
  );
}

export const BUILDER_DRAG_MIME = "application/x-elija-concept";
