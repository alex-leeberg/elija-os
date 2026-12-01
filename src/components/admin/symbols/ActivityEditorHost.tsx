/**
 * ActivityEditorHost — one editing drawer for an activity, everywhere.
 *
 * Live, the day plan and the activity library all open the SAME long editor:
 * this host lazily mounts `SymbolsWorkbench` in `editorOnly` mode, which keeps
 * its library list hidden and portals its concept drawer over the calling
 * surface. Nothing about the editor is rebuilt here — a second look-alike form
 * is exactly what this replaces.
 *
 * `dayBranch` is where a day surface hands in today's controls (tick off,
 * delete, start time, timer). Without it the drawer is the plain library
 * editor.
 */
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { Skeleton, SkeletonChip } from "@/components/ui/skeleton";
import { layerClass } from "@elija-os/core/ui/layers";

const loadSymbolsWorkbench = () => import("@/components/admin/symbols/SymbolsWorkbench");
const SymbolsWorkbenchLazy = lazy(() =>
  loadSymbolsWorkbench().then((m) => ({
    default: m.SymbolsWorkbench,
  })),
);

export function prefetchActivityEditor(): void {
  void loadSymbolsWorkbench();
}

function ActivityEditorSkeleton({ onClose, aboveKidView = false }: { onClose: () => void; aboveKidView?: boolean }) {
  const { t } = useTranslation(["common"]);
  return (
    <AdminConfigDrawer
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("common:loading")}
      tone="deep"
      {...(aboveKidView
        ? {
            overlayClassName: layerClass("kidActivityEditor", "overlay"),
            contentClassName: layerClass("kidActivityEditor", "content"),
          }
        : {})}
    >
      <div aria-busy="true" className="grid gap-4 md:grid-cols-2">
        <div className="relative min-h-40 overflow-hidden rounded-3xl bg-white/10 p-4 ring-1 ring-white/15 md:col-span-2">
          <Skeleton className="absolute inset-0 h-full w-full rounded-none bg-white/10" />
          <div className="relative flex min-h-32 flex-col justify-end gap-3">
            <Skeleton className="h-7 w-44 bg-white/20" />
            <div className="flex gap-2">
              <SkeletonChip className="bg-white/20" />
              <SkeletonChip className="bg-white/20" />
              <SkeletonChip className="bg-white/20" />
            </div>
          </div>
        </div>
        <Skeleton className="h-20 rounded-2xl bg-white/15 md:col-span-2" />
        {[0, 1, 2, 3, 4, 5].map((slot) => (
          <div key={slot} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-xl bg-white/20" />
              <Skeleton className="h-5 w-32 bg-white/20" />
            </div>
            <Skeleton className="mt-4 h-12 w-full rounded-xl bg-white/15" />
            <Skeleton className="mt-3 h-4 w-4/5 bg-white/15" />
          </div>
        ))}
      </div>
    </AdminConfigDrawer>
  );
}

export type CreatedActivity = {
  conceptId: string;
  label: string;
  glyph: string;
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes: number | null;
};

export function ActivityEditorHost({
  conceptId,
  createKey = null,
  createInitialLabel = "",
  createInitialTags,
  aboveKidView,
  onCreated,
  onClose,
  dayBranch,
  footerBranch,
}: {
  /** Concept uuid or key. Null closes/never mounts the editor. */
  conceptId: string | null;
  /** Unique request key opens the shared editor in create mode. */
  createKey?: number | null;
  createInitialLabel?: string;
  createInitialTags?: string[];
  aboveKidView?: boolean;
  onCreated?: (activity: CreatedActivity) => void;
  onClose: () => void;
  dayBranch?: ReactNode;
  /** General day action rendered near the bottom of the shared editor. */
  footerBranch?: ReactNode;
}) {
  const [editorReady, setEditorReady] = useState(false);
  useEffect(() => setEditorReady(false), [conceptId, createKey]);
  const creating = createKey !== null;
  if (!conceptId && !creating) return null;
  return (
    <>
      {!editorReady ? <ActivityEditorSkeleton aboveKidView={aboveKidView} onClose={onClose} /> : null}
      <Suspense fallback={null}>
        <SymbolsWorkbenchLazy
          section="activities"
          editorOnly
          autoOpenConceptId={conceptId}
          autoOpenCreateKey={createKey}
          createInitialLabel={createInitialLabel}
          createInitialTags={createInitialTags}
          aboveKidView={aboveKidView}
          onCreated={onCreated}
          onEditorClose={onClose}
          onEditorReady={() => setEditorReady(true)}
          dayBranch={dayBranch}
          footerBranch={footerBranch}
        />
      </Suspense>
    </>
  );
}
