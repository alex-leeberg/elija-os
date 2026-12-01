import { Layers } from "lucide-react";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { isKnownIconName } from "@/components/admin/LucideDynamicIcon";
import type { RoutineOrigin } from "@elija-os/core/planner/routineOrigin";
import { cn } from "@/lib/utils";
/** Noninteractive source mark: never offers group completion or locking. */
export function RoutineOriginBadge({ origin, className }: { origin: RoutineOrigin | null | undefined; className?: string }) {
  if (!origin) return null;
  return (
    <span data-routine-origin={origin.instanceId} data-routine-color={origin.color}
      title={origin.name} aria-label={origin.name}
      className={cn("routine-origin-mark pointer-events-none inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-1.5", className)}>
      <Layers className="h-3.5 w-3.5" aria-hidden />
      {isKnownIconName(origin.symbol) ? <UniversalIcon source={{ kind: "routine", symbol: origin.symbol }} size="sm" className="!h-5 !w-5 !bg-transparent [&_svg]:!h-4 [&_svg]:!w-4" /> : null}
    </span>
  );
}