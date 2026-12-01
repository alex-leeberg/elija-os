/**
 * EnergyReasonPill — why this morning started where it did, as one slim pill
 * with a reason-specific icon (manual, logbook, sleep, mood, health, afterglow).
 */
import {
  BookCheck,
  BookOpen,
  CloudMoon,
  Frown,
  HeartPulse,
  Moon,
  Pointer,
  Smile,
  Sparkles,
  TrendingDown,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

const REASON_ICON: Record<string, LucideIcon> = {
  manual: Pointer,
  manual_override: Pointer,
  logbook: BookOpen,
  logbook_neutral: BookCheck,
  logbook_health: HeartPulse,
  health: HeartPulse,
  health_lowered: HeartPulse,
  health_confirmed: HeartPulse,
  sleep_poor: CloudMoon,
  sleep_mixed: Moon,
  sleep_great: Sparkles,
  mood_low: Frown,
  mood_good: Smile,
  burnout_trend: TrendingDown,
  afterglow_carry: Waves,
};

export function EnergyReasonPill({ reason, className }: { reason: string; className?: string }) {
  const { t } = useTranslation(["planner"]);
  const label = t(`planner:energy.reasons.${reason}`, { defaultValue: "" });
  if (!label) return null;
  const Icon = REASON_ICON[reason] ?? BookOpen;
  return (
    <p
      className={cn(
        "inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-foreground/10 py-1.5 pl-1.5 pr-3.5 text-base text-foreground",
        className,
      )}
    >
      <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-foreground/15">
        <Icon className="h-4 w-4 text-foreground" />
      </span>
      <span className="min-w-0">{label}</span>
    </p>
  );
}
