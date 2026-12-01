/**
 * Step 3 (Recovery Scan) — confirmation drawer + trigger button.
 *
 * Per the project mobile-first rule, this is a Vaul Drawer (NOT a Popover).
 * It explains exactly what the scan does, then runs `recoveryScanProcessedFolderFn`
 * via AsyncButton so the caller gets a spinner + toast for free.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { History } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { recoveryScanProcessedFolderFn } from "@/server/ocrRecovery.functions";

export type RecoveryScanSummaryView = {
  scanned: number;
  newDocs: number;
  reusedDocs: number;
  measurementsInserted: number;
  skipped: number;
  failed: number;
  remaining: number;
  truncated: boolean;
};

type Props = {
  getAccessToken: () => Promise<string>;
  disabled?: boolean;
};

export function DriveRecoveryScanDrawer({ getAccessToken, disabled }: Props) {
  const { t } = useTranslation(["settings"]);
  const runScan = useServerFn(recoveryScanProcessedFolderFn);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<RecoveryScanSummaryView | null>(null);

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setResult(null);
      }}
    >
      <DrawerTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:glass-slate disabled:opacity-50"
        >
          <History className="h-4 w-4" />
          {t("settings:drive.recoveryScanCta")}
        </button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[85vh]">
        <DrawerHeader>
          <DrawerTitle>{t("settings:drive.recoveryScanTitle")}</DrawerTitle>
          <DrawerDescription>{t("settings:drive.recoveryScanWarning")}</DrawerDescription>
        </DrawerHeader>

        <div className="px-4 pb-2 text-sm text-muted-foreground">
          <ul className="list-disc space-y-1 pl-5">
            <li>{t("settings:drive.recoveryScanBullet1")}</li>
            <li>{t("settings:drive.recoveryScanBullet2")}</li>
            <li>{t("settings:drive.recoveryScanBullet3")}</li>
          </ul>
        </div>

        {result ? (
          <div className="mx-4 my-3 rounded-2xl border border-border bg-background/60 p-4 text-sm">
            <p className="font-semibold text-foreground">
              {t("settings:drive.recoveryScanResultTitle")}
            </p>
            <p className="mt-1 text-muted-foreground">
              {t("settings:drive.recoveryScanResultBody", {
                scanned: result.scanned,
                newDocs: result.newDocs,
                reusedDocs: result.reusedDocs,
                measurementsInserted: result.measurementsInserted,
              })}
            </p>
            {result.skipped + result.failed > 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("settings:drive.recoveryScanResultExtras", {
                  skipped: result.skipped,
                  failed: result.failed,
                })}
              </p>
            ) : null}
            {result.truncated && result.remaining > 0 ? (
              <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-sm font-medium text-amber-900">
                {t("settings:drive.recoveryScanResultRemaining", {
                  remaining: result.remaining,
                })}
              </p>
            ) : null}
          </div>
        ) : null}

        <DrawerFooter>
          <AsyncButton
            disabled={disabled}
            onClick={async () => {
              const token = await getAccessToken();
              const summary = await runScan({ data: { accessToken: token } });
              setResult({
                scanned: summary.scanned,
                newDocs: summary.newDocs,
                reusedDocs: summary.reusedDocs,
                measurementsInserted: summary.measurementsInserted,
                skipped: summary.skipped,
                failed: summary.failed,
                remaining: summary.remaining ?? 0,
                truncated: summary.truncated ?? false,
              });
            }}
            successToast={t("settings:drive.recoveryScanSuccess")}
            errorToast={t("settings:drive.recoveryScanError")}
          >
            {t("settings:drive.recoveryScanConfirm")}
          </AsyncButton>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-background px-4 text-sm font-semibold text-foreground"
          >
            {t("settings:drive.recoveryScanCancel")}
          </button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
