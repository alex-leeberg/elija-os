/**
 * KidAdultQueue — the "next" strip while adult mode is on.
 *
 * Shows ALL open activities of today (the child's upcoming limit is ignored),
 * a plus tile first (inserts directly after the current activity), an X on
 * every picture (removes the row — never a veto) and a grip to drag the order.
 * Presentation only: every write goes through the same planner actions the
 * parent live view uses.
 */
import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";
import type { RoutineOrigin } from "@elija-os/core/planner/routineOrigin";
import { DndContext, PointerSensor, TouchSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, horizontalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Loader2, Lock, Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { KidConceptImage } from "./KidConceptImage";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

export type KidAdultQueueItem = {
  id: string;
  label: string;
  conceptId: string;
  symbol?: string;
  /** Pro mode only: the routine this step belongs to (stripe + label). */
  routineName?: string | null;
  routineOrigin?: RoutineOrigin | null;
  /** Done/vetoed or part of a finished routine: shown with a lock, never lifted. */
  locked?: boolean;
};

export function KidAdultQueue({
  items,
  busyIds,
  pendingInserts = [],
  imageUrlByConcept,
  onAdd,
  onRemove,
  onMove,
  externalDnd = false,
}: {
  items: KidAdultQueueItem[];
  /** Rows whose remove/move is in flight — spinner, no taps. */
  busyIds?: ReadonlySet<string>;
  /** Inserted but not yet back from the server — shown first with a spinner. */
  pendingInserts?: Array<{ key: string; conceptId: string; label: string }>;
  imageUrlByConcept: Map<string, string>;
  onAdd: () => void;
  onRemove: (itemId: string) => void;
  /** `beforeId` null ⇒ to the end of the queue. */
  onMove: (itemId: string, beforeId: string | null) => void;
  /** The parent owns the DndContext (Pro mode: Now picture ⇄ queue). */
  externalDnd?: boolean;
}) {
  const { t } = useTranslation(["live"]);
  const isMobile = useIsMobile();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    if (from < 0 || to < 0) return;
    // Moving down lands AFTER the target, moving up lands BEFORE it.
    const beforeId = from < to ? (items[to + 1]?.id ?? null) : (items[to]?.id ?? null);
    onMove(String(active.id), beforeId);
  };

  return (
    <div className="flex flex-row items-center gap-4 md:w-full md:flex-col md:items-stretch md:gap-5">
      <button
        type="button"
        onClick={onAdd}
        aria-label={t("live:adultMode.add", { defaultValue: "Einfügen" })}
        className="flex min-h-11 shrink-0 flex-col items-center gap-1 rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult/70 md:grid md:grid-cols-[120px_1fr] md:items-center md:gap-6"
      >
        <span className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-dashed border-elija-adult bg-elija-adult/15 text-elija-adult md:justify-self-center">
          <Plus className="h-9 w-9" strokeWidth={2.5} />
        </span>
        <span className="text-base font-semibold text-elija-foreground md:text-left md:text-xl">
          {t("live:adultMode.add", { defaultValue: "Einfügen" })}
        </span>
      </button>

      {pendingInserts.map((pending) => (
        <div
          key={pending.key}
          aria-busy="true"
          className="relative flex shrink-0 flex-col items-center gap-1 md:grid md:grid-cols-[120px_1fr] md:items-center md:gap-6"
        >
          <div className="relative md:justify-self-center">
            <div className="glass-kid h-20 w-20 overflow-hidden rounded-2xl opacity-60 md:h-24 md:w-24">
              <KidConceptImage
                src={imageUrlByConcept.get(pending.conceptId)}
                className="h-full w-full rounded-2xl"
                innerRoundedClassName="rounded-2xl"
              />
            </div>
            <BusyOverlay />
          </div>
          <div className="max-w-[96px] truncate text-center text-base font-semibold text-elija-foreground/80 md:max-w-none md:whitespace-normal md:text-left md:text-xl">
            {pending.label}
          </div>
        </div>
      ))}

      {(() => {
        const sortable = (
        <SortableContext
          items={items.map((i) => i.id)}
          strategy={isMobile ? horizontalListSortingStrategy : verticalListSortingStrategy}
        >
          {items.map((item) => (
            <AdultRow
              key={item.id}
              item={item}
              imageUrl={imageUrlByConcept.get(item.conceptId)}
              busy={busyIds?.has(item.id) ?? false}
              onRemove={() => onRemove(item.id)}
              removeLabel={t("live:adultMode.remove", { defaultValue: "Entfernen" })}
              moveLabel={t("live:adultMode.move", { defaultValue: "Verschieben" })}
            />
          ))}
        </SortableContext>
        );
        return externalDnd ? sortable : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            {sortable}
          </DndContext>
        );
      })()}
    </div>
  );
}

function AdultRow({
  item,
  imageUrl,
  busy,
  onRemove,
  removeLabel,
  moveLabel,
  lockedLabel = "Gesperrt",
}: {
  item: KidAdultQueueItem;
  imageUrl: string | undefined;
  busy: boolean;
  onRemove: () => void;
  removeLabel: string;
  moveLabel: string;
  lockedLabel?: string;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled: busy || Boolean(item.locked) });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "relative flex shrink-0 flex-col items-center gap-1 md:grid md:grid-cols-[120px_1fr] md:items-center md:gap-6",
        isDragging && "z-20 opacity-80",
      )}
      aria-busy={busy}
    >
      <div className="relative md:justify-self-center">
        <div className="glass-kid h-20 w-20 overflow-hidden rounded-2xl md:h-24 md:w-24">
          <KidConceptImage
            src={imageUrl}
            fallback={item.symbol}
            className="h-full w-full rounded-2xl"
            innerRoundedClassName="rounded-2xl"
          />
        </div>
        {item.routineName ? (
          <span
            title={item.routineName}
            className="absolute inset-x-2 -bottom-1 h-1.5 rounded-full bg-elija-adult"
            aria-hidden
          />
        ) : null}
        {busy ? <BusyOverlay /> : null}
        <button
          type="button"
          disabled={busy}
          onClick={onRemove}
          aria-label={`${removeLabel}: ${item.label}`}
          className="absolute -left-2 -top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-elija-line bg-elija-panel text-elija-foreground shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult/70"
        >
          <X className="h-5 w-5" />
        </button>
        {item.locked ? (
          <span
            role="img"
            aria-label={`${lockedLabel}: ${item.label}`}
            className="absolute -bottom-2 -right-2 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-elija-line bg-elija-panel text-elija-foreground shadow-lg"
          >
            <Lock className="h-5 w-5" />
          </span>
        ) : (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`${moveLabel}: ${item.label}`}
          className="absolute -bottom-2 -right-2 z-10 flex h-9 w-9 touch-none cursor-grab items-center justify-center rounded-full border border-elija-adult/60 bg-elija-panel text-elija-adult shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult/70 active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        )}
      </div>
      <div className="max-w-[96px] truncate text-center text-base font-semibold text-elija-foreground md:max-w-none md:whitespace-normal md:text-left md:text-xl">
        <LocalizedLabel id={item.conceptId} text={item.label} />
        {item.routineName ? (
          <span className="block truncate text-xs font-semibold uppercase tracking-wide text-elija-adult md:text-sm">
            {item.routineName}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function BusyOverlay() {
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-elija-void/60">
      <Loader2 className="h-8 w-8 animate-spin text-elija-foreground" aria-hidden="true" />
    </div>
  );
}
