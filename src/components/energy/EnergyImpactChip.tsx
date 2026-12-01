/**
 * EnergyImpactChip — the battery glyph shown on plan cards.
 *
 * Always renders the balanced model-v2 glyphs (`++ / + / • / − / −−`) from the
 * shared SSOT. Historical booked values keep their exact number (aria/title);
 * only the symbol is mapped onto the current five-step scale.
 */
import { ENERGY_STEP_V2_GLYPH, energyStepV2FromDelta } from "@elija-os/core/energy/energyModelV2";
import { chipClassForDelta } from "@elija-os/core/energy/energyColor";
import { cn } from "@/lib/utils";

export function EnergyImpactChip({
  delta,
  label,
  className,
}: {
  delta: number;
  label: string;
  className?: string;
}) {
  const step = energyStepV2FromDelta(delta);
  return (
    <span
      className={cn(
        "inline-flex min-w-8 items-center justify-center rounded-full px-2 py-0.5 text-sm font-semibold tabular-nums",
        chipClassForDelta(delta),
        className,
      )}
      title={label}
      aria-label={label}
    >
      {ENERGY_STEP_V2_GLYPH[step]}
    </span>
  );
}
