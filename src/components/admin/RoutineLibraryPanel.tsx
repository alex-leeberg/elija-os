/**
 * RoutineLibraryPanel — central management for saved routines ("Golden Masters").
 * Lives in /admin/symbols under the "Routines" tab. Allows editing meta-data
 * (name, symbol, color), archiving (hides from BuilderBar) and deleting.
 *
 * Steps are editable here too. After saving, the parent chooses where the new
 * version applies (templates, upcoming days, the rest of today) — past days
 * are never rewritten.
 */
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronUp,
  Layers,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { Pill } from "@/components/admin/symbols/ui/Pill";
import { SectionHeader } from "@/components/admin/symbols/ui/SectionHeader";
import { SurfaceCard } from "@/components/admin/symbols/ui/SurfaceCard";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { AsyncButton } from "@/components/ui/async-button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useLiveState } from "@/lib/live/liveStateContext";
import { TranslationCorrection } from "@/components/i18n/TranslationCorrection";
import { useSavedRoutines, type SavedRoutine } from "@/lib/admin/useSavedRoutines";
import { cn } from "@/lib/utils";
import { SmartInput } from "@/components/ui/smart-input";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";

const ROUTINE_COLORS = ["blue", "pink", "mint", "peach", "lavender"] as const;
type RoutineColor = (typeof ROUTINE_COLORS)[number];

const ROUTINE_BG: Record<RoutineColor, string> = {
  blue: "bg-[var(--routine-blue-bg)] text-[var(--routine-blue-fg)]",
  pink: "bg-[var(--routine-pink-bg)] text-[var(--routine-pink-fg)]",
  mint: "bg-[var(--routine-mint-bg)] text-[var(--routine-mint-fg)]",
  peach: "bg-[var(--routine-peach-bg)] text-[var(--routine-peach-fg)]",
  lavender: "bg-[var(--routine-lavender-bg)] text-[var(--routine-lavender-fg)]",
};

export function RoutineLibraryPanel() {
  const { t } = useTranslation(["planner", "common"]);
  const { routines, refresh, remove, update } = useSavedRoutines({ includeArchived: true });
  const [editingId, setEditingId] = useState<string | null>(null);

  const active = routines.filter((r) => !r.is_archived);
  const archived = routines.filter((r) => !!r.is_archived);

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t("planner:library.title")}
        subtitle={t("planner:library.description")}
      />

      <Section title={t("planner:library.sections.active")} count={active.length}>
        {active.length === 0 ? (
          <EmptyState text={t("planner:library.emptyActive")} />
        ) : (
          <Grid>
            {active.map((r) => (
              <RoutineCard
                key={r.id}
                routine={r}
                onEdit={() => setEditingId(r.id)}
                onArchive={() =>
                  void update(r.id, { isArchived: true })
                    .then(() => toast.success(t("planner:library.toast.archived")))
                    .catch((e) =>
                      toast.error(
                        t("planner:library.toast.archiveFailed", {
                          detail: e instanceof Error ? e.message : String(e),
                        }),
                      ),
                    )
                }
                onDelete={() => {
                  if (!confirm(t("planner:library.confirmDelete", { name: r.name }))) return;
                  void remove(r.id)
                    .then(() => toast.success(t("planner:library.toast.deleted")))
                    .catch((e) =>
                      toast.error(
                        t("planner:library.toast.deleteFailed", {
                          detail: e instanceof Error ? e.message : String(e),
                        }),
                      ),
                    );
                }}
              />
            ))}
          </Grid>
        )}
      </Section>

      {archived.length > 0 ? (
        <Section title={t("planner:library.sections.archived")} count={archived.length}>
          <Grid>
            {archived.map((r) => (
              <RoutineCard
                key={r.id}
                routine={r}
                archived
                onEdit={() => setEditingId(r.id)}
                onArchive={() =>
                  void update(r.id, { isArchived: false })
                    .then(() => toast.success(t("planner:library.toast.restored")))
                    .catch((e) =>
                      toast.error(
                        t("planner:library.toast.restoreFailed", {
                          detail: e instanceof Error ? e.message : String(e),
                        }),
                      ),
                    )
                }
                onDelete={() => {
                  if (!confirm(t("planner:library.confirmDelete", { name: r.name }))) return;
                  void remove(r.id)
                    .then(() => toast.success(t("planner:library.toast.deleted")))
                    .catch((e) =>
                      toast.error(
                        t("planner:library.toast.deleteFailed", {
                          detail: e instanceof Error ? e.message : String(e),
                        }),
                      ),
                    );
                }}
              />
            ))}
          </Grid>
        </Section>
      ) : null}

      <RoutineMasterEditorDrawer
        routineId={editingId}
        onClose={() => setEditingId(null)}
        onChanged={refresh}
      />
    </div>
  );
}

