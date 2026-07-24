/**
 * RoutineLibraryPanel — central management for saved routines ("Golden Masters").
 * Lives in /admin/symbols under the "Routines" tab. Allows editing meta-data
 * (name, symbol, color), archiving (hides from BuilderBar) and deleting.
 *
 * Children are NOT editable here — to update a routine's child list, the user
 * re-opens it in a day timeline and saves it back to the toolbox (overwrite UX
 * is handled by re-saving with the same name in a future iteration).
 */
import { Archive, ArchiveRestore, Layers, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { AsyncButton } from "@/components/ui/async-button";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useSavedRoutines, type SavedRoutine } from "@/lib/admin/useSavedRoutines";
import { cn } from "@/lib/utils";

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
  const { routines, remove, update } = useSavedRoutines({ includeArchived: true });
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = useMemo(
    () => routines.find((r) => r.id === editingId) ?? null,
    [routines, editingId],
  );

  const active = routines.filter((r) => !r.is_archived);
  const archived = routines.filter((r) => !!r.is_archived);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold tracking-normal">{t("planner:library.title")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("planner:library.description")}
        </p>
      </div>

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
                    .catch((e) => toast.error(t("planner:library.toast.archiveFailed", { detail: e instanceof Error ? e.message : String(e) })))
                }
                onDelete={() => {
                  if (!confirm(t("planner:library.confirmDelete", { name: r.name }))) return;
                  void remove(r.id)
                    .then(() => toast.success(t("planner:library.toast.deleted")))
                    .catch((e) => toast.error(t("planner:library.toast.deleteFailed", { detail: e instanceof Error ? e.message : String(e) })));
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
                    .catch((e) => toast.error(t("planner:library.toast.restoreFailed", { detail: e instanceof Error ? e.message : String(e) })))
                }
                onDelete={() => {
                  if (!confirm(t("planner:library.confirmDelete", { name: r.name }))) return;
                  void remove(r.id)
                    .then(() => toast.success(t("planner:library.toast.deleted")))
                    .catch((e) => toast.error(t("planner:library.toast.deleteFailed", { detail: e instanceof Error ? e.message : String(e) })));
                }}
              />
            ))}
          </Grid>
        </Section>
      ) : null}

      <Drawer open={!!editing} onOpenChange={(o) => { if (!o) setEditingId(null); }}>
        <DrawerContent className="flex max-h-[85dvh] flex-col overscroll-contain">
          {editing ? (
            <EditForm
              key={editing.id}
              routine={editing}
              onClose={() => setEditingId(null)}
              onSave={async (patch) => {
                try {
                  await update(editing.id, patch);
                  toast.success(t("planner:library.toast.updated"));
                  setEditingId(null);
                } catch (err) {
                  toast.error(t("planner:library.toast.saveFailed", { detail: err instanceof Error ? err.message : String(err) }));
                }
              }}
            />
          ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-bold text-muted-foreground">
          {count}
        </span>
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
    <p className="rounded-2xl border border-dashed border-border bg-background p-6 text-center text-sm text-muted-foreground">
      {text}
    </p>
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
    <article
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-border p-4 shadow-sm",
        ROUTINE_BG[color],
        archived && "opacity-60",
      )}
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
            <p className="text-[11px] opacity-70">
              {t("planner:library.stepCount", { count: routine.items.length })}
              {archived ? t("planner:library.archivedSuffix", { label: t("planner:library.archived") }) : ""}
            </p>
          </div>
        </div>
        <span className={cn("h-3 w-3 shrink-0 rounded-full ring-2 ring-current/30")} aria-hidden />
      </div>
      <div className="flex min-h-6 flex-wrap items-center gap-1 leading-none">
        {childGlyphs.length === 0 ? (
          <span className="text-xs opacity-60">{t("planner:library.empty")}</span>
        ) : (
          childGlyphs.map((c) => (
            <UniversalIcon
              key={c.id}
              source={{ kind: "concept", conceptId: c.concept_key, fallbackGlyph: c.symbol }}
              size="sm"
              className="!h-6 !w-6 !rounded-md !text-[11px]"
            />
          ))
        )}
        {routine.items.length > childGlyphs.length ? (
          <span className="text-xs opacity-60">+{routine.items.length - childGlyphs.length}</span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-current/10 px-3 text-xs font-semibold hover:bg-current/20"
        >
          <Layers className="h-3.5 w-3.5" />
          {t("planner:library.edit")}
        </button>
        <button
          type="button"
          onClick={onArchive}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-current/10 px-3 text-xs font-semibold hover:bg-current/20"
        >
          {archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
          {archived ? t("planner:library.restore") : t("planner:library.archive")}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="ml-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-destructive/15 px-3 text-xs font-semibold text-destructive hover:bg-destructive/25"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("planner:library.delete")}
        </button>
      </div>
    </article>
  );
}

function EditForm({
  routine,
  onClose,
  onSave,
}: {
  routine: SavedRoutine;
  onClose: () => void;
  onSave: (patch: { name?: string; symbol?: string; routineColor?: string; isArchived?: boolean }) => Promise<void>;
}) {
  const { t } = useTranslation(["planner", "common"]);
  const [name, setName] = useState(routine.name);
  const [symbol, setSymbol] = useState(routine.symbol);
  const [color, setColor] = useState<RoutineColor>(((routine.routine_color as RoutineColor) || "blue"));
  

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <DrawerTitle className="flex items-center gap-2 text-lg font-bold">
          <Layers className="h-5 w-5" />
          {t("planner:library.editTitle")}
        </DrawerTitle>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted hover:bg-muted/80"
          aria-label={t("common:close", { defaultValue: "Close" })}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-6 pt-4">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-foreground">
          {t("planner:library.nameLabel")}
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("planner:library.namePlaceholder")}
            className="h-11"
          />
        </label>
        <div className="flex flex-col gap-1.5 text-xs font-semibold text-foreground">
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
        <div className="flex flex-col gap-1.5 text-xs font-semibold text-foreground">
          {t("planner:library.colorLabel")}
          <div className="flex gap-2">
            {ROUTINE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={cn(
                  "h-10 w-10 rounded-full border transition-transform hover:scale-110",
                  ROUTINE_BG[c],
                  color === c ? "ring-2 ring-primary ring-offset-2" : "border-border",
                )}
                aria-label={t("planner:library.colorAria", { color: c })}
              />
            ))}
          </div>
        </div>
        <div className="mt-auto flex gap-2 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-border bg-background text-sm font-semibold text-foreground hover:bg-accent"
          >
            {t("common:cancel", { defaultValue: "Cancel" })}
          </button>
          <AsyncButton
            disabled={!name.trim()}
            onClick={async () => {
              await onSave({ name: name.trim(), symbol, routineColor: color });
            }}
            loadingText={t("planner:queueEditor.savingText")}
            className="h-11 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {t("common:save", { defaultValue: "Save" })}
          </AsyncButton>
        </div>
      </div>
    </>
  );
}
