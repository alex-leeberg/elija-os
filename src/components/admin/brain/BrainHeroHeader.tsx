import { BookOpen, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";

import { brainAgentIcon } from "@/components/admin/BrainBoard";
import { WalletStack } from "@/components/admin/brain/WalletStack";
import { StudyPreviewPill } from "@/components/science/StudyPreviewPill";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/icon-chip";
import { Skeleton } from "@/components/ui/skeleton";
import { useHorizontalRailEdges } from "@/hooks/useHorizontalRailEdges";

import type { BrainAgentPreview, BrainOverviewMetrics } from "@/lib/brain/brainOverview";
import { brainColumnTone } from "@/lib/brain/columnTone";
import { cn } from "@/lib/utils";
import { STATIC_BRAND_LOGO_URL, useBrandLogo } from "@/lib/branding/useBrandLogo";

type Props = {
  metrics?: BrainOverviewMetrics;
  loading?: boolean;
  onOpenScience: (slug?: string) => void;
  onOpenAgents: (slug?: string) => void;
};

export function BrainHeroHeader({ metrics, loading = false, onOpenScience, onOpenAgents }: Props) {
  const { t } = useTranslation(["nav"]);
  const [opening, setOpening] = useState<"research" | "agents" | null>(null);
  const timerRef = useRef<number | null>(null);
  const reducedMotion = useReducedMotion() ?? false;
  const brandLogo = useBrandLogo();
  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  function handoff(tone: "research" | "agents", action: () => void) {
    if (opening) return;
    setOpening(tone);
    if (reducedMotion) {
      action();
      setOpening(null);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      const transitionDocument = document as Document & {
        startViewTransition?: (update: () => void) => { finished: Promise<void> };
      };
      if (tone === "agents" && transitionDocument.startViewTransition) {
        const transition = transitionDocument.startViewTransition(() => {
          action();
          setOpening(null);
        });
        void transition.finished.catch(() => setOpening(null));
      } else {
        action();
        setOpening(null);
      }
    }, 150);
  }
  return (
    <section className="min-w-0" aria-labelledby="brain-wallet-title">
      <h1 id="brain-wallet-title" className="sr-only">{t("nav:brainDashboardTitle")}</h1>
      <WalletStack
        direction="upper"
        label={t("nav:brainDashboardTitle")}
        items={[
          {
            key: "research",
            gripLabel: t("nav:brainWalletGrip", { title: t("nav:brainScienceTile") }),
            tone: "research",
            className: "border border-brain-research-border bg-brain-research text-brain-wallet-foreground shadow-brain-card",
            content: (expanded) => (
              <WalletCard
                tone="research"
                icon={BookOpen}
                title={t("nav:brainScienceTile")}
                count={metrics?.studyCount ?? 0}
                countLabel={t("nav:brainStudiesLabel", { count: metrics?.studyCount ?? 0 })}
                allLabel={t("nav:brainWalletAll")}
                loading={loading}
                opening={opening === "research"}
                expanded={expanded}
                onOpenAll={() => handoff("research", () => onOpenScience())}
              >
                 {(metrics?.studies ?? []).slice(0, 10).map((study) => (
                  <StudyPreviewPill key={study.slug} title={study.title} coverUrl={study.coverUrl} onOpen={() => handoff("research", () => onOpenScience(study.slug))} ariaLabel={study.title} variant="wallet" />
                ))}
              </WalletCard>
            ),
          },
          {
            key: "agents",
            gripLabel: t("nav:brainWalletGrip", { title: t("nav:brainAgentsTile") }),
            tone: "agent",
             className: "agent-register-card agent-trace-blue border bg-brain-agent text-brain-wallet-foreground shadow-brain-card",
            content: (expanded) => (
              <WalletCard
                tone="agents"
                 icon={BookOpen}
                 iconImage={brandLogo}
                title={t("nav:brainAgentsTile")}
                count={metrics?.taskCount ?? 0}
                countLabel={t("nav:brainActiveAgentsLabel", { count: metrics?.taskCount ?? 0 })}
                allLabel={t("nav:brainWalletAll")}
                loading={loading}
                opening={opening === "agents"}
                expanded={expanded}
                onOpenAll={() => handoff("agents", () => onOpenAgents())}
              >
                 {(metrics?.agents ?? []).slice(0, 10).map((agent) => (
                  <AgentPill key={agent.slug} agent={agent} onOpen={() => handoff("agents", () => onOpenAgents(agent.slug))} />
                ))}
              </WalletCard>
            ),
          },
        ]}
      />
    </section>
  );
}

