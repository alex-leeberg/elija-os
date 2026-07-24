/**
 * Phase 3 audit — Medical Alerts inbox.
 *
 * Surfaces pending `ai_proposals` rows where task='medical_trend_alert' (filed
 * by the Bear-Brain when it detects a ≥2-band KiGGS percentile drop). The
 * caregiver acknowledges → status flips to 'accepted'. Mounted next to the
 * existing BrainRuleProposalsCard inside AgentGoalDashboard.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Activity, Check, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import { AsyncButton } from "@/components/ui/async-button";
import {
  acknowledgeMedicalAlertFn,
  listMedicalAlertsFn,
} from "@/server/medicalAlerts.functions";

type Alert = {
  id: string;
  rationale: string | null;
  metricKey: string | null;
  created_at: string;
};

async function getToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error("not-signed-in");
  return t;
}

export function MedicalAlertsCard() {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const listFn = useServerFn(listMedicalAlertsFn);
  const ackFn = useServerFn(acknowledgeMedicalAlertFn);
  const [rows, setRows] = useState<Alert[] | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const token = await getToken();
      const r = (await listFn({ data: { accessToken: token } })) as { alerts: Alert[] };
      setRows(r.alerts ?? []);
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
          <Loader2 className="h-3.5 w-3.5 animate-spin" />{" "}
          {t("settings:agent.medicalAlerts.loading")}
        </div>
      </section>
    );
  }

  // Hide entirely when empty — these alerts are rare; we don't want a
  // permanent "no alerts" card competing for attention with Bear's Ideas.
  if (!rows || rows.length === 0) return null;

  const fmt = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <section className="rounded-3xl border border-rose-500/40 bg-rose-500/5 p-4 space-y-3">
      <header className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
          <Activity className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            {t("settings:agent.medicalAlerts.title")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("settings:agent.medicalAlerts.subtitle")}
          </p>
        </div>
      </header>

      <ul className="space-y-3">
        {rows.map((a) => (
          <li
            key={a.id}
            className="rounded-xl border border-rose-500/30 bg-background/80 p-3 space-y-2"
          >
            <p className="text-[13px] leading-5 text-foreground">
              {a.rationale ?? t("settings:agent.medicalAlerts.fallbackBody")}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {a.metricKey ? `${a.metricKey} · ` : ""}
              {fmt(a.created_at)}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <AsyncButton
                size="sm"
                className="h-9 flex-1 rounded-full"
                successToast={t("settings:agent.medicalAlerts.ackToast")}
                errorToast={t("settings:agent.medicalAlerts.errorToast")}
                onClick={async () => {
                  const token = await getToken();
                  await ackFn({ data: { accessToken: token, proposalId: a.id } });
                  await refresh();
                }}
              >
                <Check className="mr-1 h-4 w-4" />
                {t("settings:agent.medicalAlerts.acknowledge")}
              </AsyncButton>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
