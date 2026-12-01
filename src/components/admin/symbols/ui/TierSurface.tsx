/**
 * TierSurface.tsx — the tinted surface shared by the store card and the set
 * drawer header. Colour comes from the set's origin tier; Official additionally
 * gets a glossy specular highlight so curated content reads as premium.
 */

import type { ElementType, HTMLAttributes } from "react";

import { tierSurface, type SetTier } from "@elija-os/core/symbols/tierSurface";
import { cn } from "@/lib/utils";

export { tierSurface };
export type { SetTier };

export function TierSurface({
  tier,
  as: Tag = "div",
  interactive = false,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  tier: SetTier;
  as?: ElementType;
  interactive?: boolean;
}) {
  const style = tierSurface(tier);
  return (
    <Tag
      className={cn(
        "relative overflow-hidden rounded-3xl text-card-foreground shadow-sm",
        style.surface,
        interactive && "transition-shadow hover:shadow-md",
        className,
      )}
      {...props}
    >
      {style.glossy ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[40%] bg-[radial-gradient(130%_100%_at_50%_0%,oklch(1_0_0/0.6),transparent_75%)]"
        />
      ) : null}
      <div className="relative">{children}</div>
    </Tag>
  );
}
