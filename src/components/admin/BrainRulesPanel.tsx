import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";


import { getBrainRulesFn, saveBrainRulesFn } from "@/server/brainRules.functions";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";

type Bounds = Record<string, { min: number; max: number; step: number }>;
type Rules = {
  heartbeatMinutes: number;
  hrHighBpm: number;
  hrLowBpm: number;
  spo2LowPct: number;
  moodLowThreshold: number;
  eventThrottleMinutes: number;
};

const FIELD_KEYS: Array<{ key: keyof Rules; i18nKey: string; unitKey: "min" | "bpm" | "pct" | "mood" }> = [
  { key: "heartbeatMinutes", i18nKey: "heartbeat", unitKey: "min" },
  { key: "hrHighBpm", i18nKey: "hrHigh", unitKey: "bpm" },
  { key: "hrLowBpm", i18nKey: "hrLow", unitKey: "bpm" },
  { key: "spo2LowPct", i18nKey: "spo2", unitKey: "pct" },
  { key: "moodLowThreshold", i18nKey: "mood", unitKey: "mood" },
  { key: "eventThrottleMinutes", i18nKey: "throttle", unitKey: "min" },
];

export function BrainRulesPanel({
  getAccessToken,
  isAdmin,
}: {
  getAccessToken: () => Promise<string>;
  isAdmin: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const loadFn = useServerFn(getBrainRulesFn);
  const saveFn = useServerFn(saveBrainRulesFn);
  const [rules, setRules] = useState<Rules | null>(null);
  const [bounds, setBounds] = useState<Bounds>({});
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const token = await getAccessToken();
        const r = (await loadFn({ data: { accessToken: token } })) as { rules: Rules; bounds: Bounds };
        setRules(r.rules);
        setBounds(r.bounds);
        setStatus("idle");
      } catch {
        setStatus("error");
      }
    })();
  }, [loadFn, getAccessToken]);


  async function save() {
    if (!rules || !isAdmin) return;
    setStatus("saving");
    try {
      const token = await getAccessToken();
      await saveFn({ data: { accessToken: token, patch: rules } });
      setMessage(t("settings:brain.saved"));
      setStatus("idle");
    } catch {
      setMessage(t("settings:brain.saveFailed"));
      setStatus("error");
    }
  }

  if (!rules) return <p className="text-sm text-muted-foreground">{t("common:loading")}</p>;

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-muted-foreground">{t("settings:brain.intro")}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        {FIELD_KEYS.map((f) => {
          const b = bounds[f.key] ?? { min: 0, max: 1000, step: 1 };
          const value = rules[f.key];
          const label = t(`settings:brain.fields.${f.i18nKey}.label`);
          const help = t(`settings:brain.fields.${f.i18nKey}.help`);
          const suffix = t(`settings:brain.units.${f.unitKey}`);
          return (
            <label key={f.key} className="flex flex-col gap-1 rounded-2xl border border-border bg-background p-3">
              <span className="text-sm font-semibold text-foreground">
                {label} <span className="text-muted-foreground">({suffix})</span>
              </span>
              <span className="text-sm text-muted-foreground">{help}</span>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="range"
                  min={b.min}
                  max={b.max}
                  step={b.step}
                  value={value}
                  disabled={!isAdmin}
                  onChange={(e) => setRules({ ...rules, [f.key]: Number(e.target.value) })}
                  className="flex-1"
                />
                <NumberDrawerField
                  variant="integer"
                  min={b.min}
                  max={b.max}
                  step={b.step}
                  value={value}
                  disabled={!isAdmin}
                  clearable={false}
                  onChange={(next) =>
                    setRules({ ...rules, [f.key]: next == null ? b.min : Number(next) })
                  }
                  triggerClassName="h-11 w-24 rounded border border-border bg-background px-2 text-base"
                />
              </div>
            </label>
          );
        })}
      </div>

      {isAdmin ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={status === "saving"}
            className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {t("settings:brain.save")}
          </button>
          <p className={`text-sm ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
            {message}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("settings:brain.adminOnly")}</p>
      )}
    </div>
  );
}
