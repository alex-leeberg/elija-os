import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";
import type { PlannerQueueItem } from "@/types/elija";

/**
 * Phase 1 — Routine Card for the Kid View (mode = "card").
 *
 * Strict visual contract:
 *   - solid `routineColor` background (no Lucide / no concept glyph for the
 *     parent itself — only the routine's own colour fills the card)
 *   - centered label, low contrast
 *   - horizontal strip of up to 6 mini-thumbnails from `routineChildren`
 *
 * The card is render-only. Completion / locking flows through the same
 * planner reducer the regular ActivePlannerCard uses — server-side cascade
 * marks the children done when the parent completes.
 */
const PASTEL_COLORS: Record<string, string> = {
  blue: "#B7D7F2",
  pink: "#F2C4D1",
  mint: "#BFE6CF",
  peach: "#F6D2B4",
  lavender: "#D6C8EE",
};

function resolveRoutineBg(color: string | null | undefined): string {
  if (!color) return PASTEL_COLORS.blue;
  if (color.startsWith("#")) return color;
  return PASTEL_COLORS[color] ?? PASTEL_COLORS.blue;
}

export function RoutineCard({
  item,
  imageUrlByConcept,
  size = "active",
}: {
  item: PlannerQueueItem;
  imageUrlByConcept: Map<string, string>;
  size?: "active" | "queued-lg" | "queued-md" | "queued-sm";
}) {
  const bg = resolveRoutineBg(item.routineColor);
  const children = item.routineChildren ?? [];

  if (size === "active") {
    return (
      <div
        data-kid-active-card
        className="relative flex aspect-square h-auto max-h-[460px] min-h-0 w-full max-w-[460px] flex-col items-center justify-between rounded-[32px] px-8 py-10 md:h-auto md:w-full md:max-w-[min(460px,44vh)]"
        style={{ backgroundColor: bg }}
        aria-label={`Routine: ${item.label}`}
      >
        <div className="flex flex-1 items-center justify-center">
          <span className="text-center text-3xl font-semibold text-elija-void/80">
            <LocalizedLabel entity="saved_routine" id={item.savedRoutineId ?? null} text={item.label} />
          </span>
        </div>
        {children.length > 0 && (
          <div className="flex w-full items-center justify-center gap-3">
            {children.map((child, idx) => {
              const url = imageUrlByConcept.get(child.conceptId);
              return (
                <div
                  key={`${child.conceptId}-${idx}`}
                  className="glass-chip flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl text-lg leading-none"
                  aria-label={child.label}
                >
                  {url ? (
                    <img
                      src={url}
                      alt=""
                      className="h-full w-full object-cover"
                      draggable={false}
                      style={{ pointerEvents: "none", userSelect: "none" }}
                    />
                  ) : (
                    <span aria-hidden="true">{child.symbol}</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // queued sizes — used in the right-rail timeline.
  const dim = size === "queued-lg" ? 120 : size === "queued-md" ? 90 : 60;
  return (
    <div
      className="relative flex shrink-0 flex-col items-center justify-between rounded-2xl px-2 py-2"
      style={{ width: dim, height: dim, backgroundColor: bg }}
      aria-label={`Routine: ${item.label}`}
    >
      <div className="flex flex-1 items-center justify-center">
        <span
          className="text-center font-semibold leading-tight text-elija-void/80"
          style={{ fontSize: Math.max(10, dim * 0.13) }}
        >
          <LocalizedLabel entity="saved_routine" id={item.savedRoutineId ?? null} text={item.label} />
        </span>
      </div>
      {children.length > 0 && (
        <div className="flex w-full items-center justify-center gap-1">
          {children.slice(0, 4).map((child, idx) => {
            const url = imageUrlByConcept.get(child.conceptId);
            const thumb = Math.max(10, dim * 0.18);
            return (
              <div
                key={`${child.conceptId}-${idx}`}
                className="glass-chip flex items-center justify-center overflow-hidden rounded leading-none"
                style={{ width: thumb, height: thumb, fontSize: thumb * 0.7 }}
              >
                {url ? (
                  <img
                    src={url}
                    alt=""
                    className="h-full w-full object-cover"
                    draggable={false}
                    style={{ pointerEvents: "none", userSelect: "none" }}
                  />
                ) : (
                  <span aria-hidden="true">{child.symbol}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
