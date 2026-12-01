/**
 * "Eure Tagesvorlagen" — the Plan hub's second box: the ready-made templates
 * and the two rule-based helpers that keep them current (learning new day
 * kinds, fine-tuning existing ones). Together, because they belong together
 * (PO 2026-11-19). Pure presentation: the hub owns navigation and data.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LayoutTemplate, RefreshCcw, Sprout } from "lucide-react";

import { TemplateAutoUpdateDrawer } from "@/components/admin/templateAutoUpdate/TemplateAutoUpdateDrawer";
import { useTemplateAutoUpdates } from "@/components/admin/templateAutoUpdate/useTemplateAutoUpdates";

import { PlanHubRow } from "./PlanHubTiles";

export function PlanTemplatesCard({
  templateCount,
  onOpenTemplates,
  onOpenLearning,
}: {
  templateCount: number | null;
  onOpenTemplates: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenLearning: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  const { state } = useTemplateAutoUpdates();
  const [tuneOpen, setTuneOpen] = useState(false);
  const active = state ? state.mode !== "off" : null;
  const unseen = state?.unseenCount ?? 0;
  const tuneSubtitle =
    active === null
      ? t("planner:autoUpdate.subtitle")
      : [
          t(active ? "planner:autoUpdate.enabled" : "planner:autoUpdate.paused"),
          unseen ? t("planner:autoUpdate.brainCardNew", { count: unseen }) : t("planner:autoUpdate.brainCardNone"),
        ].join(" · ");

  return (
    <section className="settings-card-surface rounded-3xl p-3" aria-labelledby="plan-templates-title" data-plan-templates="">
      <header className="px-1 pb-2 pt-1">
        <h2 id="plan-templates-title" className="text-xl font-bold tracking-tight text-slate-900">
          {t("planner:hub.yourTemplatesTitle")}
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">{t("planner:hub.yourTemplatesSubtitle")}</p>
      </header>
      <div className="divide-y divide-slate-300/50">
        <PlanHubRow
          icon={LayoutTemplate}
          hue="violet"
          dataAttr="templates"
          title={t("planner:hub.templatesTitle")}
          subtitle={templateCount === null ? undefined : t("planner:hub.templatesSubtitle", { count: templateCount })}
          onClick={onOpenTemplates}
        />
        <PlanHubRow
          icon={Sprout}
          hue="green"
          dataAttr="learning"
          title={t("planner:horizon.learningTitle")}
          subtitle={t("planner:horizon.learningSubtitle")}
          onClick={onOpenLearning}
        />
        <PlanHubRow
          icon={RefreshCcw}
          hue="amber"
          dataAttr="fine-tuning"
          title={t("planner:autoUpdate.brainCard")}
          subtitle={tuneSubtitle}
          trailing={
            unseen ? (
              <span
                aria-hidden
                className="grid h-7 min-w-7 shrink-0 place-items-center rounded-full bg-amber-600 px-2 text-sm font-bold text-white"
              >
                {unseen}
              </span>
            ) : null
          }
          onClick={() => setTuneOpen(true)}
        />
      </div>
      <TemplateAutoUpdateDrawer open={tuneOpen} onOpenChange={setTuneOpen} />
    </section>
  );
}
