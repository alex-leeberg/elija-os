/**
 * Hosts the BrainBoard in a fullscreen Radix Dialog (replaces the old Vaul
 * drawer). Vertical scrolling inside the board can no longer dismiss the
 * surface by accident. Detail / master-pause drawers spawned from inside the
 * board stack above this dialog.
 */
import { useTranslation } from "react-i18next";
import { useState } from "react";

import { FullscreenModal } from "@/components/ui/fullscreen-modal";
import { BrainBoard } from "@/components/admin/BrainBoard";
import { useBrandLogo } from "@/lib/branding/useBrandLogo";
import { PrivacyShieldBand } from "@/components/privacy/PrivacyShield";

export function BrainBoardModal({
  open,
  onOpenChange,
  initialModuleSlug,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialModuleSlug?: string | null;
}) {
  const { t } = useTranslation(["brainboard"]);
  const brandLogo = useBrandLogo();
  const [activeCount, setActiveCount] = useState(0);
  return (
    <FullscreenModal
      open={open}
      onOpenChange={onOpenChange}
      title={t("brainboard:header.workspaceTitle")}
      description={t("brainboard:header.activeCount", { count: activeCount })}
      tone="agent"
      headerClassName="agent-board-titlebar"
      bodyClassName="agent-board-scroll"
      headerSlot={
        <span className="agent-board-brand" aria-hidden>
          <img src={brandLogo} alt="" />
        </span>
      }
    >
      <div className="flex h-full min-h-0 flex-col px-3 pb-3 pt-3 sm:px-4">
        <div className="mb-3">
          <PrivacyShieldBand />
        </div>
        <BrainBoard initialModuleSlug={initialModuleSlug} onActiveCountChange={setActiveCount} />
      </div>

    </FullscreenModal>
  );
}
