/**
 * Pro mode drag between the big Now picture and the queue.
 *
 * One DndContext (owned by the canvas) holds the Now picture's grip, its drop
 * glow and the sortable queue. Presentation only: the canvas turns a drop
 * into one call of the existing reorder action.
 */
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { GripVertical, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import { ADULT_ACTIVE_DND_ID } from "@elija-os/core/kid/adultMode";
import { cn } from "@/lib/utils";

export function KidAdultDndProvider({
  children,
  onDragEnd,
  activePreview,
}: {
  children: ReactNode;
  onDragEnd: (event: DragEndEvent) => void;
  /** What follows the finger while the Now picture is dragged. */
  activePreview?: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      {children}
      <ActiveOverlay preview={activePreview} />
    </DndContext>
  );
}

function ActiveOverlay({ preview }: { preview: ReactNode }) {
  const { active } = useDndContext();
  return (
    <DragOverlay zIndex={120} dropAnimation={null}>
      {active?.id === ADULT_ACTIVE_DND_ID && preview ? (
        <div className="pointer-events-none">{preview}</div>
      ) : null}
    </DragOverlay>
  );
}

/** Grip bottom-right on the Now picture — same size and blue ring as its X. */
export function KidAdultActiveHandle({ label, busy }: { label: string; busy: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: ADULT_ACTIVE_DND_ID,
    disabled: busy,
  });
  const { onPointerDown: startDrag, ...otherListeners } = listeners ?? {};
  return (
    <button
      type="button"
      ref={(node) => {
        setNodeRef(node);
        // The Now card's own complete-drag listens natively on the card, so
        // the grip must stop the native event; dnd-kit starts in the React
        // capture phase, which runs before this bubble listener.
        if (node && !node.dataset.gripBound) {
          node.dataset.gripBound = "1";
          node.addEventListener("pointerdown", (event) => event.stopPropagation());
          node.addEventListener("touchstart", (event) => event.stopPropagation(), { passive: true });
        }
      }}
      {...attributes}
      {...otherListeners}
      onPointerDownCapture={(event) => {
        (startDrag as ((e: typeof event) => void) | undefined)?.(event);
      }}
      onClick={(event) => event.stopPropagation()}
      aria-label={label}
      aria-busy={busy || undefined}
      className={cn(
        "absolute bottom-3 right-3 z-30 flex h-12 w-12 touch-none cursor-grab items-center justify-center rounded-full border-2 border-elija-adult bg-elija-panel/90 text-elija-foreground shadow-lg backdrop-blur-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult/70 active:cursor-grabbing",
        isDragging && "scale-110 ring-4 ring-elija-adult/60",
      )}
    >
      {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <GripVertical className="h-6 w-6" />}
    </button>
  );
}

/** Drop target over the Now picture; glows while a queue card is dragged. */
export function KidAdultActiveDrop({ label }: { label: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: ADULT_ACTIVE_DND_ID });
  const { active } = useDndContext();
  const dragging = Boolean(active && active.id !== ADULT_ACTIVE_DND_ID);
  return (
    <div
      ref={setNodeRef}
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 top-7 z-20 flex items-end justify-center rounded-[2rem] transition-all duration-200 motion-reduce:transition-none",
        dragging && "border-4 border-dashed border-elija-adult bg-elija-adult/15",
        dragging && isOver && "border-solid bg-elija-adult/30 shadow-[0_0_40px_var(--elija-adult)]",
      )}
    >
      {dragging ? (
        <span className="mb-4 rounded-full bg-elija-adult px-4 py-2 text-base font-semibold text-elija-foreground">
          {label}
        </span>
      ) : null}
    </div>
  );
}
