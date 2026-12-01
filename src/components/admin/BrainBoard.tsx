/**
 * Brain Board — horizontal Trello-style overview of every cognitive module
 * delegated to the Agentic Heart. Mobile carousel mirrors the Daily View
 * (snap-x snap-mandatory + IntersectionObserver dot indicator); desktop
 * collapses to four flex columns side-by-side.
 *
 * Master-Detail paradigm:
 *   - Summary card (board view): uniform min-h-[96px], icon + title + colored
 *     StatusPill + Switch (super-admin only) + graphical CostPill.
 *   - Detail Drawer (Vaul, bottom): clicking the card opens a drawer with
 *     EN/DE delegation copy, telemetry, error log, and "Copy Fix-It Prompt".
 *
 * RBAC: Super-Admin (family creator) sees toggles, cost chips, Master Pause.
 * Everyone else: read-only status + delegation copy.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Archive,
  BellRing,
  BookOpenCheck,
  Brain,
  CalendarHeart,
  Check,
  Clock,
  Cog,
  Copy,
  Database,
  ExternalLink,
  GraduationCap,
  HandHeart,
  HardDriveDownload,
  HeartPulse,
  ListChecks,
  Loader2,
  Map,
  MessageCircleHeart,
  MessagesSquare,
  Moon,
  Radar,
  RefreshCw,
  ScanText,
  Search,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Siren,
  Star,
  Sunrise,
  Telescope,
  UserCheck,
  Users,
  WifiOff,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import {
  DrawerNestedRoot,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Switch } from "@/components/ui/switch";

import { AsyncButton } from "@/components/ui/async-button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  getBrainBoardStateFn,
  setModuleEnabledFn,
  type BrainBoardModule,
  type BrainBoardState,
  type MemorySyncStateRow,
} from "@/server/brainBoard.functions";
import { cn } from "@/lib/utils";
import { MODULE_MONTHLY_FISH, budgetCentsToFish } from "@elija-os/core/pricing/fishRates";

import { IconChip } from "@/components/ui/icon-chip";
import { PremiumTag } from "@/components/wallet/PremiumTag";
import { PlanningConfigCard } from "@/components/admin/PlanningConfigCard";
import { Button } from "@/components/ui/button";
import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";

import { brainColumnTone } from "@/lib/brain/columnTone";
import { isVisibleActiveAgent } from "@/lib/brain/brainOverview";
import { BRAIN_COLUMN_ORDER, brainRegionToColumn, type BrainColumnKey } from "@/lib/brain/brainTaxonomy";
import {
  formatBerlinDateTime,
  localizedAgentCopy,
  runStatusDescriptor,
  scheduleDescriptor,
  nextRunAt,
  relativeSince,
} from "@/lib/brain/brainBoardPresentation";
import { LightCloseButton } from "@/components/ui/light-close-button";
import { TemplateAutoUpdateBrainCard } from "@/components/admin/templateAutoUpdate/TemplateAutoUpdateBrainCard";
import { TemplateLearningBrainCard } from "@/components/admin/templateLearning/TemplateLearningBrainCard";

type ColumnKey = BrainColumnKey;

const COLUMN_META: Record<ColumnKey, { titleKey: string; icon: LucideIcon }> = {
  executive: { titleKey: "brainboard:columns.executive", icon: Brain },
  interaction: { titleKey: "brainboard:columns.interaction", icon: MessagesSquare },
  memory: { titleKey: "brainboard:columns.memory", icon: Database },
  infra: { titleKey: "brainboard:columns.infra", icon: Shield },
};

/**
 * Thematic Lucide icon per cognitive module. The dual-icon layout pairs
 * this primary icon (rendered in a tinted tile) with a tiny AI/Cog pill
 * showing execution type.
 */
