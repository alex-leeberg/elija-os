import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import {
  getDailyReminderSettingsFn,
  setCaregiverReminderPrefsFn,
  setDailyRemindersEnabledFn,
} from "@/server/dailyReminderSettings.functions";

type Props = { getAccessToken: () => Promise<string>; isAdmin: boolean };

export function DailyReminderSettingsSection({ getAccessToken, isAdmin }: Props) {
  const { t } = useTranslation(["settings"]);
  const getFn = useServerFn(getDailyReminderSettingsFn);
  const setEnabledFn = useServerFn(setDailyRemindersEnabledFn);
  const setPrefsFn = useServerFn(setCaregiverReminderPrefsFn);

  const [data, setData] = useState<Awaited<ReturnType<typeof getFn>> | null>(null);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");

  async function reload() {
    try {
      setStatus("loading");
      const accessToken = await getAccessToken();
      const res = await getFn({ data: { accessToken } });
      setData(res);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleGlobal(enabled: boolean) {
    setStatus("saving");
    try {
      const accessToken = await getAccessToken();
      await setEnabledFn({ data: { accessToken, enabled } });
      await reload();
    } catch {
      setStatus("error");
    }
  }

  async function updatePrefs(caregiverId: string, prefs: Record<string, unknown>) {
    setStatus("saving");
    try {
      const accessToken = await getAccessToken();
      await setPrefsFn({ data: { accessToken, caregiverId, prefs: prefs as never } });
      await reload();
    } catch {
      setStatus("error");
    }
  }

  if (!data) {
    return (
      <div className="rounded-3xl border border-border glass-slate p-6 text-sm text-muted-foreground">
        {status === "error" ? t("settings:reminders.loadError") : t("settings:reminders.loading")}
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-border glass-slate p-6 text-card-foreground">
      <h3 className="text-xl font-semibold tracking-normal">{t("settings:reminders.title")}</h3>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        {t("settings:reminders.description")}
      </p>

      <div className="mt-5 flex items-center justify-between rounded-2xl border border-border bg-background p-4">
        <div>
          <p className="text-sm font-semibold">{t("settings:reminders.enableTitle")}</p>
          <p className="text-sm text-muted-foreground">{t("settings:reminders.enableDesc")}</p>
        </div>
        <Switch
          checked={data.familyEnabled}
          disabled={!isAdmin || status === "saving"}
          onCheckedChange={(v) => void toggleGlobal(v)}
        />
      </div>

      <div className="mt-5 space-y-3">
        <p className="text-sm font-semibold text-muted-foreground">{t("settings:reminders.perAdmin")}</p>
        {data.caregivers.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">{t("settings:reminders.empty")}</p>
        ) : (
          data.caregivers.map((c) => {
            const canEdit = isAdmin || c.userId === data.viewerUserId;
            return (
              <div key={c.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{c.displayName}</p>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{c.role}</p>
                  </div>
                  {!canEdit ? (
                    <span className="text-xs uppercase text-muted-foreground">{t("settings:reminders.readOnly")}</span>
                  ) : null}
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label className="text-sm">{t("settings:reminders.l1Time")}</Label>
                    <NumberDrawerField
                      variant="time"
                      value={c.prefs.level1_web_time}
                      disabled={!canEdit || status === "saving"}
                      onChange={(v) => void updatePrefs(c.id, { level1_web_time: (v as string) ?? "" })}
                      triggerClassName="mt-1 h-9 w-full"
                    />
                  </div>
                  <div>
                    <Label className="text-sm">{t("settings:reminders.l2Time")}</Label>
                    <NumberDrawerField
                      variant="time"
                      value={c.prefs.level2_sms_time}
                      disabled={!canEdit || status === "saving"}
                      onChange={(v) => void updatePrefs(c.id, { level2_sms_time: (v as string) ?? "" })}
                      triggerClassName="mt-1 h-9 w-full"
                    />
                  </div>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {([
                    ["opt_out_level1", t("settings:reminders.skipL1")],
                    ["opt_out_level2", t("settings:reminders.skipL2")],
                    ["opt_out_level3", t("settings:reminders.skipL3")],
                  ] as const).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border glass-slate px-3 py-2 text-sm"
                    >
                      <span>{label}</span>
                      <Switch
                        checked={Boolean(c.prefs[key])}
                        disabled={!canEdit || status === "saving"}
                        onCheckedChange={(v) => void updatePrefs(c.id, { [key]: v })}
                      />
                    </label>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
