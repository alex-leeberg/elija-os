import { useDraggable } from "@dnd-kit/core";
import { LayoutGrid, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ENERGY_STEP_V2_GLYPH, energyStepV2FromDelta } from "@elija-os/core/energy/energyModelV2";
import {
  ENERGY_FILTER_TONES,
  ENERGY_TONE_CHIP,
  ENERGY_TONE_GLYPH,
  surfaceClassForDelta,
  toneFromDelta,
  toneFromStep,
  type EnergyTone,
} from "@elija-os/core/energy/energyColor";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { TagFilterBar, matchesSingleTag } from "@/components/admin/TagFilterBar";
import { useKeyboardInset } from "@/hooks/use-keyboard-inset";
import { planBuilderRail } from "@/lib/planner/builderResults";
import { searchToolbox } from "@/lib/planner/toolboxSearch";
import { useLocalizedContent } from "@/lib/i18n/useLocalizedContent";

import type { ActiveSymbol } from "@/types/elija";
import { SAVED_ROUTINE_DRAG_MIME, type SavedRoutine } from "@/lib/admin/useSavedRoutines";
import { setOpaqueDragImage } from "@/lib/dragImage";
import { cn } from "@/lib/utils";

const ROUTINE_CARD_BG: Record<string, string> = {
  blue: "bg-[var(--routine-blue-bg)] text-[var(--routine-blue-fg)]",
  pink: "bg-[var(--routine-pink-bg)] text-[var(--routine-pink-fg)]",
  mint: "bg-[var(--routine-mint-bg)] text-[var(--routine-mint-fg)]",
  peach: "bg-[var(--routine-peach-bg)] text-[var(--routine-peach-fg)]",
  lavender: "bg-[var(--routine-lavender-bg)] text-[var(--routine-lavender-fg)]",
};

/** Every card in the rail shares this box so the toolbox height never changes. */
const CARD_BOX = "h-28 shrink-0 overflow-hidden";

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
  /** Effective signed energy delta (concept default). Drives tile colour. */
  energyDelta?: number | null;
  /** "The day asks": which question follows when this activity is ticked off. */
  autologKind?: string | null;
  autologEnabled?: boolean | null;
};

export type BuilderBarProps = {
  concepts: BuilderConcept[];
  availableTags: AvailableTag[];
  savedRoutines?: SavedRoutine[];
  onDeleteSavedRoutine?: (savedRoutineId: string) => void;
  /** Click-to-add for desktop / non-drag interaction. */
  onPickConcept?: (concept: BuilderConcept) => void;
  /** Click-to-append for a saved routine (same instant feel as an activity). */
  onPickRoutine?: (savedRoutineId: string) => Promise<unknown> | void;
  /** Opens the shared activity editor; query is used as the draft name. */
  onCreateActivity?: (initialLabel: string) => void;
  /**
   * When the bar sits inside the plan's own DndContext, cards are lifted with
   * the SAME mechanic that reorders rows (live placeholder, exact slot). The
   * routine drawer still hosts the bar outside that context and keeps the
   * browser's native drag.
   */
  dndEnabled?: boolean;
  tone?: "default" | "ink";
};

/** Payload carried by a toolbox lift inside the plan's DndContext. */
export type ToolboxDragData =
  | { source: "toolbox"; kind: "concept"; concept: BuilderConcept }
  | { source: "toolbox"; kind: "routine"; routineId: string; name: string; symbol: string };