const ICONS_BY_SLUG: Record<string, LucideIcon> = {
  adaptive_replanning: Shuffle,
  brain_rule_learner: GraduationCap,
  counterfactual_review: BookOpenCheck,
  custom_reminders: BellRing,
  day_rollover: Sunrise,
  direct_kid_ui: HandHeart,
  executive_scaffolding: ListChecks,
  holiday_sync: CalendarHeart,
  kid_ui_nudges_dispatch: HandHeart,
  linguistic_mirror: MessageCircleHeart,
  proactive_planning_horizon: Telescope,
  proactive_planning_prep: Map,
  special_interest_infusion: Star,
  sleep_circadian_guardian: Moon,
  health_monitoring: HeartPulse,
  health_monitoring_active: HeartPulse,
  health_monitoring_hr: HeartPulse,
  health_monitoring_sleep: Moon,
  health_monitoring_spo2: HeartPulse,
  sensory_protection: ShieldCheck,
  daily_data_harvesting: Database,
  drive_inbox_ocr: ScanText,
  memory_consolidation: Archive,
  memory_fetching: Search,
  social_graph_memory: Users,
  offline_snapshot_freshness: WifiOff,
  agent_rca: Wrench,
  backup_db: HardDriveDownload,
  backup_storage: HardDriveDownload,
  backup_db_freshness: ShieldAlert,
  escalation_dispatch: Siren,
  real_world_escalation: Siren,
  trusted_human_failover: UserCheck,
  watchdog: Radar,
  watchdog_canary_sql: Radar,
  missed_pulse_escalation: AlertTriangle,
  stale_metric_nudges: Clock,
  planning_config: Settings2,
};

export function brainAgentIcon(slug: string, isLlm: boolean): LucideIcon {
  return ICONS_BY_SLUG[slug] ?? (isLlm ? Brain : Cog);
}

const COLUMN_ORDER: readonly ColumnKey[] = BRAIN_COLUMN_ORDER;

/* Pause timer options now live in MasterPauseDrawer (Settings hub). */

type ModuleStatus = "active" | "off" | "overBudget" | "failed" | "idle";

function moduleStatus(module: BrainBoardModule): ModuleStatus {
  if (module.pausedByBudget) return "overBudget";
  if (!module.enabled) return "off";
  if (module.lastStatus === "failed") return "failed";
  if (module.lastStatus === "success" || module.lastStatus === "running") return "active";
  return "idle";
}

function StatusPill({ status }: { status: ModuleStatus }) {
  const { t } = useTranslation();
  const styles: Record<ModuleStatus, string> = {
    active: "bg-emerald-500/15 text-emerald-700",
    off: "bg-destructive/15 text-destructive",
    overBudget: "bg-amber-500/15 text-amber-700",
    failed: "bg-destructive/15 text-destructive",
    idle: "bg-muted text-muted-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-semibold",
        styles[status],
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "active"
            ? "bg-emerald-500"
            : status === "overBudget"
              ? "bg-amber-500"
              : status === "off" || status === "failed"
                ? "bg-destructive"
                : "bg-muted-foreground/60",
        )}
        aria-hidden
      />
      {t(`brainboard:status.${status}`)}
    </span>
  );
}

/* CostPill removed: `estimated_monthly_cost_eur` was a guess that
   contradicted the fixed 20 🐟/month price the wallet actually charges.
   Premium modules now carry exactly one price tag — <ExecTypePill>. */

function useAgentCopy(module: BrainBoardModule) {
  const { t, i18n } = useTranslation();
  return localizedAgentCopy(module, i18n.language, {
    title: t("brainboard:card.fallbackTitle"),
    llm: t("brainboard:card.defaultCopyLlm"),
    deterministic: t("brainboard:card.defaultCopyDeterministic"),
  });
}

/* -------------------------------------------------------------------------- */
/*  Summary card — uniform height, no description text                        */
/* -------------------------------------------------------------------------- */
function ExecTypePill({ isLlm, selected = false }: { isLlm: boolean; selected?: boolean }) {
  const { t } = useTranslation();
  // Premium AI speaks sky blue through the shared <PremiumTag>; free,
  // rule-based modules stay neutral slate.
  if (isLlm) {
    return (
      <PremiumTag
        label={t("brainboard:card.execAi")}
        priceFish={MODULE_MONTHLY_FISH}
        priceSuffix={t("brainboard:card.perMonth")}
        className={cn("px-1.5 py-0.5", selected && "agent-board-selected-pill")}
      />
    );
  }

  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full bg-slate-500/10 px-1.5 py-0.5 text-sm font-medium text-slate-600", selected && "agent-board-selected-pill")}
      aria-label={t("brainboard:card.execRule")}
    >
      <Cog className="h-2.5 w-2.5" aria-hidden />
      {t("brainboard:card.execRule")}
    </span>
  );
}

