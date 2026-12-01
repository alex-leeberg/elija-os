import { ChevronRight, type LucideIcon } from "lucide-react";

import { lightHueClass, type LightHue } from "@/components/ui/light-drawer";
import { cn } from "@/lib/utils";

/**
 * Apple iOS Settings-style list row: pastel icon tile in the row's own
 * signature hue (or an avatar), title, optional trailing value, chevron.
 * The same hue colours the drawer the row opens.
 *
 * Accessibility floors: 44px+ row, `text-base` title, visible focus ring.
 */
export function SettingsRow({
  icon: Icon,
  hue = "slate",
  avatar,
  title,
  subtitle,
  trailing,
  badge,
  onClick,
  disabled = false,
  noChevron = false,
}: {
  icon: LucideIcon;
  hue?: LightHue;
  /** Replaces the icon tile (e.g. the child's round photo). */
  avatar?: React.ReactNode;
  /** @deprecated colour comes from `hue`. */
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
        "focus-ring flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors",
        "hover:bg-white/50 active:bg-white/70 disabled:opacity-50 disabled:cursor-not-allowed",
      )}
    >
      {avatar ?? (
        <span
          aria-hidden
          className={cn(
            "settings-hue-chip inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl [&_svg]:h-5 [&_svg]:w-5",
            lightHueClass(hue),
          )}
        >
          <Icon />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium text-slate-900">{title}</span>
        {subtitle ? (
          <span className="mt-0.5 block truncate text-sm text-slate-600">{subtitle}</span>
        ) : null}
      </span>
      {badge ? <span className="shrink-0">{badge}</span> : null}
      {trailing ? <span className="shrink-0 text-base text-slate-600">{trailing}</span> : null}
      {!noChevron ? <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" aria-hidden /> : null}
    </button>
  );
}