function WalletCard({ tone, icon: Icon, iconImage, title, count, countLabel, allLabel, loading, opening, expanded, onOpenAll, children }: {
  tone: "research" | "agents";
  icon: typeof BookOpen;
  iconImage?: string | null;
  title: string;
  count: number;
  countLabel: string;
  allLabel: string;
  loading: boolean;
  opening: boolean;
  expanded: boolean;
  onOpenAll: () => void;
  children: React.ReactNode;
}) {
  const rail = useHorizontalRailEdges<HTMLDivElement>(count);
  return (
     <motion.article data-agent-opening={tone === "agents" && opening ? "true" : "false"} animate={{ y: opening ? -6 : 0, scale: opening ? 1.006 : 1 }} transition={{ duration: 0.16 }} className={cn("wallet-register-body min-w-0 px-4 sm:px-6", tone === "agents" && "agent-board-source")}>
      <header className="wallet-register-header wallet-register-header-hero">
        <div className="min-w-0">
          {/* The icon rides inline with the title at roughly type size; only
            * the explicit "all" button navigates. */}
          <h2 className="wallet-register-title flex min-w-0 items-center gap-2 text-brain-wallet-foreground sm:text-xl">
             {iconImage ? <span className="brain-agent-logo"><img src={iconImage} alt="" className="h-full w-full scale-[1.12] rounded-[inherit] object-cover" aria-hidden /></span> : <Icon className="h-[1.15em] w-[1.15em] shrink-0" strokeWidth={1.8} aria-hidden />}
            <span className="truncate">{title}</span>
          </h2>
           {loading ? <Skeleton className="mt-1 h-5 w-28 bg-brain-wallet-chip" /> : <p className="mt-0.5 flex items-center gap-1.5 text-sm text-brain-wallet-muted"><span className={cn("inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 font-semibold tabular-nums text-brain-wallet-foreground", tone === "agents" ? "brain-agent-count" : "bg-brain-wallet-count")}>{count}</span><span className="truncate">{countLabel.replace(/^\d+\s*/, "")}</span></p>}
        </div>
        <Button type="button" variant="ghost" onClick={onOpenAll} data-expanded={expanded ? "true" : "false"} className="wallet-open-all h-11 shrink-0 gap-1 rounded-full px-3 text-brain-wallet-foreground hover:bg-brain-wallet-chip-strong hover:text-brain-wallet-foreground">
          {allLabel} <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
      </header>
       <div className={cn("relative min-w-0 overflow-hidden rounded-2xl", expanded && "wallet-pill-grid-expanded")}>
        <div
          ref={rail.ref}
          onScroll={rail.sync}
          className={cn(
             "wallet-pill-grid horizontal-pan-rail hide-scrollbar min-w-0 snap-x gap-2 overflow-x-auto overscroll-x-contain",
            rail.edges.left && rail.edges.right
              ? "rail-mask-both"
              : rail.edges.right
                ? "rail-mask-right"
                : rail.edges.left
                  ? "rail-mask-left"
                  : undefined,
          )}
        >
          {loading ? Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-16 w-[17rem] shrink-0 rounded-2xl bg-brain-wallet-chip" />) : children}
        </div>
      </div>
      {/* No second chevron: the grip bar below is the open/close affordance. */}
    </motion.article>
  );
}

function AgentPill({ agent, onOpen }: { agent: BrainAgentPreview; onOpen: () => void }) {
  const Icon = brainAgentIcon(agent.slug, agent.isLlm);
  const tone = brainColumnTone(agent.column);
  return (
    <Button type="button" variant="ghost" onClick={onOpen} className={cn("agent-pill focus-ring h-16 w-[15rem] shrink-0 snap-start justify-start gap-2 rounded-2xl border bg-brain-wallet-pill px-2 py-2 text-left text-brain-wallet-pill-foreground shadow-sm transition-[transform,box-shadow,background-color] hover:-translate-y-0.5 hover:bg-brain-wallet-pill-hover hover:text-brain-wallet-pill-foreground hover:shadow-md active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none", tone.trace)}>
      <IconChip size="md" tone={tone.chip}>
        <Icon className="h-6 w-6" strokeWidth={1.7} aria-hidden />
      </IconChip>
      <span className="line-clamp-2 min-w-0 whitespace-normal text-sm font-semibold leading-snug">{agent.title}</span>
      {agent.isLlm ? (
        <img
          src={STATIC_BRAND_LOGO_URL}
          alt=""
          className="ml-auto h-5 w-5 shrink-0 object-contain opacity-70"
          aria-hidden
        />
      ) : null}
    </Button>
  );
}
