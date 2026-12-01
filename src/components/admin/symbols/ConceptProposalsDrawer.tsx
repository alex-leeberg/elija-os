/**
 * ConceptProposalsDrawer.tsx — founder-only queue of canonical concept
 * proposals.
 *
 * When a tenant's symbol is withheld from sharing because its concept is not
 * in the canonical vocabulary, they can propose it. This is where the founder
 * approves (the key joins `concept_registry` and becomes shareable for every
 * tenant) or rejects it.
 */

import { useTranslation } from "react-i18next";

import { AsyncButton } from "@/components/ui/async-button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export type ConceptProposal = {
  id: string;
  conceptKey: string;
  labelDe: string | null;
  labelEn: string | null;
  rationale: string | null;
  kind?: "promote" | "retire";
  createdAt: string;
};

export function ConceptProposalsDrawer({
  proposals,
  open,
  onOpenChange,
  onResolve,
}: {
  proposals: ConceptProposal[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onResolve: (requestId: string, action: "approve" | "reject") => Promise<void>;
}) {
  const { t } = useTranslation(["symbols", "common"]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle>{t("symbols:store.proposals.title")}</DrawerTitle>
          <DrawerDescription>
            {t("symbols:store.proposals.description", { count: proposals.length })}
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-3 overflow-y-auto px-4 pb-6">
          {proposals.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("symbols:store.proposals.empty")}
            </p>
          ) : (
            proposals.map((proposal) => (
              <div key={proposal.id} className="rounded-2xl border border-border bg-background p-3">
                <p className="text-sm font-semibold text-foreground">
                  {proposal.labelDe || proposal.labelEn || proposal.conceptKey}
                </p>
                <p className="text-sm font-mono text-muted-foreground">{proposal.conceptKey}</p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {t(
                    proposal.kind === "retire"
                      ? "symbols:store.proposals.kind.retire"
                      : "symbols:store.proposals.kind.promote",
                  )}
                </p>
                {proposal.rationale ? (
                  <p className="mt-1 text-sm text-muted-foreground">{proposal.rationale}</p>
                ) : null}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <AsyncButton
                    className="h-10 rounded-full"
                    onClick={() => onResolve(proposal.id, "approve")}
                    successToast={t("symbols:store.proposals.approved")}
                    errorToast={t("symbols:store.proposals.failed")}
                  >
                    {t("symbols:store.proposals.approve")}
                  </AsyncButton>
                  <AsyncButton
                    variant="outline"
                    className="h-10 rounded-full"
                    onClick={() => onResolve(proposal.id, "reject")}
                    successToast={t("symbols:store.proposals.rejected")}
                    errorToast={t("symbols:store.proposals.failed")}
                  >
                    {t("symbols:store.proposals.reject")}
                  </AsyncButton>
                </div>
              </div>
            ))
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
