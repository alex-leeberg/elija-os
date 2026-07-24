import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const CURATED_SYMBOLS = [
  "🌅", "🌞", "🌙", "⭐", "☀️", "🌈",
  "🛏️", "🛁", "🚿", "🧼", "🪥", "🦷",
  "🍳", "🥣", "🍽️", "🥪", "🍎", "🥛",
  "👕", "👖", "🧦", "👟", "🎒", "🧥",
  "🚗", "🚌", "🚲", "🏫", "📚", "✏️",
  "🧸", "🎨", "⚽", "🎮", "🧩", "🎵",
  "📱", "💊", "🩺", "🧴", "🪞", "🧻",
  "🐻", "🐶", "🐱", "💤", "❤️", "✨",
];

export function SymbolPicker({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (symbol: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const display = value || "□";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Pick symbol"
          className={cn(
            "inline-flex h-12 w-16 items-center justify-center rounded-lg border border-zinc-300 bg-white text-2xl text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-blue-700 dark:bg-blue-900 dark:text-zinc-100 dark:hover:bg-blue-800",
            className,
          )}
        >
          {display}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-[20rem] max-w-[90vw] p-3"
      >
        <div className="grid grid-cols-6 gap-1.5">
          {CURATED_SYMBOLS.map((sym) => {
            const active = sym === value;
            return (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  onChange(sym);
                  setOpen(false);
                }}
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-md text-2xl transition-colors hover:bg-zinc-100 dark:hover:bg-blue-800",
                  active && "bg-primary/10 ring-2 ring-primary",
                )}
                aria-label={`Use ${sym}`}
              >
                {sym}
              </button>
            );
          })}
        </div>
        <div className="mt-3 border-t border-border pt-3">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-foreground">
            Custom
            <Input
              type="text"
              defaultValue={value}
              maxLength={4}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== value) onChange(v);
              }}
              placeholder="Type any emoji or 1-4 chars"
              className="h-10 text-base"
            />
          </label>
        </div>
      </PopoverContent>
    </Popover>
  );
}