export function buildConceptsFromState(
  activeSymbols: ActiveSymbol[],
  conceptMeta: Map<
    string,
    {
      tags: string[];
      defaultMinDurationSeconds: number;
      defaultEstimatedDurationMinutes?: number | null;
    }
  >,
): BuilderConcept[] {
  return activeSymbols.map((symbol) => {
    const meta = conceptMeta.get(symbol.conceptId);
    const imageUrl =
      symbol.imageDataUrl ?? (symbol.imageBlob ? URL.createObjectURL(symbol.imageBlob) : undefined);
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
  onPickRoutine,
  onCreateActivity,
  dndEnabled = false,
  tone = "default",
}: BuilderBarProps) {
  const { t } = useTranslation(["planner"]);
  const [selected, setSelected] = useState<string | null>(null);
  const [routinesActive, setRoutinesActive] = useState(false);
  const [energyTone, setEnergyTone] = useState<EnergyTone | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const userTouchedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const keyboardInset = useKeyboardInset();
  const [inputFocused, setInputFocused] = useState(false);

  useEffect(() => {
    if (userTouchedRef.current) return;
    if (availableTags.length === 0) return;
    setSelected(availableTags[0].tag);
  }, [availableTags]);

  const filtered = useMemo(() => {
    const matched = energyTone
      ? concepts.filter((c) => toneFromDelta(c.energyDelta ?? 0) === energyTone)
      : concepts.filter((c) => matchesSingleTag(c.tags, selected));
    return matched.slice().sort((a, b) => {
      const pa = a.priority ?? 0;
      const pb = b.priority ?? 0;
      if (pa !== pb) return pb - pa;
      const ua = a.usageCount ?? 0;
      const ub = b.usageCount ?? 0;
      if (ua !== ub) return ub - ua;
      return a.label.localeCompare(b.label);
    });
  }, [concepts, selected, energyTone]);

  // Zero-latency combined search over the LIVE concept + routine arrays.
  const { tl: tlSearch } = useLocalizedContent();
  const searchResults = useMemo(
    () => searchToolbox({ concepts, routines: savedRoutines ?? [], query, altLabel: tlSearch }),
    [concepts, savedRoutines, query, tlSearch],
  );

  function handleSelect(next: string | null) {
    userTouchedRef.current = true;
    setRoutinesActive(false);
    setEnergyTone(null);
    setSelected(next);
  }

  function closeSearch() {
    setSearchOpen(false);
    setQuery("");
    setInputFocused(false);
  }

  const searching = searchOpen && query.trim().length > 0;
  const showAllForLoading = availableTags.length === 0;
  const visibleConcepts = searching
    ? searchResults.concepts
    : showAllForLoading
      ? concepts
      : filtered;
  const visibleRoutines = searching ? searchResults.routines : (savedRoutines ?? []);
  const railPlan = planBuilderRail({
    conceptCount: visibleConcepts.length,
    routineCount: visibleRoutines.length,
    searching,
    query,
    canCreate: Boolean(onCreateActivity),
  });
  const hasRoutines = (savedRoutines?.length ?? 0) > 0;

  const showRoutinesOnly = routinesActive && !searchOpen;

  const routinesChip = (
    <button
      type="button"
      onClick={() => {
        userTouchedRef.current = true;
        setRoutinesActive((v) => !v);
      }}
      aria-pressed={routinesActive}
      aria-label={t("planner:builder.routines")}
      title={t("planner:builder.savedRoutinesTitle")}
      className={cn(
        "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors",
        "after:absolute after:left-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']",
        routinesActive
          ? "border-primary bg-primary text-primary-foreground"
          : tone === "ink"
            ? "border-foreground/20 bg-foreground/8 text-foreground hover:bg-foreground/15"
            : "border-border bg-background text-foreground hover:bg-accent",
      )}
    >
      <LayoutGrid className="h-4 w-4" />
    </button>
  );

  const energyChips = (
    <>
      {/* Plus / minus energy filters only — neutral is searchable via the search bar. */}
      {(["charge", "drain"] as const).map((energyFilterTone) => {
        const isActive = energyTone === energyFilterTone;
        return (
          <button
            key={energyFilterTone}
            type="button"
            onClick={() => {
              userTouchedRef.current = true;
              setRoutinesActive(false);
              setEnergyTone(isActive ? null : energyFilterTone);
            }}
            aria-pressed={isActive}
            title={t("planner:builder.energyFilterTitle", {
              glyph: ENERGY_TONE_GLYPH[energyFilterTone],
            })}
            className={cn(
              "inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border px-3 text-sm font-bold transition-colors",
              isActive
                ? "border-bright bg-bright text-bright-foreground shadow-sm"
                : tone === "ink"
                  ? "border-foreground/20 bg-foreground/8 text-foreground hover:bg-foreground/15"
                  : "border-border bg-background text-foreground hover:bg-accent",
            )}
          >
            <span className="text-xl leading-none">{ENERGY_TONE_GLYPH[energyFilterTone]}</span>
          </button>
        );
      })}
    </>
  );

  const searchButton = (
    <button
      type="button"
      onClick={() => {
        setRoutinesActive(false);
        setSearchOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      }}
      aria-label={t("planner:builder.searchOpenAria")}
      title={t("planner:builder.searchOpenAria")}
      className={cn(
        "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-foreground shadow-sm transition-colors",
        tone === "ink" ? "border-foreground/20 bg-foreground/8 hover:bg-foreground/15" : "border-border bg-background hover:bg-accent",
        "after:absolute after:left-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']",
      )}
    >
      <Search className="h-4 w-4" />
    </button>
  );

  return (
    <div
      ref={rootRef}
      className="space-y-1 overscroll-contain"
      style={inputFocused && keyboardInset > 0 ? { scrollMarginTop: 8 } : undefined}
    >
      {searchOpen ? (
        <div className="flex h-9 items-center gap-2">
          <div className={cn("flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full border px-3", tone === "ink" ? "border-foreground/20 bg-foreground/8" : "border-border bg-background")}>
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => {
                setInputFocused(true);
                requestAnimationFrame(() => rootRef.current?.scrollIntoView({ block: "nearest" }));
              }}
              onBlur={() => setInputFocused(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch();
              }}
              type="search"
              enterKeyHint="search"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t("planner:builder.searchPlaceholder")}
              className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label={t("planner:builder.searchClearAria")}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={closeSearch}
            aria-label={t("planner:builder.searchCloseAria")}
            className={cn("relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-foreground after:absolute after:left-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']", tone === "ink" ? "border-foreground/20 bg-foreground/8 hover:bg-foreground/15" : "border-border bg-background")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <TagFilterBar
          tags={availableTags}
          selected={routinesActive || energyTone ? null : selected}
          onSelect={handleSelect}
          leadingControl={searchButton}
          leadingChip={routinesChip}
          energyChips={energyChips}
          tone={tone}
        />
      )}
      <div
        className={cn("rounded-2xl p-1.5", tone === "ink" ? "glass-ink-raised" : "border border-zinc-200 bg-slate-100")}
        style={inputFocused && keyboardInset > 0 ? { marginBottom: 0 } : undefined}
      >
        <div className="hide-scrollbar flex w-full flex-nowrap items-stretch gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-1 touch-pan-x">
          {showRoutinesOnly ? (
            hasRoutines ? (
              visibleRoutines.map((r) => (
                <RoutineCard
                  key={r.id}
                  routine={r}
                  dndEnabled={dndEnabled}
                  onPick={onPickRoutine ? () => onPickRoutine(r.id) : undefined}
                  onDelete={onDeleteSavedRoutine ? () => onDeleteSavedRoutine(r.id) : undefined}
                />
              ))
            ) : (
              <p className="flex h-28 items-center px-2 text-sm text-muted-foreground">
                {t("planner:builder.noSavedRoutines")}
              </p>
            )
          ) : (
            <>
              {searching
                ? visibleRoutines.map((r) => (
                    <RoutineCard
                      key={r.id}
                      routine={r}
                      dndEnabled={dndEnabled}
                      onPick={onPickRoutine ? () => onPickRoutine(r.id) : undefined}
                      onDelete={onDeleteSavedRoutine ? () => onDeleteSavedRoutine(r.id) : undefined}
                    />
                  ))
                : null}
              {visibleConcepts.map((concept) => (
                <ConceptCard
                  key={concept.conceptId}
                  concept={concept}
                  dndEnabled={dndEnabled}
                  onPick={onPickConcept ? () => onPickConcept(concept) : undefined}
                />
              ))}
              {railPlan.showEmptyHint ? (
                <p className="flex h-28 items-center px-2 text-sm text-muted-foreground">
                  {searching
                    ? t("planner:builder.noSearchResults")
                    : t("planner:builder.noActivities")}
                </p>
              ) : null}
              {railPlan.showCreateCard && onCreateActivity ? (
                <CreateActivityCard
                  initialLabel={railPlan.createInitialLabel}
                  onCreate={onCreateActivity}
                />
              ) : null}

            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CreateActivityCard({
  initialLabel,
  onCreate,
}: {
  initialLabel: string;
  onCreate: (initialLabel: string) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const activate = () => onCreate(initialLabel);
  return (
    <button
      type="button"
      onClick={activate}
      className={cn(
        CARD_BOX,
        "focus-ring flex w-24 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/45 bg-sky-100 px-2 text-center text-sky-950 hover:bg-sky-200",
      )}
      aria-label={t("planner:builder.createActivity")}
    >
      <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground">
        <Plus className="h-5 w-5" aria-hidden />
      </span>
      <span className="line-clamp-2 text-sm font-semibold leading-tight">
        {t("planner:builder.createActivity")}
      </span>
    </button>
  );
}

function RoutineCard({
  routine,
  onDelete,
  onPick,
  dndEnabled = false,
}: {
  routine: SavedRoutine;
  onDelete?: () => void;
  onPick?: () => void | Promise<unknown>;
  dndEnabled?: boolean;
}) {
  const { t } = useTranslation(["planner"]);
  const data: ToolboxDragData = {
    source: "toolbox",
    kind: "routine",
    routineId: routine.id,
    name: routine.name,
    symbol: routine.symbol,
  };
  const lift = useDraggable({ id: `toolbox-routine:${routine.id}`, data, disabled: !dndEnabled });
  // An impatient second tap must not produce a second routine.
  const [pending, setPending] = useState(false);
  async function handlePick() {
    if (!onPick || pending) return;
    setPending(true);
    try {
      await onPick();
    } finally {
      setPending(false);
    }
  }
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
      ref={dndEnabled ? lift.setNodeRef : undefined}
      {...(dndEnabled ? lift.listeners : {})}
      {...(dndEnabled ? lift.attributes : {})}
      draggable={!dndEnabled}
      onDragStart={dndEnabled ? undefined : handleDragStart}
      onClick={onPick ? () => void handlePick() : undefined}
      role={onPick ? "button" : undefined}
      tabIndex={onPick ? 0 : undefined}
      aria-busy={pending || undefined}
      onKeyDown={
        onPick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                void handlePick();
              }
            }
          : undefined
      }
      title={t("planner:builder.dragHint", { name: routine.name })}
      className={cn(
        "relative flex w-28 cursor-grab select-none touch-pan-x flex-col items-center justify-between rounded-xl border border-transparent p-1.5 text-center shadow-sm",
        CARD_BOX,
        bg,
        "hover:ring-2 hover:ring-primary/40 active:cursor-grabbing",
        pending && "pointer-events-none opacity-60",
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
        className="shrink-0 bg-white/40"
      />
      <span className="pointer-events-none line-clamp-1 min-h-0 select-none text-sm font-semibold leading-tight">
        {routine.name}
      </span>
      <div className="flex h-5 shrink-0 items-center gap-0.5 leading-none opacity-90">
        {childGlyphs.length === 0 ? (
          <span className="text-sm opacity-60">{t("planner:library.empty")}</span>
        ) : (
          childGlyphs.map((c) => (
            <UniversalIcon
              key={c.id}
              source={{ kind: "concept", conceptId: c.concept_key, fallbackGlyph: c.symbol }}
              size="sm"
              className="!h-5 !w-5 !rounded-sm !text-sm"
            />
          ))
        )}
        {routine.items.length > childGlyphs.length ? (
          <span className="text-sm opacity-60">+{routine.items.length - childGlyphs.length}</span>
        ) : null}
      </div>
    </div>
  );
}

function ConceptCard({
  concept,
  onPick,
  dndEnabled = false,
}: {
  concept: BuilderConcept;
  onPick?: () => void;
  dndEnabled?: boolean;
}) {
  const { t } = useTranslation(["planner"]);
  const data: ToolboxDragData = { source: "toolbox", kind: "concept", concept };
  const lift = useDraggable({
    id: `toolbox-concept:${concept.conceptId}`,
    data,
    disabled: !dndEnabled,
  });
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
      ref={dndEnabled ? lift.setNodeRef : undefined}
      {...(dndEnabled ? lift.listeners : {})}
      {...(dndEnabled ? lift.attributes : {})}
      draggable={!dndEnabled}
      onDragStart={dndEnabled ? undefined : handleDragStart}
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
        "relative flex w-24 cursor-grab select-none rounded-2xl border shadow-sm",
        CARD_BOX,
        "border-zinc-200 text-zinc-900",
        "",
        surfaceClassForDelta(concept.energyDelta),
        "hover:border-primary hover:shadow-md active:cursor-grabbing",
        lift.isDragging && "opacity-40",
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
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-1 top-1 z-10 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm font-bold leading-none shadow-sm",
          ENERGY_TONE_CHIP[toneFromStep(energyStepV2FromDelta(concept.energyDelta ?? 0))],
        )}
      >
        {ENERGY_STEP_V2_GLYPH[energyStepV2FromDelta(concept.energyDelta ?? 0)]}
      </span>
      {concept.imageUrl ? (
        <img
          src={concept.imageUrl}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 select-none object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-3xl text-muted-foreground">
          <span aria-hidden className="pointer-events-none select-none">
            {concept.glyph}
          </span>
        </div>
      )}
      {/* Bottom fade-to-white gradient holding the label */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center justify-end bg-gradient-to-t from-white via-white/90 to-transparent px-1.5 pb-1.5 pt-6">
        <span className="line-clamp-2 select-none text-center text-sm font-semibold leading-tight text-zinc-900">
          {concept.label}
        </span>
      </div>
    </div>
  );
}

export const BUILDER_DRAG_MIME = "application/x-elija-concept";
