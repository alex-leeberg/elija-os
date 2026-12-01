/**
 * AutoLogSettingsSection — "does the day ask along?"
 *
 * Two decisions, nothing more: whether the bear asks a short question when an
 * activity is ticked off, and whether the parent drawer starts with the talker
 * voice already on. Off means off everywhere — kid view and live plan read the
 * same family setting.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { Switch } from "@/components/ui/switch";
import { getFamilySettings, saveAutoLogSettings } from "@/server/familySettings.functions";

export function AutoLogSettingsSection({
  getAccessToken,
  isAdmin,
}: {
  getAccessToken: () => Promise<string>;
  isAdmin: boolean;
}) {
  const { t } = useTranslation(["settings"]);
  const load = useServerFn(getFamilySettings);
  const save = useServerFn(saveAutoLogSettings);
  const [enabled, setEnabled] = useState(true);
  const [voice, setVoice] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const token = await getAccessToken();
        const r = await load({ data: { accessToken: token } });
        setEnabled(r.autoLog.enabled);
        setVoice(r.autoLog.voiceDefault);
      } catch {
        /* noop */
      }
    })();
  }, [load, getAccessToken]);

  async function push(next: { enabled: boolean; voiceDefault: boolean }) {
    if (!isAdmin || busy) return;
    setBusy(true);
    const prev = { enabled, voiceDefault: voice };
    setEnabled(next.enabled);
    setVoice(next.voiceDefault);
    try {
      const token = await getAccessToken();
      await save({ data: { accessToken: token, ...next } });
    } catch {
      setEnabled(prev.enabled);
      setVoice(prev.voiceDefault);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-background p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-base font-semibold text-foreground">
              {t("settings:autoLog.title")}
            </p>
            <p className="mt-1 text-base text-muted-foreground">
              {t("settings:autoLog.description")}
            </p>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={(next) => void push({ enabled: next, voiceDefault: voice })}
            disabled={!isAdmin || busy}
            aria-label={t("settings:autoLog.title")}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-background p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-base font-semibold text-foreground">
              {t("settings:autoLog.voiceTitle")}
            </p>
            <p className="mt-1 text-base text-muted-foreground">
              {t("settings:autoLog.voiceDescription")}
            </p>
          </div>
          <Switch
            checked={voice}
            onCheckedChange={(next) => void push({ enabled, voiceDefault: next })}
            disabled={!isAdmin || busy || !enabled}
            aria-label={t("settings:autoLog.voiceTitle")}
          />
        </div>
      </div>
    </div>
  );
}
