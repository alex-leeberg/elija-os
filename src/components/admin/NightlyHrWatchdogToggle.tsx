import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { Switch } from "@/components/ui/switch";
import {
  getFamilySettings,
  saveNightlyHrWatchdogEnabled,
} from "@/server/familySettings.functions";

export function NightlyHrWatchdogToggle({
  getAccessToken,
  isAdmin,
}: {
  getAccessToken: () => Promise<string>;
  isAdmin: boolean;
}) {
  const { t } = useTranslation(["settings"]);
  const load = useServerFn(getFamilySettings);
  const save = useServerFn(saveNightlyHrWatchdogEnabled);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const token = await getAccessToken();
        const r = await load({ data: { accessToken: token } });
        setEnabled(r.nightlyHrWatchdogEnabled);
      } catch {
        /* noop */
      }
    })();
  }, [load, getAccessToken]);

  async function toggle(next: boolean) {
    if (!isAdmin || busy) return;
    setBusy(true);
    setEnabled(next);
    try {
      const token = await getAccessToken();
      await save({ data: { accessToken: token, enabled: next } });
    } catch {
      setEnabled(!next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center justify-between rounded-2xl border border-border bg-background p-4">
      <div className="pr-4">
        <p className="text-sm font-semibold text-foreground">
          {t("settings:nightlyHrWatchdog.title")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("settings:nightlyHrWatchdog.description")}
        </p>
      </div>
      <Switch
        checked={enabled}
        onCheckedChange={toggle}
        disabled={!isAdmin || busy}
        aria-label={t("settings:nightlyHrWatchdog.ariaLabel")}
      />
    </div>
  );
}