export function RoutineMasterEditorDrawer({
  routineId,
  onClose,
  onChanged,
}: {
  routineId: string | null;
  onClose: () => void;
  onChanged?: () => Promise<void> | void;
}) {
  const { t } = useTranslation(["planner"]);
  const { routines, update, replaceSteps, reach, propagate } = useSavedRoutines({
    includeArchived: true,
  });
  const [pendingReach, setPendingReach] = useState<{
    template: number;
    future: number;
    today: number;
    past: number;
  } | null>(null);
  const editing = useMemo(
    () => routines.find((routine) => routine.id === routineId) ?? null,
    [routines, routineId],
  );
  const close = () => {
    setPendingReach(null);
    onClose();
  };

  return (
    <Drawer
      open={!!routineId}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DrawerContent className="flex max-h-[85dvh] flex-col overscroll-contain">
        {editing && pendingReach ? (
          <PropagateStep
            reach={pendingReach}
            onDone={close}
            onApply={async (targets) => {
              try {
                const result = (await propagate(editing.id, targets)) as
                  | { skippedClosed?: number }
                  | undefined;
                await onChanged?.();
                toast.success(t("planner:library.toast.propagated"), {
                  description: result?.skippedClosed
                    ? t("planner:library.toast.todayClosed")
                    : undefined,
                });
                close();
              } catch (err) {
                toast.error(
                  t("planner:library.toast.saveFailed", {
                    detail: err instanceof Error ? err.message : String(err),
                  }),
                );
              }
            }}
          />
        ) : editing ? (
          <EditForm
            key={editing.id}
            routine={editing}
            onClose={close}
            onSave={async (patch, steps) => {
              try {
                await update(editing.id, patch);
                await replaceSteps(
                  editing.id,
                  steps.map(({ key: _key, ...rest }) => rest),
                );
                await onChanged?.();
                toast.success(t("planner:library.toast.updated"));
                const counts = await reach(editing.id);
                if (counts.template + counts.future + counts.today > 0) setPendingReach(counts);
                else close();
              } catch (err) {
                toast.error(
                  t("planner:library.toast.saveFailed", {
                    detail: err instanceof Error ? err.message : String(err),
                  }),
                );
              }
            }}
          />
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h4>
        <Pill size="sm" className="min-w-7 justify-center">
          {count}
        </Pill>
      </div>
      {children}
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

function EmptyState({ text }: { text: string }) {
  return (
    <p className="rounded-3xl bg-muted/40 p-6 text-center text-sm text-muted-foreground">{text}</p>
  );
}

function RoutineCard({
  routine,
  archived,
  onEdit,
  onArchive,
  onDelete,
}: {
  routine: SavedRoutine;
  archived?: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  const color = (routine.routine_color as RoutineColor) || "blue";
  const childGlyphs = routine.items.slice(0, 6);
  return (
    <SurfaceCard
      as="article"
      interactive
      className={cn("flex flex-col gap-3 p-4", ROUTINE_BG[color], archived && "opacity-60")}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <UniversalIcon
            source={{ kind: "routine", symbol: routine.symbol, fallbackGlyph: routine.symbol }}
            size="md"
            className="bg-white/40"
          />
          <div className="min-w-0">
            <h5 className="truncate text-base font-bold">{routine.name}</h5>
            <p className="text-sm opacity-70">
              {t("planner:library.stepCount", { count: routine.items.length })}
              {archived
                ? t("planner:library.archivedSuffix", { label: t("planner:library.archived") })
                : ""}
            </p>
          </div>
        </div>
        <span className={cn("h-3 w-3 shrink-0 rounded-full ring-2 ring-current/30")} aria-hidden />
      </div>
      <div className="flex min-h-6 flex-wrap items-center gap-1 leading-none">
        {childGlyphs.length === 0 ? (
          <span className="text-sm opacity-60">{t("planner:library.empty")}</span>
        ) : (
          childGlyphs.map((c) => (
            <UniversalIcon
              key={c.id}
              source={{ kind: "concept", conceptId: c.concept_key, fallbackGlyph: c.symbol }}
              size="sm"
              className="!h-6 !w-6 !rounded-md !text-sm"
            />
          ))
        )}
        {routine.items.length > childGlyphs.length ? (
          <span className="text-sm opacity-60">+{routine.items.length - childGlyphs.length}</span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-current/10 px-3 text-sm font-semibold hover:bg-current/20"
        >
          <Layers className="h-3.5 w-3.5" />
          {t("planner:library.edit")}
        </button>
        <button
          type="button"
          onClick={onArchive}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-current/10 px-3 text-sm font-semibold hover:bg-current/20"
        >
          {archived ? (
            <ArchiveRestore className="h-3.5 w-3.5" />
          ) : (
            <Archive className="h-3.5 w-3.5" />
          )}
          {archived ? t("planner:library.restore") : t("planner:library.archive")}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="ml-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-destructive/15 px-3 text-sm font-semibold text-destructive hover:bg-destructive/25"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("planner:library.delete")}
        </button>
      </div>
    </SurfaceCard>
  );
}

type DraftStep = {
  key: string;
  conceptKey: string;
  label: string;
  symbol: string;
  minDurationSeconds: number;
  estimatedDurationMinutes: number | null;
};

function EditForm({
  routine,
  onClose,
  onSave,
}: {
  routine: SavedRoutine;
  onClose: () => void;
  onSave: (
    patch: { name?: string; symbol?: string; routineColor?: string },
    steps: DraftStep[],
  ) => Promise<void>;
}) {
  const { t } = useTranslation(["planner", "common"]);
  const { liveConcepts, familyId: liveFamilyId } = useLiveState();
  const [name, setName] = useState(routine.name);
  const [symbol, setSymbol] = useState(routine.symbol);
  const [color, setColor] = useState<RoutineColor>(
    (routine.routine_color as RoutineColor) || "blue",
  );
  const [steps, setSteps] = useState<DraftStep[]>(() =>
    routine.items.map((it) => ({
      key: it.id,
      conceptKey: it.concept_key,
      label: it.label,
      symbol: it.symbol,
      minDurationSeconds: it.min_duration_seconds,
      estimatedDurationMinutes: it.estimated_duration_minutes,
    })),
  );
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return (liveConcepts ?? []).filter((c) => c.label.toLowerCase().includes(q)).slice(0, 6);
  }, [liveConcepts, query]);

  function move(index: number, delta: number) {
    setSteps((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  return (
    <>
      <div
        className={cn(
          "flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3",
          ROUTINE_BG[color],
        )}
      >
        <DrawerTitle className="flex items-center gap-2 text-lg font-bold">
          <Layers className="h-5 w-5" />
          {t("planner:library.editTitle")}
        </DrawerTitle>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/60 text-slate-900 hover:bg-white"
          aria-label={t("common:close", { defaultValue: "Close" })}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-6 pt-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
          {t("planner:library.nameLabel")}
          <SmartInput
            value={name}
            onChange={setName}
            placeholder={t("planner:library.namePlaceholder")}
            title={t("planner:library.nameLabel")}
            className="h-11"
          />
        </label>
        <div className="flex flex-col gap-2 text-sm font-semibold text-foreground">
          {t("planner:library.stepsLabel")}
          <ol className="flex flex-col gap-1.5">
            {steps.map((step, index) => (
              <li
                key={step.key}
                className={cn(
                  "grid min-h-12 grid-cols-[2.25rem_minmax(0,1fr)_2.75rem] items-center gap-x-2 gap-y-1 rounded-2xl px-2 py-1 sm:grid-cols-[2.25rem_minmax(7rem,1fr)_6rem_2.75rem_2.75rem_2.75rem]",
                  ROUTINE_BG[color],
                )}
              >
                <UniversalIcon
                  source={{
                    kind: "concept",
                    conceptId: step.conceptKey,
                    fallbackGlyph: step.symbol,
                  }}
                  size="sm"
                  className="!h-9 !w-9 shrink-0 !rounded-lg"
                />
                <span className="min-w-0 flex-1 truncate text-base font-medium">{step.label}</span>
                <div className="col-span-2 col-start-1 row-start-2 min-w-0 sm:col-span-1 sm:col-start-3 sm:row-start-1">
                  <NumberDrawerField
                    variant="integer"
                    label={t("planner:library.stepMinutes", { label: step.label })}
                    value={step.estimatedDurationMinutes}
                    min={1}
                    max={240}
                    unit="min"
                    clearable
                    onChange={(next) =>
                      setSteps((prev) =>
                        prev.map((s) =>
                          s.key === step.key
                            ? {
                                ...s,
                                estimatedDurationMinutes: typeof next === "number" ? next : null,
                              }
                            : s,
                        ),
                      )
                    }
                  />
                </div>
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={t("planner:library.moveUp", { label: step.label })}
                  className="focus-ring col-start-2 row-start-2 ml-auto inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/50 disabled:opacity-30 sm:col-start-4 sm:row-start-1 sm:ml-0"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === steps.length - 1}
                  aria-label={t("planner:library.moveDown", { label: step.label })}
                  className="focus-ring col-start-3 row-start-2 inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/50 disabled:opacity-30 sm:col-start-5 sm:row-start-1"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSteps((prev) => prev.filter((s) => s.key !== step.key))}
                  aria-label={t("planner:routineSteps.removeAria", { label: step.label })}
                  className="focus-ring col-start-3 row-start-1 inline-flex h-11 w-11 items-center justify-center rounded-full text-rose-700 hover:bg-rose-100 sm:col-start-6"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
            {steps.length === 0 ? (
              <li className="text-sm font-normal text-slate-700">{t("planner:library.empty")}</li>
            ) : null}
          </ol>
          <SmartInput
            value={query}
            onChange={setQuery}
            placeholder={t("planner:library.addStepPlaceholder")}
            title={t("planner:library.addStepPlaceholder")}
            className="h-11"
          />
          {matches.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {matches.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSteps((prev) => [
                      ...prev,
                      {
                        key: `new-${c.conceptKey}-${Date.now()}`,
                        conceptKey: c.conceptKey,
                        label: c.label,
                        symbol: "□",
                        minDurationSeconds: c.defaultMinDurationSeconds ?? 0,
                        estimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
                      },
                    ]);
                    setQuery("");
                  }}
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full bg-muted px-3 text-sm font-semibold text-slate-900 hover:bg-muted/80"
                >
                  <Plus className="h-4 w-4" />
                  {c.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
          {t("planner:library.symbolLabel")}
          <div className="flex items-center gap-3">
            <IconPickerDrawer
              value={symbol}
              onChange={(v) => setSymbol(v || "sun")}
              title={t("planner:library.symbolPickerTitle")}
            />
            <UniversalIcon
              source={{ kind: "routine", symbol, fallbackGlyph: symbol }}
              size="md"
              className="bg-muted"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
          {t("planner:library.colorLabel")}
          <div className="flex gap-2">
            {ROUTINE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={cn(
                  "h-11 w-11 rounded-full border transition-transform hover:scale-110",
                  ROUTINE_BG[c],
                  color === c ? "ring-2 ring-primary ring-offset-2" : "border-border",
                )}
                aria-label={t("planner:library.colorAria", { color: c })}
              />
            ))}
          </div>
        </div>
        <TranslationCorrection
          className="mt-4"
          familyId={liveFamilyId}
          entityType="saved_routine"
          entityId={routine.id}
          source={routine.name}
        />
        <div className="mt-auto flex gap-2 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-muted/60 text-sm font-semibold text-foreground hover:bg-muted"
          >
            {t("common:cancel", { defaultValue: "Cancel" })}
          </button>
          <AsyncButton
            disabled={!name.trim()}
            onClick={async () => {
              await onSave({ name: name.trim(), symbol, routineColor: color }, steps);
            }}
            loadingText={t("planner:queueEditor.savingText")}
            className="h-11 flex-1 rounded-full bg-bright text-sm font-semibold text-bright-foreground hover:bg-bright/90 disabled:opacity-50"
          >
            {t("common:save", { defaultValue: "Save" })}
          </AsyncButton>
        </div>
      </div>
    </>
  );
}

/** Second step after saving: where should the new version apply? */
function PropagateStep({
  reach,
  onDone,
  onApply,
}: {
  reach: { template: number; future: number; today: number; past: number };
  onDone: () => void;
  onApply: (targets: { templates: boolean; futureDays: boolean; today: boolean }) => Promise<void>;
}) {
  const { t } = useTranslation(["planner", "common"]);
  const [templates, setTemplates] = useState(reach.template > 0);
  const [futureDays, setFutureDays] = useState(reach.future > 0);
  const [today, setToday] = useState(reach.today > 0);
  const options = [
    {
      key: "templates",
      label: t("planner:library.reach.templates", { count: reach.template }),
      value: templates,
      set: setTemplates,
      disabled: reach.template === 0,
    },
    {
      key: "future",
      label: t("planner:library.reach.future", { count: reach.future }),
      value: futureDays,
      set: setFutureDays,
      disabled: reach.future === 0,
    },
    {
      key: "today",
      label: t("planner:library.reach.today", { count: reach.today }),
      value: today,
      set: setToday,
      disabled: reach.today === 0,
    },
  ];
  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-4 text-slate-900">
      <DrawerTitle className="text-lg font-bold">{t("planner:library.reach.title")}</DrawerTitle>
      <p className="text-base text-slate-700">{t("planner:library.reach.body")}</p>
      <div className="flex flex-col gap-2">
        {options.map((o) => (
          <label
            key={o.key}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-2xl bg-muted/60 px-3 text-base",
              o.disabled && "opacity-50",
            )}
          >
            <input
              type="checkbox"
              checked={o.value}
              disabled={o.disabled}
              onChange={(e) => o.set(e.target.checked)}
              className="h-5 w-5"
            />
            {o.label}
          </label>
        ))}
      </div>
      <p className="text-sm text-slate-700">{t("planner:library.reach.pastFrozen")}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onDone}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-muted/60 text-sm font-semibold text-slate-900 hover:bg-muted"
        >
          {t("planner:library.reach.onlyRoutine")}
        </button>
        <AsyncButton
          disabled={!templates && !futureDays && !today}
          onClick={async () => onApply({ templates, futureDays, today })}
          loadingText={t("planner:queueEditor.savingText")}
          className="h-11 flex-1 rounded-full bg-bright text-sm font-semibold text-bright-foreground hover:bg-bright/90 disabled:opacity-50"
        >
          {t("planner:library.reach.apply")}
        </AsyncButton>
      </div>
    </div>
  );
}
