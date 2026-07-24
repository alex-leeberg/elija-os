import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Apple iOS Settings-style list row.
 * Tinted square icon + title + optional trailing value/badge + chevron.
 */
export function SettingsRow({
  icon: Icon,
  iconClassName,
  title,
  subtitle,
  trailing,
  badge,
  onClick,
  disabled = false,
  noChevron = false,
}: {
  icon: LucideIcon;
  iconClassName?: string;
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  badge?: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  noChevron?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors",
        "hover:bg-accent/40 active:bg-accent/60 disabled:opacity-50 disabled:cursor-not-allowed",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary",
          iconClassName,
        )}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{title}</span>
        {subtitle ? (
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{subtitle}</span>
        ) : null}
      </span>
      {badge ? <span className="shrink-0">{badge}</span> : null}
      {trailing ? (
        <span className="shrink-0 text-sm text-muted-foreground">{trailing}</span>
      ) : null}
      {!noChevron ? (
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
      ) : null}
    </button>
  );
}
