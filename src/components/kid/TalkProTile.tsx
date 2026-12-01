/**
 * Talker Pro tile wrappers — shared by the talker board and "Ich möchte …":
 * drag anywhere in the grid (others shift), eye toggle, hidden = faded.
 */
import type { ReactNode } from "react";
import { Eye, EyeOff, GripVertical, VolumeX, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";

/** Sortable tile in Pro: dragging starts ONLY at the round handle, so the rest
 *  of the tile keeps native scrolling on long lists. */
export function ProSortable({ id, className, handleClassName, children }: { id: string; className?: string; handleClassName?: string; children: ReactNode }) {
  const { t } = useTranslation(["live"]);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative h-full w-full", isDragging && "z-10 scale-105 opacity-90", className)}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={t("live:talk.pro.drag", { defaultValue: "Verschieben" })}
        className={cn("absolute left-1 top-1 z-[3] flex h-11 w-11 cursor-grab touch-none items-center justify-center rounded-full border-2 border-elija-adult bg-elija-void text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult active:cursor-grabbing", handleClassName)}
      >
        <GripVertical className="h-5 w-5" aria-hidden />
      </button>
      {children}
    </div>
  );
}

/** "PRO ✕" tag next to a drawer title: the ✕ ends Pro mode, the drawer stays. */
export function ProExitBadge({ onExit }: { onExit?: () => void }) {
  const { t } = useTranslation(["live"]);
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full border-2 border-elija-adult bg-elija-adult/20 py-0.5 pl-3 pr-0.5">
      <span className="text-sm font-bold uppercase tracking-wide text-elija-foreground">
        {t("live:talk.pro.badge", { defaultValue: "Pro" })}
      </span>
      {onExit ? (
        <button
          type="button"
          onClick={onExit}
          aria-label={t("live:talk.pro.exit", { defaultValue: "Pro-Modus beenden" })}
          className="flex h-11 w-11 items-center justify-center rounded-full text-elija-foreground hover:bg-elija-adult/30 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult"
        >
          <X className="h-5 w-5" strokeWidth={2.75} aria-hidden />
        </button>
      ) : null}
    </span>
  );
}

/** Calm notice (announcement-style) when a sentence is tapped in Pro mode. */
export function ProSilentHint({ label, imageUrl, onExit }: { label: string; imageUrl?: string | null; onExit?: () => void }) {
  const { t } = useTranslation(["live"]);
  return (
    <div role="status" className="pointer-events-auto mx-auto flex w-full max-w-xl items-center gap-3 rounded-3xl border-2 border-elija-adult bg-elija-panel p-3 shadow-elija-soft">
      <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-elija-adult bg-elija-void">
        {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : null}
        <span className={cn("flex items-center justify-center", imageUrl ? "absolute bottom-0 right-0 h-6 w-6 rounded-full bg-elija-void" : "")}>
          <VolumeX className={imageUrl ? "h-4 w-4 text-elija-foreground" : "h-7 w-7 text-elija-foreground"} aria-hidden />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold text-elija-foreground">{label}</p>
        <p className="text-base leading-snug text-elija-foreground/85">
          {t("live:talk.pro.silentHint", { defaultValue: "Im Pro-Modus werden Sätze nicht abgespielt." })}
        </p>
      </div>
      {onExit ? (
        <button
          type="button"
          onClick={onExit}
          className="min-h-11 shrink-0 rounded-2xl bg-elija-adult px-4 text-base font-semibold text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult"
        >
          {t("live:talk.pro.exitShort", { defaultValue: "Pro beenden" })}
        </button>
      ) : null}
    </div>
  );
}

/** Eye toggle on a tile: hidden tiles stay visible faded while Pro is on. */
export function ProEye({
  enabled = true,
  hidden,
  label,
  onToggle,
  className,
  children,
}: {
  enabled?: boolean;
  hidden: boolean;
  label: string;
  onToggle: () => void;
  className?: string;
  children: ReactNode;
}) {
  if (!enabled) return <div className={cn("h-full w-full", className)}>{children}</div>;
  return (
    <div className={cn("relative h-full w-full", className)}>
      <div className={cn("h-full w-full transition-opacity [&>*]:h-full [&>*]:w-full", hidden && "opacity-35 grayscale")}>{children}</div>
      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        aria-label={label}
        aria-pressed={hidden}
        className="absolute right-1 top-1 z-[3] flex h-11 w-11 items-center justify-center rounded-full border-2 border-elija-adult bg-elija-void text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult"
      >
        {hidden ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
      </button>
    </div>
  );
}
