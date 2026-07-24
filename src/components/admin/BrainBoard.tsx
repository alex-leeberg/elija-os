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
  Coins,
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
  ScanText,
  Search,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Siren,
  Sparkles,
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
import { PlanningConfigCard } from "@/components/admin/PlanningConfigCard";

type ColumnKey = "executive" | "interaction" | "memory" | "infra";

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
  kid_ui_nudges_dispatch: Sparkles,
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

function iconFor(slug: string, isLlm: boolean): LucideIcon {
  return ICONS_BY_SLUG[slug] ?? (isLlm ? Sparkles : Cog);
}

const COLUMN_ORDER: ColumnKey[] = ["executive", "interaction", "memory", "infra"];

function regionToColumn(region: string | null): ColumnKey {
  if (!region) return "infra";
  if (/frontal|hypothalamus/i.test(region)) return "executive";
  if (/thalamus/i.test(region)) return "interaction";
  if (/working memory|memory/i.test(region)) return "memory";
  return "infra";
}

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
    active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    off: "bg-destructive/15 text-destructive",
    overBudget: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    failed: "bg-destructive/15 text-destructive",
    idle: "bg-muted text-muted-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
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

function CostPill({ eur }: { eur: number }) {
  const { t, i18n } = useTranslation();
  const formatted = new Intl.NumberFormat(i18n.language || "de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(eur);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
      <Coins className="h-3 w-3" aria-hidden />
      {t("brainboard:card.costSuffix", { value: formatted })}
    </span>
  );
}

function pickDelegationCopy(
  module: BrainBoardModule | undefined,
  lang: string,
  fallback: { llm: string; det: string },
): string {
  if (!module) return fallback.det;
  const isDe = (lang || "").toLowerCase().startsWith("de");
  const primary = isDe ? module.whyItMatters : module.whyItMattersEn;
  const secondary = isDe ? module.whyItMattersEn : module.whyItMatters;
  return primary || secondary || (module.isLlm ? fallback.llm : fallback.det);
}

/* -------------------------------------------------------------------------- */
/*  Summary card — uniform height, no description text                        */
/* -------------------------------------------------------------------------- */
function ExecTypePill({ isLlm }: { isLlm: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
        isLlm
          ? "bg-violet-500/10 text-violet-700 dark:text-violet-300"
          : "bg-slate-500/10 text-slate-600 dark:text-slate-300",
      )}
      aria-label={isLlm ? t("brainboard:card.execAi") : t("brainboard:card.execRule")}
    >
      {isLlm ? (
        <Sparkles className="h-2.5 w-2.5" aria-hidden />
      ) : (
        <Cog className="h-2.5 w-2.5" aria-hidden />
      )}
      {isLlm ? t("brainboard:card.execAi") : t("brainboard:card.execRule")}
    </span>
  );
}

