/**
 * SetReportDrawer.tsx — reporting a community set.
 *
 * A short free-text reason, submitted from a bottom drawer. No alert(), no
 * confirm(), no tooltip.
 */

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { AsyncButton } from "@/components/ui/async-button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Textarea } from "@/components/ui/textarea";
import { SmartTextarea } from "@/components/ui/smart-input";

export function SetReportDrawer({
  setName,
  open,
  onOpenChange,
  onSubmit,
}: {
  setName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const { t } = useTranslation(["symbols", "common"]);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[80vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle>{t("symbols:store.report.title")}</DrawerTitle>
          <DrawerDescription>{t("symbols:store.report.description", { name: setName })}</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-3 px-4 pb-6">
          <SmartTextarea
            value={reason}
            onChange={setReason}
            maxLength={500}
            rows={4}
            placeholder={t("symbols:store.report.placeholder")}
            className="text-base"
          />
          <AsyncButton
            variant="destructive"
            className="h-12 w-full rounded-full"
            disabled={reason.trim().length < 3}
            onClick={() => onSubmit(reason.trim())}
            successToast={t("symbols:store.report.success")}
            errorToast={t("symbols:store.report.failed")}
          >
            {t("symbols:store.report.submit")}
          </AsyncButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
