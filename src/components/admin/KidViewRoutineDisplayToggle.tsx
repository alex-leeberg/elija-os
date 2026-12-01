import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { Switch } from "@/components/ui/switch";
import {
  getFamilySettings,
  saveKidViewRoutineDisplay,
} from "@/server/familySettings.functions";

/**
 * Phase 1 — Family-wide toggle controlling how routine rows render on the
 * Kid View. OFF = "unpack" (default; flatten children into the timeline).
 * ON = "card" (keep parent as a coloured card with mini-thumbnails).
 */
export function KidViewRoutineDisplayToggle({
  getAccessToken,
  isAdmin,
}: {
  getAccessToken: () => Promise<string>;
  isAdmin: boolean;
}) {
  const { t } = useTranslation(["symbols"]);
  const load = useServerFn(getFamilySettings);
  const save = useServerFn(saveKidViewRoutineDisplay);
  const [mode, setMode] = useState<"unpack" | "card">("unpack");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const token = await getAccessToken();
        const r = await load({ data: { accessToken: token } });
        setMode(r.kidViewRoutineDisplay);
      } catch {
        /* noop */
      }
    })();
  }, [load, getAccessToken]);

  async function toggle(next: boolean) {
    if (!isAdmin || busy) return;
    const nextMode: "unpack" | "card" = next ? "card" : "unpack";
    setBusy(true);
    setMode(nextMode);
    try {
      const token = await getAccessToken();
      await save({ data: { accessToken: token, mode: nextMode } });
    } catch {
      setMode(next ? "unpack" : "card");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center justify-between rounded-2xl border border-border bg-background p-4">
      <div className="pr-4">
        <p className="text-sm font-semibold text-foreground">
          {t("symbols:kidViewRoutineDisplay.title")}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("symbols:kidViewRoutineDisplay.description")}
        </p>
      </div>
      <Switch
        checked={mode === "card"}
        onCheckedChange={toggle}
        disabled={!isAdmin || busy}
        aria-label={t("symbols:kidViewRoutineDisplay.ariaLabel")}
      />
    </div>
  );
}