function SummaryCard({
  module,
  isSuperAdmin,
  onToggle,
  onOpenDetail,
}: {
  module: BrainBoardModule;
  isSuperAdmin: boolean;
  onToggle: (slug: string, next: boolean) => Promise<void>;
  onOpenDetail: () => void;
}) {
  const { t } = useTranslation();
  const Icon = iconFor(module.slug, module.isLlm);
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
        "flex min-h-[96px] cursor-pointer flex-col justify-between gap-2 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        module.pausedByBudget && "border-amber-500/40",
        !module.enabled && "opacity-60",
      )}
      aria-label={module.title}
    >
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold leading-tight">{module.title}</h3>
          <div className="mt-1">
            <ExecTypePill isLlm={module.isLlm} />
          </div>
        </div>
        {isSuperAdmin && (
          <span onClick={(e) => e.stopPropagation()}>
            <Switch
              checked={module.enabled}
              onCheckedChange={(v) => void onToggle(module.slug, Boolean(v))}
              aria-label={t("brainboard:card.toggleAria", { name: module.title })}
            />
          </span>
        )}
      </header>
      <footer className="flex flex-wrap items-center gap-1.5">
        <StatusPill status={status} />
        {isSuperAdmin && module.estimatedMonthlyCostEur > 0 && (
          <CostPill eur={module.estimatedMonthlyCostEur} />
        )}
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
}: {
  module: BrainBoardModule | undefined;
  isSuperAdmin: boolean;
  onToggle: (slug: string, next: boolean) => Promise<void>;
  onOpenDetail: () => void;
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
      className="flex min-h-[96px] cursor-pointer flex-col justify-between gap-2 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={t("brainboard:vector.title")}
    >
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-500">
          <Database className="h-4 w-4" aria-hidden />
        </span>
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
        {isSuperAdmin && module && module.estimatedMonthlyCostEur > 0 && (
          <CostPill eur={module.estimatedMonthlyCostEur} />
        )}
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

function ModuleDetailDrawer({
  open,
  onOpenChange,
  module,
  isSuperAdmin,
  onToggle,
  memorySync,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  module: BrainBoardModule | null;
  isSuperAdmin: boolean;
  onToggle: (slug: string, next: boolean) => Promise<void>;
  memorySync?: MemorySyncStateRow[];
}) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState(false);

  if (!module) return null;
  const Icon = iconFor(module.slug, module.isLlm);
  const status = moduleStatus(module);
  const delegationCopy = pickDelegationCopy(module, i18n.language, {
    llm: t("brainboard:card.defaultCopyLlm"),
    det: t("brainboard:card.defaultCopyDeterministic"),
  });
  const isVector = module.slug === "memory_consolidation";
  const totalEmbedded = (memorySync ?? []).reduce((s, r) => s + r.rowsEmbeddedTotal, 0);
  const totalSkipped = (memorySync ?? []).reduce((s, r) => s + r.rowsSkippedTotal, 0);
  const latestVectorRun = (memorySync ?? []).reduce<string | null>((latest, r) => {
    if (!r.lastRunAt) return latest;
    return !latest || r.lastRunAt > latest ? r.lastRunAt : latest;
  }, null);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildFixItPrompt(module!));
      setCopied(true);
      toast.success(t("brainboard:detail.copied"));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("brainboard:detail.copyFailed"));
    }
  }

  return (
    <DrawerNestedRoot open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="text-left">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                module.isLlm
                  ? "bg-violet-500/10 text-violet-500"
                  : "bg-slate-500/10 text-slate-500",
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <DrawerTitle className="truncate">{module.title}</DrawerTitle>
              <DrawerDescription className="mt-1 flex flex-wrap items-center gap-1.5">
                <StatusPill status={status} />
                {isSuperAdmin && module.estimatedMonthlyCostEur > 0 && (
                  <CostPill eur={module.estimatedMonthlyCostEur} />
                )}
              </DrawerDescription>
            </div>
          </div>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-2 text-sm">
          {/* Delegation copy */}
          <section>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("brainboard:detail.delegation")}
            </h4>
            <p className="mt-1 leading-relaxed">{delegationCopy}</p>
          </section>

          {/* Telemetry */}
          <section>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("brainboard:detail.telemetry")}
            </h4>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <dt>{t("brainboard:detail.lastRun")}</dt>
              <dd className="text-right text-foreground tabular-nums">
                {module.lastRunAt ? new Date(module.lastRunAt).toLocaleString() : "—"}
              </dd>
              <dt>{t("brainboard:detail.lastStatus")}</dt>
              <dd className="text-right text-foreground">{module.lastStatus ?? "—"}</dd>
              {module.scheduleCron ? (
                <>
                  <dt>{t("brainboard:detail.schedule")}</dt>
                  <dd className="text-right font-mono text-foreground">{module.scheduleCron}</dd>
                </>
              ) : null}
              {isSuperAdmin && module.monthlyBudgetCents > 0 ? (
                <>
                  <dt>{t("brainboard:detail.budget")}</dt>
                  <dd className="text-right text-foreground tabular-nums">
                    {(module.spentCentsCurrentMonth / 100).toFixed(2)} /{" "}
                    {(module.monthlyBudgetCents / 100).toFixed(2)} €
                  </dd>
                </>
              ) : null}
              {isVector ? (
                <>
                  <dt>{t("brainboard:vector.lastRun")}</dt>
                  <dd className="text-right text-foreground tabular-nums">
                    {latestVectorRun ? new Date(latestVectorRun).toLocaleString() : "—"}
                  </dd>
                  <dt>{t("brainboard:vector.embedded")}</dt>
                  <dd className="text-right text-foreground tabular-nums">
                    {totalEmbedded.toLocaleString()}
                  </dd>
                  <dt>{t("brainboard:vector.skipped")}</dt>
                  <dd className="text-right text-foreground tabular-nums">
                    {totalSkipped.toLocaleString()}
                  </dd>
                </>
              ) : null}
            </dl>
          </section>

          {/* Error log */}
          {module.lastError ? (
            <section>
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-destructive">
                {t("brainboard:detail.errorLog")}
              </h4>
              <pre className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md bg-destructive/5 p-2 text-[11px] text-destructive">
                {module.lastError}
              </pre>
            </section>
          ) : null}
        </div>

        <DrawerFooter className="gap-2">
          {isSuperAdmin && (
            <div className="flex flex-wrap gap-2">
              <AsyncButton variant="secondary" className="flex-1" onClick={handleCopy}>
                {copied ? (
                  <Check className="mr-2 h-4 w-4" aria-hidden />
                ) : (
                  <Copy className="mr-2 h-4 w-4" aria-hidden />
                )}
                {t("brainboard:detail.copyFixIt")}
              </AsyncButton>
              {module.ownerRoute ? (
                <AsyncButton
                  variant="ghost"
                  className="flex-1"
                  onClick={async () => {
                    window.open(module.ownerRoute!, "_blank", "noopener");
                  }}
                >
                  <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
                  {t("brainboard:detail.openOwnerRoute")}
                </AsyncButton>
              ) : null}
            </div>
          )}
          {isSuperAdmin && (
            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">
                {t("brainboard:detail.enabled")}
              </span>
              <Switch
                checked={module.enabled}
                onCheckedChange={(v) => void onToggle(module.slug, Boolean(v))}
                aria-label={module.title}
              />
            </div>
          )}
        </DrawerFooter>
      </DrawerContent>
    </DrawerNestedRoot>
  );
}

