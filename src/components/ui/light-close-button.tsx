/**
 * LightCloseButton — the round glass X for light surfaces (Tide header,
 * Brainboard agent drawers). One look, edited in one place.
 */
import * as React from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

export const LightCloseButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }
>(function LightCloseButton({ label, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        "light-glass-close grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    >
      <X className="h-6 w-6" aria-hidden="true" />
    </button>
  );
});