function SummaryCard({
  module,
  isSuperAdmin,
  onToggle,
  onOpenDetail,
  toneClass = "glass-slate",
  transitioning = false,
  selected = false,
  chipTone = "slate",
}: {
  module: BrainBoardModule;
  isSuperAdmin: boolean;
  onToggle: (slug: string, next: boolean) => Promise<void>;
  onOpenDetail: () => void;
  /** Cognitive tint inherited from the swimlane. */
  toneClass?: string;
  transitioning?: boolean;
  selected?: boolean;
  chipTone?: "blue" | "green" | "violet" | "amber" | "slate";
}) {
  const { t } = useTranslation();
  const copy = useAgentCopy(module);
  const Icon = brainAgentIcon(module.slug, module.isLlm);
  const status = moduleStatus(module);
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onOpenDetail}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail();
        }
      }}
      className={cn(
        "agent-board-module flex min-h-[112px] cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-3 text-left shadow-sm transition-[transform,box-shadow,background-color] hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transform-none",
        toneClass,
        module.pausedByBudget && "border-amber-500/40",
        !module.enabled && "opacity-60",
        selected && "agent-board-module-selected",
      )}
      aria-label={copy.title}
      data-agent-detail-source={transitioning ? "true" : "false"}
      data-agent-selected={selected ? "true" : "false"}
      aria-current={selected ? "true" : undefined}
    >
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2">
        <IconChip size="md" tone={chipTone} className="agent-board-module-icon">
          <Icon className="h-5 w-5" aria-hidden />
        </IconChip>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold leading-tight">{copy.title}</h3>
          <div className="mt-1">
            <ExecTypePill isLlm={module.isLlm} selected={selected} />
          </div>
        </div>
        {isSuperAdmin && (
          <span onClick={(e) => e.stopPropagation()}>
            <Switch
              checked={module.enabled}
              onCheckedChange={(v) => void onToggle(module.slug, Boolean(v))}
              aria-label={t("brainboard:card.toggleAria", { name: copy.title })}
            />
          </span>
        )}
      </header>
      <footer className="flex flex-wrap items-center gap-1.5">
        <StatusPill status={status} />
        {module.isLlm ? (
          <img src={STATIC_BRAND_LOGO_URL} alt="" className="ml-auto h-6 w-6 rounded-lg object-cover" aria-hidden />
        ) : null}
      </footer>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/*  Vector memory summary — same Summary shape, opens its own detail drawer   */
/* -------------------------------------------------------------------------- */
function VectorSummaryCard({
  module,
  isSuperAdmin,
  onToggle,
  onOpenDetail,
  toneClass = "glass-slate",
  transitioning = false,
  selected = false,
}: {
  module: BrainBoardModule | undefined;
  isSuperAdmin: boolean;
  onToggle: (slug: string, next: boolean) => Promise<void>;
  onOpenDetail: () => void;
  /** Cognitive tint inherited from the swimlane. */
  toneClass?: string;
  transitioning?: boolean;
  selected?: boolean;
}) {
  const { t } = useTranslation();
  const enabled = module?.enabled ?? false;
  const status: ModuleStatus = !module
    ? "idle"
    : !enabled
      ? "off"
      : module.lastStatus === "failed"
        ? "failed"
        : module.lastStatus === "success" || module.lastStatus === "running"
          ? "active"
          : "idle";
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onOpenDetail}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail();
        }
      }}
      className={cn(
        "agent-board-module flex min-h-[112px] cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-3 text-left shadow-sm transition-[transform,box-shadow,background-color] hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transform-none",
        toneClass,
        selected && "agent-board-module-selected",
      )}
      aria-label={t("brainboard:vector.title")}
      data-agent-detail-source={transitioning ? "true" : "false"}
      data-agent-selected={selected ? "true" : "false"}
      aria-current={selected ? "true" : undefined}
    >
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2">
        <IconChip size="md" tone="violet" className="agent-board-module-icon">
          <Database className="h-4 w-4" aria-hidden />
        </IconChip>
        <h3 className="min-w-0 truncate text-sm font-semibold leading-tight">
          {t("brainboard:vector.title")}
        </h3>
        {isSuperAdmin && module && (
          <span onClick={(e) => e.stopPropagation()}>
            <Switch
              checked={enabled}
              onCheckedChange={(v) => void onToggle(module.slug, Boolean(v))}
              aria-label={t("brainboard:vector.title")}
            />
          </span>
        )}
      </header>
      <footer className="flex flex-wrap items-center gap-1.5">
        <StatusPill status={status} />
      </footer>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/*  Detail Drawer — variable-length content lives here, never on the board    */
