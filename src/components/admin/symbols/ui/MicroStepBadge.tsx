/**
 * MicroStepBadge — the same footprints glyph the child taps in Kid View
 * ("Zeig mir wie"), reused on the parent's activity card so both surfaces
 * speak one visual language. Number = how many steps exist.
 */
import { Footprints } from "lucide-react";

import { Pill } from "@/components/admin/symbols/ui/Pill";

export function MicroStepBadge({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null;
  return (
    <Pill size="sm" tone="primary">
      <Footprints className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{label}</span>
      {count}
    </Pill>
  );
}
