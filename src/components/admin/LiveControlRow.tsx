/**
 * LiveControlRow — the single row anatomy of the Live control box.
 *
 * One grid for every row (iOS settings-list rhythm):
 *   [28px icon] [title .......... control]
 *               [hint spanning the full width]
 *
 * The hint lives on its own line so a value pill can never squeeze it into a
 * narrow gutter. Interactive rows wrap the whole grid in a button so the tap
 * target is the entire row (>= 44px).
 *
 * Separators are NOT separate elements: every row carries its own inset top
 * hairline. That is what allows `LiveControlList` to switch to a two-column
 * grid on wide screens without stray horizontal lines.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const GRID =
  "grid w-full grid-cols-[1.75rem_1fr_auto] items-center gap-x-3 py-3.5 text-left" +
  " border-t border-white/40 first:border-t-0 lg:[&:nth-child(2)]:border-t-0";

/**
 * The grouped list around the rows. One column on phones and tablets (Apple's
 * grouped-list rhythm at a readable measure), two columns from `lg` up so the
 * box does not look lost on a desktop canvas.
 */
export function LiveControlList({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "lg:grid lg:grid-cols-2 lg:gap-x-6",
        // Vertical hairline between the two columns.
        "lg:[&>*:nth-child(odd)]:border-r lg:[&>*:nth-child(odd)]:border-white/40 lg:[&>*:nth-child(odd)]:pr-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function LiveControlRow({
  icon,
  title,
  hint,
  control,
  onClick,
  disabled,
  destructive,
  wideControl,
  className,
}: {
  /** Wide pill buttons drop below the text on phones so the title never squeezes. */
  wideControl?: boolean;
  icon: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  control?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  destructive?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <span
        className={cn(
          "col-start-1 row-start-1 flex h-7 w-7 items-center justify-center",
          destructive ? "text-red-700" : "text-sky-600",
        )}
      >
        {icon}
      </span>
      <span
        className={cn(
          "col-start-2 row-start-1 min-w-0 break-words text-sm font-semibold",
          destructive ? "text-red-700" : "text-slate-900",
        )}
      >
        {title}
      </span>
      {control ? (
        <span
          className={cn(
            "flex shrink-0 items-center",
            wideControl
              ? "col-start-2 col-span-2 row-start-3 mt-2 min-w-0 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:mt-0"
              : "col-start-3 row-start-1",
          )}
        >
          {control}
        </span>
      ) : null}
      {hint ? (
        <span className="col-start-2 col-span-2 row-start-2 mt-0.5 text-sm leading-snug text-slate-600">
          {hint}
        </span>
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          GRID,
          "min-h-11 px-1 transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 disabled:opacity-60",
          className,
        )}
      >
        {body}
      </button>
    );
  }

  return <div className={cn(GRID, "min-h-11 px-1", className)}>{body}</div>;
}
