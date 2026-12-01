/**
 * LiveControlToggle — an unambiguous on/off control for the Live control box.
 *
 * The stock shadcn `Switch` reads `--primary` (on) and `--input` (off); in the
 * blue Live theme both tokens are dark blues, so on vs off is unreadable at a
 * glance. This variant forces an explicit light-blue (on) / grey (off) track
 * with a white knob, and pairs the switch with a visible "An"/"Aus" state
 * word so the state is never colour-only.
 */
import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

const LiveSwitch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-sky-500 data-[state=unchecked]:bg-slate-300",
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        "pointer-events-none block h-5 w-5 rounded-full bg-white shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5",
      )}
    />
  </SwitchPrimitives.Root>
));
LiveSwitch.displayName = "LiveSwitch";

export function StateSwitch({
  checked,
  disabled,
  onCheckedChange,
  onLabel,
  offLabel,
  ariaLabel,
}: {
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (value: boolean) => void | Promise<void>;
  onLabel: string;
  offLabel: string;
  ariaLabel: string;
}) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span
        className={cn(
          "text-xs font-semibold uppercase tracking-wider",
          checked ? "text-sky-700" : "text-slate-600",
        )}
        aria-hidden
      >
        {checked ? onLabel : offLabel}
      </span>
      <LiveSwitch
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onCheckedChange={onCheckedChange}
      />
    </span>
  );
}
