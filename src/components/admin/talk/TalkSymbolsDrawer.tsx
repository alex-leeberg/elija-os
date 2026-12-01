/**
 * TalkSymbolsDrawer — drawer host for the "Sprechen" curation workbench.
 * Same shape as `LibraryDrawer`: the hub decides, the workbench renders no tabs.
 */
import { useTranslation } from "react-i18next";

import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { TalkSymbolsWorkbench } from "@/components/admin/talk/TalkSymbolsWorkbench";

export function TalkSymbolsDrawer({
  open,
  onOpenChange,
  editKey = null,
}: {
  /** Opens directly on this sentence's edit drawer; closing it closes the host. */
  editKey?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["symbols"]);
  return (
    <AdminConfigDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={t("symbols:talk.title")}
      description={t("symbols:talk.subtitle")}
      tone="deep"
      contentClassName={editKey ? "max-h-[94dvh] pointer-events-auto z-[260]" : "max-h-[94dvh]"}
      overlayClassName={editKey ? "pointer-events-auto z-[255]" : undefined}
    >
      {open ? <TalkSymbolsWorkbench initialEditKey={editKey} onEditClosed={editKey ? () => onOpenChange(false) : undefined} aboveOverlay={Boolean(editKey)} /> : null}
    </AdminConfigDrawer>
  );
}
