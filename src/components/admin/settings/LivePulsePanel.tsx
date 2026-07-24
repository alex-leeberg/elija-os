/**
 * Live alerts, medical alerts, brain-rule proposals, sleep ribbon and
 * people graph — the live-feed content that previously lived inside
 * AgentGoalDashboard. The legacy AI-toggle list is intentionally NOT
 * included here (toggles live exclusively in the Brain Board).
 */
import { MedicalAlertsCard } from "@/components/admin/MedicalAlertsCard";
import { BrainRuleProposalsCard } from "@/components/admin/BrainRuleProposalsCard";
import { SleepRibbon } from "@/components/admin/SleepRibbon";
import { PeoplePanel } from "@/components/admin/PeoplePanel";

export function LivePulsePanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  return (
    <div className="space-y-4">
      <MedicalAlertsCard />
      <BrainRuleProposalsCard isSuperAdmin={isSuperAdmin} />
      <SleepRibbon />
      <PeoplePanel />
    </div>
  );
}
