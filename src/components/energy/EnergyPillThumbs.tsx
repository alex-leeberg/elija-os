/**
 * EnergyPillThumbs — the real activity pictures inside an energy term pill.
 *
 * Small rounded squares, side by side, at the size a routine symbol has in the
 * day plan: no overlap, no rotation, no dimming. The pill clips its content, so
 * a third picture simply gets cut off at the right edge — the rest lives in the
 * drawer. Purely supportive: the number and the coloured dot always carry the
 * meaning.
 *
 * Images come exclusively through `<UniversalIcon>` so the active symbol set
 * (and the offline snapshot) stay in charge of what is rendered.
 */
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import type { AccountEntry } from "@elija-os/core/energy/account";
import { cn } from "@/lib/utils";

export function EnergyPillThumbs({
  entries,
  max = 3,
  className,
}: {
  entries: AccountEntry[];
  max?: number;
  className?: string;
}) {
  const shown = entries.filter((entry) => entry.conceptId || entry.symbol).slice(0, max);
  if (shown.length === 0) return null;

  return (
    <span aria-hidden className={cn("pointer-events-none flex items-center gap-1", className)}>
      {shown.map((entry) => (
        <UniversalIcon
          key={entry.id}
          source={
            entry.conceptId
              ? { kind: "concept", conceptId: entry.conceptId, fallbackGlyph: entry.symbol }
              : { kind: "routine", symbol: entry.symbol, fallbackGlyph: entry.symbol }
          }
          size="sm"
          crop
          className="h-8 w-8 shrink-0 rounded-lg"
        />
      ))}
    </span>
  );
}
