import { cn } from "@/lib/utils";

export type DayType = "standard" | "holiday_home" | "holiday_trip" | "holiday_transit";

export const DAY_TYPES: ReadonlyArray<{ key: DayType; label: string; emoji: string }> = [
  { key: "standard", label: "Standard", emoji: "🏫" },
  { key: "holiday_home", label: "Ferien Zuhause", emoji: "🏖" },
  { key: "holiday_trip", label: "Ferien Reise", emoji: "🧳" },
  { key: "holiday_transit", label: "Ferien Autoreise", emoji: "🚗" },
];

export function DayTypePicker({
  value,
  onChange,
  size = "md",
  className,
  disabled,
}: {
  value: DayType;
  onChange: (next: DayType) => void;
  size?: "sm" | "md";
  className?: string;
  disabled?: boolean;
}) {
  const px = size === "sm" ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs";
  return (
    <div
      className={cn(
        "-mx-1 flex snap-x snap-mandatory items-center gap-1 overflow-x-auto px-1",
        className,
      )}
      role="radiogroup"
      aria-label="Day type"
    >
      {DAY_TYPES.map((dt) => {
        const active = dt.key === value;
        return (
          <button
            key={dt.key}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(dt.key)}
            className={cn(
              "shrink-0 snap-start rounded-full border font-medium transition-colors",
              px,
              active
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-background text-muted-foreground hover:text-foreground",
              disabled && "opacity-60",
            )}
          >
            <span aria-hidden className="mr-1">{dt.emoji}</span>
            {dt.label}
          </button>
        );
      })}
    </div>
  );
}
