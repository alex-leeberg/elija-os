/**
 * Epic UI Refactor — shared header rendered by both /admin/timeline and
 * /admin/somatogram so switching the 3-way slider feels like a continuous SPA
 * shell. The page title, info-glow disc, and primary action row stay identical.
 */
import type { ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AlarmClock, Eye, EyeOff, Info, Plus } from "lucide-react";

import { cn } from "@/lib/utils";
import { ViewSwitcher, type ShellView } from "./ViewSwitcher";

export type ShellRiskBand = "low" | "moderate" | "elevated" | "high" | null;

function riskRing(band: ShellRiskBand): string {
  switch (band) {
    case "high":
      return "border-destructive shadow-[0_0_14px_-2px_rgba(220,38,38,0.65)]";
    case "elevated":
      return "border-orange-500 shadow-[0_0_12px_-2px_rgba(249,115,22,0.55)]";
    case "moderate":
      return "border-amber-400 shadow-[0_0_10px_-2px_rgba(245,158,11,0.45)]";
    default:
      return "border-border";
  }
}

export function TimelineShellHeader({
  activeView,
  riskBand,
  onOpenInfo,
  onOpenReminders,
  showEmptyToggle,
  onCreateDay,
  exportSlot,
  syncSlot,
  interactionModeSlot,
}: {
  activeView: ShellView;
  riskBand: ShellRiskBand;
  onOpenInfo: () => void;
  onOpenReminders: () => void;
  /** Only rendered on /admin/timeline. */
  showEmptyToggle?: { value: boolean; onToggle: () => void };
  /** Only rendered on /admin/timeline. */
  onCreateDay?: () => void;
  /** Pre-rendered export menu (timeline only — needs day data). */
  exportSlot?: ReactNode;
  /** Phase 1.4 — Sync indicator badge (rendered inline with the H1). */
  syncSlot?: ReactNode;
  /** Somatogram-only Pan/Inspect segmented toggle. Rendered inline with the
   *  Info / Sync icons so the toggle doesn't consume any vertical space in
   *  the chart body (PO mandate). */
  interactionModeSlot?: ReactNode;
}) {

  const { t } = useTranslation(["history"]);
  const navigate = useNavigate();

  function handleViewSelect(v: ShellView) {
    if (v === activeView) return;
    if (v === "somatogram") {
      void navigate({ to: "/admin/somatogram" });
      return;
    }
    void navigate({
      to: "/admin/timeline",
      // route validateSearch normalises tags/cond defaults
      search: { view: v } as never,
    });
  }

  const infoLabel = t("history:timeline.openInfo", {
    defaultValue: "Open info & forecast",
  });

  return (
    <header className="flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        <h2 className="flex-1 truncate text-xl font-semibold tracking-tight sm:text-2xl">
          {t("history:timeline.title")}
        </h2>
        <button
          type="button"
          onClick={onOpenInfo}
          aria-label={infoLabel}
          title={infoLabel}
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-card text-foreground transition-all hover:bg-muted/40",
            riskRing(riskBand),
          )}
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </button>
        {syncSlot}
      </div>

      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <ViewSwitcher active={activeView} onSelect={handleViewSelect} />

        {interactionModeSlot ? (
          <div className="flex min-w-0 shrink items-center gap-1.5">
            {interactionModeSlot}
          </div>
        ) : null}



        <IconActionButton
          onClick={onOpenReminders}
          label={t("history:timeline.reminders")}
          ariaLabel={t("history:timeline.openReminders")}
        >
          <AlarmClock className="h-4 w-4" aria-hidden="true" />
        </IconActionButton>

        {showEmptyToggle && (
          <IconActionButton
            onClick={showEmptyToggle.onToggle}
            label={t("history:timeline.showEmpty")}
            ariaLabel={t("history:timeline.showEmpty")}
            pressed={showEmptyToggle.value}
          >
            {showEmptyToggle.value ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            )}
          </IconActionButton>
        )}

        {exportSlot}

        {onCreateDay && (
          <IconActionButton
            onClick={onCreateDay}
            label={t("history:timeline.createDay")}
            ariaLabel={t("history:timeline.createDayAria")}
            primary
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </IconActionButton>
        )}
      </div>
    </header>
  );
}

function IconActionButton({
  onClick,
  label,
  ariaLabel,
  children,
  pressed = false,
  primary = false,
}: {
  onClick: () => void;
  label: string;
  ariaLabel?: string;
  children: ReactNode;
  pressed?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      aria-pressed={pressed || undefined}
      title={label}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full border transition-colors",
        primary
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : pressed
            ? "border-foreground bg-foreground text-background"
            : "border-border bg-card text-foreground hover:bg-muted/40",
      )}
    >
      {children}
    </button>
  );
}
