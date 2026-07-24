/**
 * Phase 10 — Bear's Ideas (Bären-Ideen).
 *
 * Renders pending Brain-rule proposals from the nightly learner with a
 * 1-tap accept / dismiss UX. Mounted under RetroCard in AgentGoalDashboard.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Lightbulb, Loader2, Check, X } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import { AsyncButton } from "@/components/ui/async-button";
import {
  applyBrainRuleProposalFn,
  dismissBrainRuleProposalFn,
  listBrainRuleProposalsFn,
} from "@/server/brainRuleProposals.functions";

type Proposal = {
  id: string;
  rationale: string | null;
  proposed_patch: Record<string, number>;
  model: string | null;
  created_at: string;
};

const FIELD_LABEL_KEY: Record<string, string> = {
  heartbeatMinutes: "settings:brain.fields.heartbeat.label",
  hrHighBpm: "settings:brain.fields.hrHigh.label",
  hrLowBpm: "settings:brain.fields.hrLow.label",
  spo2LowPct: "settings:brain.fields.spo2.label",
  moodLowThreshold: "settings:brain.fields.mood.label",
  eventThrottleMinutes: "settings:brain.fields.throttle.label",
};

async function getToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error("not-signed-in");
  return t;
}

export function BrainRuleProposalsCard({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const listFn = useServerFn(listBrainRuleProposalsFn);
  const applyFn = useServerFn(applyBrainRuleProposalFn);
  const dismissFn = useServerFn(dismissBrainRuleProposalFn);
  const [rows, setRows] = useState<Proposal[] | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const token = await getToken();
      const r = (await listFn({ data: { accessToken: token } })) as { proposals: Proposal[] };
      setRows(r.proposals ?? []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <section className="rounded-3xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("settings:agent.proposals.loading")}
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-4 space-y-3">
      <header className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <Lightbulb className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            {t("settings:agent.proposals.title")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("settings:agent.proposals.subtitle")}
          </p>
        </div>
      </header>

      {!rows || rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background/60 p-3 text-xs text-muted-foreground">
          {t("settings:agent.proposals.empty")}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((p) => {
            const entries = Object.entries(p.proposed_patch ?? {});
            return (
              <li key={p.id} className="rounded-xl border border-border bg-background/60 p-3 space-y-2">
                {p.rationale ? (
                  <p className="text-[13px] leading-5 text-foreground">{p.rationale}</p>
                ) : null}
                {entries.length > 0 ? (
                  <ul className="space-y-1">
                    {entries.map(([k, v]) => (
                      <li
                        key={k}
                        className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2 py-1 text-[12px]"
                      >
                        <span className="text-muted-foreground">
                          {t(FIELD_LABEL_KEY[k] ?? k, { defaultValue: k })}
                        </span>
                        <span className="font-semibold text-foreground tabular-nums">{v}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {isSuperAdmin ? (
                  <div className="flex items-center gap-2 pt-1">
                    <AsyncButton
                      size="sm"
                      className="h-9 flex-1 rounded-full"
                      successToast={t("settings:agent.proposals.appliedToast")}
                      errorToast={t("settings:agent.proposals.errorToast")}
                      onClick={async () => {
                        const token = await getToken();
                        await applyFn({ data: { accessToken: token, proposalId: p.id } });
                        await refresh();
                      }}
                    >
                      <Check className="mr-1 h-4 w-4" />
                      {t("settings:agent.proposals.apply")}
                    </AsyncButton>
                    <AsyncButton
                      size="sm"
                      variant="outline"
                      className="h-9 rounded-full"
                      successToast={t("settings:agent.proposals.dismissedToast")}
                      errorToast={t("settings:agent.proposals.errorToast")}
                      onClick={async () => {
                        const token = await getToken();
                        await dismissFn({ data: { accessToken: token, proposalId: p.id } });
                        await refresh();
                      }}
                    >
                      <X className="mr-1 h-4 w-4" />
                      {t("settings:agent.proposals.dismiss")}
                    </AsyncButton>
                  </div>
                ) : (
                  <p className="pt-1 text-[11px] text-muted-foreground">
                    {t("settings:agent.proposals.adminOnly")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
