/**
 * SetModerationDrawer.tsx — founder-only moderation queue for a flagged set.
 *
 * Shows every report reason, then two actions: archive (forcibly demote back
 * to private, removing it from the community) or dismiss the reports.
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

export type FlaggedSetDetail = {
  setId: string;
  name: string;
  visibility: "official" | "community" | "private";
  moderationState: "clean" | "flagged" | "archived";
  flagCount: number;
  reports: Array<{ id: string; reason: string; createdAt: string; status: string }>;
};

export function SetModerationDrawer({
  detail,
  open,
  onOpenChange,
  onArchive,
  onDismiss,
}: {
  detail: FlaggedSetDetail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onArchive: () => Promise<void>;
  onDismiss: () => Promise<void>;
}) {
  const { t } = useTranslation(["symbols", "common"]);
  if (!detail) return null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="truncate">{detail.name}</DrawerTitle>
          <DrawerDescription>
            {t("symbols:store.moderation.description", { count: detail.flagCount })}
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-3 overflow-y-auto px-4 pb-6">
          <ul className="space-y-2">
            {detail.reports.map((report) => (
              <li key={report.id} className="rounded-2xl border border-border bg-background p-3">
                <p className="text-sm text-foreground">{report.reason}</p>
                <p className="mt-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {new Date(report.createdAt).toLocaleString()} · {report.status}
                </p>
              </li>
            ))}
          </ul>

          <AsyncButton
            variant="destructive"
            className="h-12 w-full rounded-full"
            disabled={detail.moderationState === "archived"}
            onClick={onArchive}
            successToast={t("symbols:store.moderation.archived")}
            errorToast={t("symbols:store.moderation.failed")}
          >
            {t("symbols:store.moderation.archive")}
          </AsyncButton>
          <AsyncButton
            variant="outline"
            className="h-11 w-full rounded-full"
            onClick={onDismiss}
            successToast={t("symbols:store.moderation.dismissed")}
            errorToast={t("symbols:store.moderation.failed")}
          >
            {t("symbols:store.moderation.dismiss")}
          </AsyncButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