/* -------------------------------------------------------------------------- */
function buildFixItPrompt(module: BrainBoardModule): string {
  const lines = [
    `Fix the cognitive module \`${module.slug}\` (${module.title}).`,
    module.brainRegion ? `Brain region: ${module.brainRegion}.` : "",
    module.ownerRoute ? `Owner route: ${module.ownerRoute}.` : "",
    module.scheduleCron ? `Cron: ${module.scheduleCron}.` : "",
    module.lastStatus ? `Last status: ${module.lastStatus}.` : "",
    module.lastError ? `Last error:\n${module.lastError}` : "",
    "",
    "Diagnose root cause, then propose a minimal fix. Do not change scope.",
  ];
  return lines.filter(Boolean).join("\n");
}

function HealthRow({ icon: RowIcon, label, value, sub }: { icon: LucideIcon; label: string; value: string; sub?: string | null }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <span className="flex min-w-0 items-center gap-3 text-slate-700">
        <span className="agent-detail-row-icon"><RowIcon className="h-4 w-4" aria-hidden /></span>
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-semibold tabular-nums text-slate-900">{value}</span>
        {sub ? <span className="block text-sm tabular-nums text-slate-700">{sub}</span> : null}
      </span>
    </li>
  );
}

function ModuleDetailDrawer({
  open,
  onOpenChange,
  module,
  isSuperAdmin,
  isFounder,
  onToggle,
  memorySync,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  module: BrainBoardModule | null;
  isSuperAdmin: boolean;
  isFounder: boolean;
  onToggle: (slug: string, next: boolean) => Promise<void>;
  memorySync?: MemorySyncStateRow[];
}) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState(false);

  if (!module) return null;
  const selectedModule = module;
  const Icon = brainAgentIcon(module.slug, module.isLlm);
  const status = moduleStatus(module);
  const detailColumn = brainRegionToColumn(module.brainRegion);
  const detailTone = brainColumnTone(detailColumn);
  const copy = localizedAgentCopy(module, i18n.language, {
    title: t("brainboard:card.fallbackTitle"),
    llm: t("brainboard:card.defaultCopyLlm"),
    deterministic: t("brainboard:card.defaultCopyDeterministic"),
  });
  const runStatus = runStatusDescriptor(module.lastStatus);
  const schedule = scheduleDescriptor(module.scheduleCron);
  const isVector = module.slug === "memory_consolidation";
  const totalEmbedded = (memorySync ?? []).reduce((s, r) => s + r.rowsEmbeddedTotal, 0);
  const totalSkipped = (memorySync ?? []).reduce((s, r) => s + r.rowsSkippedTotal, 0);
  const latestVectorRun = (memorySync ?? []).reduce<string | null>((latest, r) => {
    if (!r.lastRunAt) return latest;
    return !latest || r.lastRunAt > latest ? r.lastRunAt : latest;
  }, null);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildFixItPrompt(selectedModule));
      setCopied(true);
      toast.success(t("brainboard:detail.copied"));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("brainboard:detail.copyFailed"));
    }
  }

  const nextRun = module.enabled ? nextRunAt(module.scheduleCron) : null;
  const since = relativeSince(module.lastRunAt, i18n.language);
  const statusKind = (module.lastStatus ?? "").toLowerCase();
  const StatusIcon = !module.lastStatus ? Clock : /fail|error|timeout/.test(statusKind) ? AlertTriangle : Check;
  const severityLevel = module.severityOnFail === "critical" ? 3 : module.severityOnFail === "medium" ? 2 : 1;
  const budgetPct = module.monthlyBudgetCents > 0 ? Math.min(100, Math.round((module.spentCentsCurrentMonth / module.monthlyBudgetCents) * 100)) : 0;

  return (
    <DrawerNestedRoot open={open} onOpenChange={onOpenChange}>
      <DrawerContent className={cn("agent-detail-drawer max-h-[92vh] border-transparent", detailTone.trace)}>
        <div className="absolute right-4 top-6 z-10 sm:right-6">
          <LightCloseButton label={t("common:close", { defaultValue: "Schließen" })} onClick={() => onOpenChange(false)} />
        </div>
        <DrawerHeader className="agent-detail-hero mx-auto w-full max-w-3xl pr-16 text-left sm:pr-20">
          <div className="flex min-w-0 items-start gap-3">
            <IconChip size="lg" tone={detailTone.chip} className="agent-detail-icon shrink-0">
              <Icon className="h-7 w-7" aria-hidden />
              {module.isLlm ? <img src={STATIC_BRAND_LOGO_URL} alt="" className="agent-detail-brand" aria-hidden /> : null}
            </IconChip>
            <div className="min-w-0 flex-1">
              <DrawerTitle className="text-xl font-bold text-slate-900">{copy.title}</DrawerTitle>
              <DrawerDescription className="mt-1 flex flex-wrap items-center gap-1.5">
                <StatusPill status={status} />
                <ExecTypePill isLlm={module.isLlm} />
              </DrawerDescription>
            </div>
          </div>
        </DrawerHeader>

        <div className="mx-auto w-full max-w-3xl space-y-4 overflow-y-auto px-4 pt-6 text-base sm:px-6" style={{ paddingBottom: "calc(2rem + env(safe-area-inset-bottom))" }}>
          <section className="agent-detail-card">
            <p className="agent-detail-eyebrow">{t("brainboard:detail.delegation")}</p>
            <h3 className="mt-3 text-2xl font-bold leading-snug text-slate-900">{copy.responsibility}</h3>
            {copy.description ? <p className="mt-3 text-lg leading-relaxed text-slate-700">{copy.description}</p> : null}
          </section>

          <section className="agent-detail-card">
            <p className="agent-detail-eyebrow">{t("brainboard:detail.activity")}</p>
            <ul className="mt-3 divide-y divide-slate-200">
              <HealthRow icon={Clock} label={t("brainboard:detail.lastRun")} value={since ? t("brainboard:detail.ago", { value: since }) : t("brainboard:detail.notYet")} sub={formatBerlinDateTime(module.lastRunAt, i18n.language)} />
              <HealthRow icon={StatusIcon} label={t("brainboard:detail.lastStatus")} value={t(runStatus.key, runStatus.values)} />
              <HealthRow icon={CalendarHeart} label={t("brainboard:detail.schedule")} value={t(schedule.key, schedule.values)} />
              {nextRun ? <HealthRow icon={Sunrise} label={t("brainboard:detail.nextRun")} value={formatBerlinDateTime(nextRun.toISOString(), i18n.language) ?? ""} /> : null}
            </ul>
          </section>

          <section className="agent-detail-card">
            <p className="agent-detail-eyebrow">{t("brainboard:detail.howTitle")}</p>
            <h3 className="mt-3 text-2xl font-bold text-slate-900">{module.isLlm ? t("brainboard:detail.modeAi") : t("brainboard:detail.modeRules")}</h3>
            <p className="mt-2 text-lg leading-relaxed text-slate-700">{module.isLlm ? t("brainboard:detail.modeAiHelp") : t("brainboard:detail.modeRulesHelp")}</p>
            <ul className="mt-4 divide-y divide-slate-200">
              <li className="flex items-center justify-between gap-3 py-3">
                <span className="flex items-center gap-3 text-slate-700"><span className="agent-detail-row-icon"><ShieldAlert className="h-4 w-4" aria-hidden /></span>{t("brainboard:detail.severity")}</span>
                <span className="flex items-center gap-2 font-semibold text-slate-900">
                  <span className="flex gap-1" aria-hidden>{[1, 2, 3].map((n) => <span key={n} className={cn("h-2.5 w-5 rounded-full", n <= severityLevel ? "agent-detail-bar-on" : "bg-slate-200")} />)}</span>
                  {t(`brainboard:detail.severity_${module.severityOnFail}`)}
                </span>
              </li>
              <HealthRow icon={ListChecks} label={t("brainboard:detail.kind")} value={t(`brainboard:detail.kind_${module.category}`)} />
            </ul>
          </section>

          {isSuperAdmin && module.isLlm && module.monthlyBudgetCents > 0 ? (
            <section className="agent-detail-card">
              <p className="agent-detail-eyebrow">{t("brainboard:detail.budgetTitle")}</p>
              <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                {budgetCentsToFish(module.spentCentsCurrentMonth)} / {budgetCentsToFish(module.monthlyBudgetCents)} 🐟
              </p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={budgetPct} aria-valuemin={0} aria-valuemax={100}>
                <div className="agent-detail-bar-on h-full rounded-full" style={{ width: `${budgetPct}%` }} />
              </div>
              {module.estimatedMonthlyCostEur > 0 ? (
                <p className="mt-3 text-base text-slate-700">{t("brainboard:detail.budgetEstimate")}: {module.estimatedMonthlyCostEur.toLocaleString(i18n.language, { style: "currency", currency: "EUR" })}</p>
              ) : null}
              {module.pausedByBudget ? <p className="mt-2 text-base font-semibold text-destructive">{t("brainboard:detail.budgetPaused")}</p> : null}
            </section>
          ) : null}

          {isVector ? (
            <section className="agent-detail-card">
              <p className="agent-detail-eyebrow">{t("brainboard:detail.memoryTitle")}</p>
              <ul className="mt-3 divide-y divide-slate-200">
                <HealthRow icon={Clock} label={t("brainboard:vector.lastRun")} value={formatBerlinDateTime(latestVectorRun, i18n.language) ?? t("brainboard:detail.notYet")} />
                <HealthRow icon={Database} label={t("brainboard:vector.embedded")} value={totalEmbedded.toLocaleString()} />
                <HealthRow icon={Archive} label={t("brainboard:vector.skipped")} value={totalSkipped.toLocaleString()} />
              </ul>
            </section>
          ) : null}

          {isFounder && module.lastError ? (
            <section className="agent-detail-card">
              <p className="agent-detail-eyebrow text-destructive">{t("brainboard:detail.errorLog")}</p>
              <pre className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl bg-destructive/5 p-3 text-sm text-destructive">
                {module.lastError}
              </pre>
            </section>
          ) : null}
        {(isFounder || isSuperAdmin) ? (
        <DrawerFooter className="mt-0 gap-2 p-0">
          {isFounder && (
            <div className="flex flex-wrap gap-2">
              <AsyncButton variant="secondary" className="flex-1" onClick={handleCopy}>
                {copied ? (
                  <Check className="mr-2 h-4 w-4" aria-hidden />
                ) : (
                  <Copy className="mr-2 h-4 w-4" aria-hidden />
                )}
                {t("brainboard:detail.copyDiagnostics")}
              </AsyncButton>
              {module.ownerRoute ? (
                <AsyncButton
                  variant="ghost"
                  className="flex-1"
                  onClick={async () => {
                    if (module.ownerRoute) window.open(module.ownerRoute, "_blank", "noopener");
                  }}
                >
                  <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
                  {t("brainboard:detail.openDiagnostics")}
                </AsyncButton>
              ) : null}
            </div>
          )}
          {isSuperAdmin && (
            <div className="flex items-center justify-between agent-detail-card flex items-center justify-between !py-3 px-5">
              <span className="text-sm font-medium text-muted-foreground">
                {t("brainboard:detail.enabled")}
              </span>
              <Switch
                checked={module.enabled}
                onCheckedChange={(v) => void onToggle(module.slug, Boolean(v))}
                aria-label={copy.title}
              />
            </div>
          )}
        </DrawerFooter>
        ) : null}
        </div>
      </DrawerContent>
    </DrawerNestedRoot>
  );
}

