/**
 * PlanHubBanner / PlanHubTile — the category surfaces of the Plan Hub, in the
 * Settings look: Brain Board card grey, a pastel icon tile in the row's own
 * hue. Pure presentation: the Hub owns navigation and data.
 */

import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { lightHueClass, type LightHue } from "@/components/ui/light-drawer";
import { cn } from "@/lib/utils";

/** Shared press physics — quiet iOS-style feedback, reduced-motion safe. */
export const PLAN_PRESS =
  "transition-[transform,background-color] duration-150 ease-out active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100";

/** Viewport centre of the pressed element — overlays grow out of it. */
export function originOf(el: Element | null): { x: number; y: number } | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
}

function HueChip({ icon: Icon, hue }: { icon: LucideIcon; hue: LightHue }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "settings-hue-chip grid h-11 w-11 shrink-0 place-items-center rounded-xl [&_svg]:h-[22px] [&_svg]:w-[22px]",
        lightHueClass(hue),
      )}
    >
      <Icon />
    </span>
  );
}

/** Full-width entry (templates, talker, Theme Store). */
export function PlanHubBanner({
  icon,
  hue = "blue",
  title,
  subtitle,
  meta,
  children,
  onClick,
  variant = "default",
  loading = false,
  className,
}: {
  icon: LucideIcon;
  hue?: LightHue;
  title: string;
  subtitle?: string;
  meta?: ReactNode;
  children?: ReactNode;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  /** "hero" = full pastel surface (Theme Store centerpiece). */
  variant?: "default" | "hero";
  loading?: boolean;
  className?: string;
}) {
  const hero = variant === "hero";
  const label = subtitle ? `${title}, ${subtitle}` : title;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "focus-ring block w-full rounded-3xl p-4 text-left",
        PLAN_PRESS,
        hero ? "bg-plan-store-surface ring-1 ring-primary/10" : "settings-card-surface",
        className,
      )}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        <HueChip icon={icon} hue={hue} />
        <span className="min-w-0 text-left">
          <span className="block truncate text-[17px] font-semibold -tracking-[0.01em] text-slate-900">
            {title}
          </span>
          {subtitle ? (
            <span
              className={cn(
                "mt-0.5 block truncate text-sm",
                hero ? "text-plan-store-muted" : "text-slate-600",
              )}
            >
              {subtitle}
            </span>
          ) : (
            <span
              className={cn(
                "mt-1 block h-3 w-24 rounded-full",
                loading ? "animate-pulse bg-slate-200" : "opacity-0",
              )}
              aria-hidden="true"
            />
          )}
        </span>
        <ChevronRight
          className={cn("h-5 w-5 shrink-0", hero ? "text-plan-store-muted" : "text-slate-500")}
          aria-hidden="true"
        />
      </div>
      {meta ? <div className="mt-3">{meta}</div> : null}
      {children}
    </button>
  );
}

/** Compact category tile (Aktivitäten, Routinen) — opens a drawer. */
export function PlanHubTile({
  icon,
  hue = "blue",
  title,
  subtitle,
  loading = false,
  onClick,
  className,
}: {
  icon: LucideIcon;
  hue?: LightHue;
  title: string;
  subtitle?: string;
  loading?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={subtitle ? `${title}, ${subtitle}` : title}
      className={cn(
        "focus-ring settings-card-surface flex w-full flex-col items-start gap-3 rounded-3xl p-4 text-left",
        PLAN_PRESS,
        className,
      )}
    >
      <HueChip icon={icon} hue={hue} />
      <span className="min-w-0 self-stretch">
        <span className="block truncate text-[17px] font-semibold -tracking-[0.01em] text-slate-900">
          {title}
        </span>
        {subtitle ? (
          <span className="mt-0.5 block truncate text-sm text-slate-600">{subtitle}</span>
        ) : (
          // Reserve the subtitle line so counts popping in never resize the tile.
          <span
            className={cn(
              "mt-1 block h-3 w-16 rounded-full",
              loading ? "animate-pulse bg-slate-200" : "opacity-0",
            )}
            aria-hidden="true"
          />
        )}
      </span>
    </button>
  );
}

/** One quiet row inside a Plan hub box (Settings look): hue chip, title, subtitle, chevron. */
export function PlanHubRow({
  icon,
  hue = "blue",
  title,
  subtitle,
  trailing,
  onClick,
  surface = "card",
  dataAttr,
}: {
  icon: LucideIcon;
  hue?: LightHue;
  title: string;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  /** "card" = on the grey hub box, "white" = inside a white drawer card. */
  surface?: "card" | "white";
  dataAttr?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-plan-row={dataAttr}
      className={cn(
        "focus-ring flex min-h-14 w-full items-center gap-3 px-1 py-2.5 text-left transition-colors",
        surface === "card" ? "hover:bg-white/50 active:bg-white/70" : "rounded-2xl px-2 hover:bg-slate-50 active:bg-slate-100",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "settings-hue-chip grid h-10 w-10 shrink-0 place-items-center rounded-xl [&_svg]:h-5 [&_svg]:w-5",
          lightHueClass(hue),
        )}
      >
        <Icon icon={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium text-slate-900">{title}</span>
        {subtitle ? <span className="mt-0.5 block truncate text-sm text-slate-600">{subtitle}</span> : null}
      </span>
      {trailing}
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
    </button>
  );
}

function Icon({ icon: Glyph }: { icon: LucideIcon }) {
  return <Glyph />;
}
