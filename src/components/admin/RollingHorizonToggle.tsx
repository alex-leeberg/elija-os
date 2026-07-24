import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { Switch } from "@/components/ui/switch";
import {
  getFamilySettings,
  saveProactiveHorizonEnabled,
} from "@/server/familySettings.functions";

// NOTE: Keep the "every 2 hours" copy in sync with the pg_cron schedule
// (`0 */2 * * *`) configured for /api/public/cron/rolling-horizon.

export function RollingHorizonToggle({
  getAccessToken,
  isAdmin,
}: {
  getAccessToken: () => Promise<string>;
  isAdmin: boolean;
}) {
  const { t } = useTranslation(["settings"]);
  const load = useServerFn(getFamilySettings);
  const save = useServerFn(saveProactiveHorizonEnabled);
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const token = await getAccessToken();
        const r = await load({ data: { accessToken: token } });
        setEnabled(r.proactiveHorizonEnabled);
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
    <div className="rounded-2xl border border-border bg-background p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {t("settings:horizon.title")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("settings:horizon.description")}
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={toggle}
          disabled={!isAdmin || busy}
          aria-label={t("settings:horizon.ariaLabel")}
        />
      </div>
      <p className="mt-3 text-[11px] uppercase tracking-wide text-muted-foreground/80">
        {t("settings:horizon.intervalHint")}
      </p>
    </div>
  );
}