/* Master-Pause UI now lives in src/components/admin/settings/MasterPauseDrawer.tsx
 * — opened from the Settings hub, never from inside the Brain Board. */

/* -------------------------------------------------------------------------- */
/*  Brain Board root                                                          */
/* -------------------------------------------------------------------------- */
export function BrainBoard({
  initialModuleSlug = null,
  onActiveCountChange,
}: {
  initialModuleSlug?: string | null;
  onActiveCountChange?: (count: number) => void;
}) {
  const { t } = useTranslation();
  const { familyId } = useAdminFamilyId();
  const getState = useServerFn(getBrainBoardStateFn);
  const setEnabled = useServerFn(setModuleEnabledFn);

  const [state, setState] = useState<BrainBoardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailSlug, setDetailSlug] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialModuleSlug);
  const [detailTransitionSlug, setDetailTransitionSlug] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  // Carousel snap + dot indicator (verbatim from admin.timeline.tsx)
  const trackRef = useRef<HTMLDivElement | null>(null);
  const colRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeColIndex, setActiveColIndex] = useState(0);

  async function load() {
    setLoading(true);
    setLoadError(false);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const s = await getState({ data: { accessToken } });
      setState(s);
    } catch (err) {
      setLoadError(true);
      toast.error(t("brainboard:header.loadFailed"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!familyId) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familyId]);

  useEffect(() => {
    onActiveCountChange?.(state?.modules.filter(isVisibleActiveAgent).length ?? 0);
  }, [onActiveCountChange, state]);

  useEffect(() => {
    if (!state || !initialModuleSlug) return;
    if (state.modules.some((module) => module.slug === initialModuleSlug)) {
      setSelectedSlug(initialModuleSlug);
      setDetailSlug(initialModuleSlug);
    }
  }, [initialModuleSlug, state]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const idx = colRefs.current.findIndex((el) => el === e.target);
            if (idx >= 0) setActiveColIndex(idx);
          }
        }
      },
      { root: track, threshold: 0.55 },
    );
    colRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [state]);

  const grouped = useMemo(() => {
    const map: Record<ColumnKey, BrainBoardModule[]> = {
      executive: [],
      interaction: [],
      memory: [],
      infra: [],
    };
    if (!state) return map;
    for (const m of state.modules) {
      if (m.category === "roadmap" || m.slug === "memory_consolidation") continue;
      map[brainRegionToColumn(m.brainRegion)].push(m);
    }
    // Sort: enabled first, then disabled. Stable secondary order: title.
    for (const k of COLUMN_ORDER) {
      map[k].sort((a, b) => {
        if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
        return a.title.localeCompare(b.title);
      });
    }
    return map;
  }, [state]);

  async function handleToggle(slug: string, next: boolean) {
    if (!state?.isSuperAdmin) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      await setEnabled({ data: { accessToken, slug, enabled: next } });
      toast.success(t("brainboard:toast.saved"));
      await load();
    } catch (err) {
      console.error("[brainboard] agent toggle failed", err);
      toast.error(t("brainboard:toast.saveFailed"));
    }
  }

  function openDetail(slug: string) {
    setSelectedSlug(slug);
    const transitionDocument = document as Document & {
      startViewTransition?: (update: () => void) => { finished: Promise<void> };
    };
    if (!transitionDocument.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDetailSlug(slug);
      return;
    }
    setDetailTransitionSlug(slug);
    window.requestAnimationFrame(() => {
      const transition = transitionDocument.startViewTransition?.(() => setDetailSlug(slug));
      if (!transition) {
        setDetailSlug(slug);
        setDetailTransitionSlug(null);
        return;
      }
      void transition.finished.finally(() => setDetailTransitionSlug(null));
    });
  }

  if (loading && !state) {
    return <BrainBoardSkeleton />;
  }
  if (!state) {
    return (
      <div className="agent-board-state mx-auto mt-12 flex max-w-md flex-col items-center gap-4 rounded-2xl p-6 text-center">
        <img src={STATIC_BRAND_LOGO_URL} alt="" className="h-14 w-14 rounded-2xl object-cover" aria-hidden />
        <p className="text-base font-semibold text-brain-wallet-foreground">{t("brainboard:header.loadFailed")}</p>
        <Button type="button" variant="secondary" className="h-11 rounded-full" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" aria-hidden />
          {t("common:retry")}
        </Button>
      </div>
    );
  }

  const memoryModule = state.modules.find((m) => m.slug === "memory_consolidation");
  const activeModule =
    detailSlug != null ? (state.modules.find((m) => m.slug === detailSlug) ?? null) : null;

  return (
    <div className="agent-board-workspace flex h-full flex-col gap-3" aria-busy={loading} data-load-error={loadError ? "true" : "false"}>
      {/* Header removed — Master Pause and cost summary now live on the Settings hub. */}
      {/* Public demo only: the brain reads real, so state it is synthetic. */}

      {/* Carousel track — mobile snap + desktop side-by-side */}
      <div
        ref={trackRef}
        className={cn(
          "flex min-h-0 flex-1 gap-3 overflow-x-auto pb-3",
          "snap-x snap-mandatory scroll-px-3",
          "lg:snap-none lg:overflow-x-hidden",
        )}
        style={{ scrollbarWidth: "thin" }}
      >
        {COLUMN_ORDER.map((key, idx) => {
          const meta = COLUMN_META[key];
          const ColumnIcon = meta.icon;
          const tone = brainColumnTone(key);
          return (
            <section
              key={key}
              ref={(el) => {
                colRefs.current[idx] = el;
              }}
              className={cn(
                "flex h-full min-h-0 shrink-0 snap-start flex-col gap-3 rounded-2xl border p-3 shadow-sm",
                tone.panel,
                "w-[88vw]",
                "lg:w-auto lg:flex-1 lg:basis-0 lg:min-w-0",
              )}
            >
              <header className="flex min-h-11 shrink-0 items-center gap-2">
                <IconChip size="md" tone={tone.chip} className="agent-board-column-icon">
                  <ColumnIcon aria-hidden />
                </IconChip>
                <h3 className="min-w-0 text-base font-semibold leading-tight text-brain-wallet-foreground">
                  {t(meta.titleKey)}
                </h3>
              </header>
              {/* Cards keep their natural height; the lane scrolls instead of
                  squeezing a long card under its neighbour. */}
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pr-1 [&>*]:shrink-0">
                {key === "executive" && <TemplateLearningBrainCard toneClass={tone.card} />}
                {key === "executive" && <TemplateAutoUpdateBrainCard toneClass={tone.card} />}
                {key === "memory" && (
                  <VectorSummaryCard
                    module={memoryModule}
                    isSuperAdmin={state.isSuperAdmin}
                    onToggle={handleToggle}
                    onOpenDetail={() => {
                      if (memoryModule) openDetail(memoryModule.slug);
                    }}
                    toneClass={tone.card}
                    transitioning={memoryModule?.slug === detailTransitionSlug}
                     selected={memoryModule?.slug === selectedSlug}
                  />
                )}
                {key === "infra" && state.isSuperAdmin && <PlanningConfigCard className={tone.card} iconTone={tone.chip} />}
                {grouped[key].map((m) => (
                  <SummaryCard
                    key={m.slug}
                    module={m}
                    isSuperAdmin={state.isSuperAdmin}
                    onToggle={handleToggle}
                    onOpenDetail={() => openDetail(m.slug)}
                    toneClass={tone.card}
                    transitioning={m.slug === detailTransitionSlug}
                    selected={m.slug === selectedSlug}
                    chipTone={tone.chip}
                  />
                ))}
                {grouped[key].length === 0 && key !== "memory" && (
                  <p className="agent-board-empty px-3 py-8 text-center text-sm text-brain-wallet-muted">
                    {loading ? (
                      <Loader2 className="mx-auto h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      t("brainboard:emptyColumn")
                    )}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Mobile pagination dots — sticky bottom so they remain visible inside the BrainBoard drawer */}
      <div
        className="agent-board-dots sticky bottom-0 z-10 flex min-h-11 items-center justify-center gap-2 py-2 backdrop-blur lg:hidden"
        aria-label={t("brainboard:dots.label")}
      >
        {COLUMN_ORDER.map((key, idx) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              colRefs.current[idx]?.scrollIntoView({
                behavior: "smooth",
                inline: "start",
                block: "nearest",
              });
            }}
            className={cn(
              "group grid h-11 w-11 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brain-wallet-foreground",
            )}
            aria-label={t(COLUMN_META[key].titleKey)}
            aria-current={idx === activeColIndex ? "true" : undefined}
          >
            <span
              className={cn(
                "h-2 rounded-full transition-all",
                idx === activeColIndex ? "w-6 bg-brain-wallet-foreground" : "w-2 bg-brain-wallet-muted/50",
              )}
              aria-hidden
            />
          </button>
        ))}
      </div>

      {/* MasterPauseDrawer is rendered from the Settings hub, not here. */}

      <ModuleDetailDrawer
        open={detailSlug != null}
        onOpenChange={(v) => !v && setDetailSlug(null)}
        module={activeModule}
        isSuperAdmin={state.isSuperAdmin}
        isFounder={state.isFounder}
        onToggle={handleToggle}
        memorySync={state.memorySync}
      />
    </div>
  );
}

function BrainBoardSkeleton() {
  const { t } = useTranslation(["brainboard"]);
  return (
    <div className="agent-board-workspace flex h-full min-h-0 flex-col gap-3" aria-label={t("brainboard:header.loading")} aria-busy="true">
      <span className="sr-only">{t("brainboard:header.loading")}</span>
      <div className="flex min-h-0 flex-1 gap-3 overflow-hidden pb-3">
        {COLUMN_ORDER.map((key) => (
          <section key={key} className="agent-board-lane flex h-full w-[88vw] shrink-0 flex-col gap-3 rounded-2xl border p-3 lg:w-auto lg:flex-1">
            <div className="flex min-h-11 items-center gap-2">
              <Skeleton className="h-11 w-11 rounded-2xl bg-brain-wallet-chip" />
              <Skeleton className="h-5 w-3/5 bg-brain-wallet-chip" />
            </div>
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="agent-board-card rounded-2xl p-3">
                <div className="flex gap-3">
                  <Skeleton className="h-11 w-11 rounded-2xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-6 w-24 rounded-full" />
                  </div>
                </div>
                <Skeleton className="mt-3 h-6 w-16 rounded-full" />
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
