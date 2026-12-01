/**
 * Epic UI Refactor — shared header rendered by both the Life Timeline board and
 * /admin/somatogram so switching the 3-way slider feels like a continuous SPA
 * shell.
 *
 * Exoskeleton Brain pass: the header now follows the Apple Health benchmark —
 * only the view switcher and the primary "log" action stay visible; every
 * secondary action lives behind a single polished dropdown.
 */
import type { ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  AlarmClock,
  Download,
  Eye,
  EyeOff,
  Info,
  MoreHorizontal,
  Plus,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  onOpenExport,
  syncSlot,
  interactionModeSlot,
  filterSlot,
  hideTitle = false,
  timelineTo = "/admin/timeline",
}: {
  activeView: ShellView;
  riskBand: ShellRiskBand;
  onOpenInfo: () => void;
  onOpenReminders: () => void;
  /** Only rendered on the timeline view. */
  showEmptyToggle?: { value: boolean; onToggle: () => void };
  /** Only rendered on the timeline view. */
  onCreateDay?: () => void;
  /**
   * Headless export surface (the export drawer itself). It renders no trigger;
   * the trigger lives inside the "more actions" dropdown via `onOpenExport`.
   */
  exportSlot?: ReactNode;
  /** Opens the export drawer from the dropdown. */
  onOpenExport?: () => void;
  /** Phase 1.4 — Sync indicator badge. */
  syncSlot?: ReactNode;
  /** Somatogram-only Pan/Inspect segmented toggle. */
  interactionModeSlot?: ReactNode;
  /** Brain-only filter controls, visually joined to this command bar. */
  filterSlot?: ReactNode;
  /** Hidden when a host (Brain dashboard hero) already renders the title. */
  hideTitle?: boolean;
  /**
   * Where Timeline/Calendar switching navigates. The Brain dashboard passes
   * `/admin/brain` so switching views never leaves the dashboard.
   */
  timelineTo?: "/admin/timeline" | "/admin/brain";
}) {
  const { t } = useTranslation(["history"]);
  const navigate = useNavigate();

  function handleViewSelect(v: ShellView) {
    if (v === activeView) return;
    if (v === "somatogram" && timelineTo !== "/admin/brain") {
      void navigate({ to: "/admin/somatogram" });
      return;
    }
    void navigate({
      to: timelineTo,
      // route validateSearch normalises tags/cond defaults
      search: ((prev: Record<string, unknown>) => ({
        ...prev,
        view: v,
      })) as never,
    });
  }


  const moreLabel = t("history:timeline.moreActions", {
    defaultValue: "More actions",
  });
  const infoLabel = t("history:timeline.openInfo", {
    defaultValue: "Open info & forecast",
  });

  return (
    <header className="flex flex-col gap-3 min-w-0">
      {!hideTitle && (
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="flex-1 truncate text-xl font-semibold tracking-tight sm:text-2xl">
            {t("history:timeline.title")}
          </h2>
          {syncSlot}
        </div>
      )}

      <div className={cn("grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2", hideTitle && "brain-command-row")}>
        <div className={hideTitle ? "brain-command-switcher" : undefined}>
          <ViewSwitcher active={activeView} onSelect={handleViewSelect} />
        </div>

        {interactionModeSlot ? (
          <div className="flex min-w-0 shrink items-center gap-1.5">
            {interactionModeSlot}
          </div>
        ) : null}

        {hideTitle ? <div className="brain-command-filters min-w-0">{filterSlot}</div> : null}

        <div className={cn("ml-auto flex items-center gap-2", hideTitle && "brain-command-actions")}>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={moreLabel}
              title={moreLabel}
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 glass-slate text-foreground transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                riskRing(riskBand),
              )}
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={() => onOpenInfo()} className="gap-2">
                <Info className="h-4 w-4" aria-hidden="true" />
                <span>{infoLabel}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onOpenReminders()} className="gap-2">
                <AlarmClock className="h-4 w-4" aria-hidden="true" />
                <span>{t("history:timeline.reminders")}</span>
              </DropdownMenuItem>
              {showEmptyToggle && (
                <DropdownMenuItem
                  onSelect={() => showEmptyToggle.onToggle()}
                  className="gap-2"
                >
                  {showEmptyToggle.value ? (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{t("history:timeline.showEmpty")}</span>
                </DropdownMenuItem>
              )}
              {onOpenExport && (
                <DropdownMenuItem onSelect={() => onOpenExport()} className="gap-2">
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {t("history:timeline.export.triggerLabel", {
                      defaultValue: "Export",
                    })}
                  </span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {onCreateDay && (
            <Button
              type="button"
              size="icon"
              onClick={onCreateDay}
              aria-label={t("history:timeline.createDayAria")}
              title={t("history:timeline.createDay")}
              className="h-11 w-11 shrink-0 rounded-full"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      {!hideTitle ? filterSlot : null}

      {/* Headless: the export drawer itself, opened from the dropdown. */}
      {exportSlot}
    </header>
  );
}