/* Master-Pause UI now lives in src/components/admin/settings/MasterPauseDrawer.tsx
 * — opened from the Settings hub, never from inside the Brain Board. */

/* -------------------------------------------------------------------------- */
/*  Brain Board root                                                          */
/* -------------------------------------------------------------------------- */
export function BrainBoard() {
  const { t } = useTranslation();
  const { familyId } = useAdminFamilyId();
  const getState = useServerFn(getBrainBoardStateFn);
  const setEnabled = useServerFn(setModuleEnabledFn);

  const [state, setState] = useState<BrainBoardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailSlug, setDetailSlug] = useState<string | null>(null);

  // Carousel snap + dot indicator (verbatim from admin.timeline.tsx)
  const trackRef = useRef<HTMLDivElement | null>(null);
  const colRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeColIndex, setActiveColIndex] = useState(0);

  async function load() {
    setLoading(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const s = await getState({ data: { accessToken } });
      setState(s);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load Brain Board");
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
      map[regionToColumn(m.brainRegion)].push(m);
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
      toast.error(err instanceof Error ? err.message : t("brainboard:toast.saveFailed"));
    }
  }

  if (loading && !state) {
    return (
      <div className="p-4">
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (!state) return null;

  const memoryModule = state.modules.find((m) => m.slug === "memory_consolidation");
  const activeModule =
    detailSlug != null ? state.modules.find((m) => m.slug === detailSlug) ?? null : null;

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Header removed — Master Pause and cost summary now live on the Settings hub. */}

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
          return (
            <section
              key={key}
              ref={(el) => {
                colRefs.current[idx] = el;
              }}
              className={cn(
                "flex h-full min-h-0 shrink-0 snap-start flex-col gap-2 rounded-xl border border-border/70 bg-muted/40 p-3 shadow-sm",
                "w-[88vw]",
                "lg:w-auto lg:flex-1 lg:basis-0 lg:min-w-0",
              )}
            >
              <header className="flex shrink-0 items-center gap-2">
                <ColumnIcon className="h-4 w-4 text-muted-foreground" aria-hidden />
                <h3 className="text-sm font-semibold">{t(meta.titleKey)}</h3>
              </header>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pr-1">
                {key === "memory" && (
                  <VectorSummaryCard
                    module={memoryModule}
                    isSuperAdmin={state.isSuperAdmin}
                    onToggle={handleToggle}
                    onOpenDetail={() => {
                      if (memoryModule) setDetailSlug(memoryModule.slug);
                    }}
                  />
                )}
                {key === "infra" && state.isSuperAdmin && <PlanningConfigCard />}
                {grouped[key].map((m) => (
                  <SummaryCard
                    key={m.slug}
                    module={m}
                    isSuperAdmin={state.isSuperAdmin}
                    onToggle={handleToggle}
                    onOpenDetail={() => setDetailSlug(m.slug)}
                  />
                ))}
                {grouped[key].length === 0 && key !== "memory" && (
                  <p className="px-2 py-6 text-center text-xs text-muted-foreground">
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
        className="sticky bottom-0 z-10 flex items-center justify-center gap-1.5 border-t border-border/40 bg-card/95 py-2 backdrop-blur lg:hidden"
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
              "h-2 rounded-full transition-all",
              idx === activeColIndex ? "w-5 bg-foreground" : "w-2 bg-muted-foreground/40",
            )}
            aria-label={t(COLUMN_META[key].titleKey)}
            aria-current={idx === activeColIndex ? "true" : undefined}
          />
        ))}
      </div>

      {/* MasterPauseDrawer is rendered from the Settings hub, not here. */}

      <ModuleDetailDrawer
        open={detailSlug != null}
        onOpenChange={(v) => !v && setDetailSlug(null)}
        module={activeModule}
        isSuperAdmin={state.isSuperAdmin}
        onToggle={handleToggle}
        memorySync={state.memorySync}
      />
    </div>
  );
}
