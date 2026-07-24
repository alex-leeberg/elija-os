import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";


import { estimateCost, formatUsd, MODEL_PRICING, PRICING_LAST_UPDATED } from "@/lib/brain/costModel";
import { getBrainRulesFn, saveBrainRulesFn } from "@/server/brainRules.functions";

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

const MODELS = Object.keys(MODEL_PRICING) as Array<keyof typeof MODEL_PRICING>;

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
  const [model, setModel] = useState<keyof typeof MODEL_PRICING>("google/gemini-2.5-flash");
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

  const cost = useMemo(
    () => (rules ? estimateCost({ heartbeatMinutes: rules.heartbeatMinutes, model }) : null),
    [rules, model],
  );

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
              <span className="text-xs font-semibold text-foreground">
                {label} <span className="text-muted-foreground">({suffix})</span>
              </span>
              <span className="text-xs text-muted-foreground">{help}</span>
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
                <input
                  type="number"
                  min={b.min}
                  max={b.max}
                  step={b.step}
                  value={value}
                  disabled={!isAdmin}
                  onChange={(e) => setRules({ ...rules, [f.key]: Number(e.target.value) })}
                  className="h-8 w-20 rounded border border-border bg-background px-2 text-sm"
                />
              </div>
            </label>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-semibold">{t("settings:brain.cost.title")}</h4>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as keyof typeof MODEL_PRICING)}
            className="h-8 rounded border border-border bg-background px-2 text-xs"
          >
            {MODELS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
        {cost ? (
          <div className="mt-3 space-y-1 text-sm">
            <p className="text-2xl font-semibold">
              {formatUsd(cost.dailyCostUsd)}<span className="text-sm text-muted-foreground">{t("settings:brain.cost.perDay")}</span>
              <span className="ml-3 text-muted-foreground">{t("settings:brain.cost.perMonth", { cost: formatUsd(cost.monthlyCostUsd) })}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {t("settings:brain.cost.runs", {
                scheduled: cost.scheduledRunsPerDay.toFixed(0),
                events: cost.eventRunsPerDay,
                inTokens: cost.inputTokensPerDay.toLocaleString(),
                outTokens: cost.outputTokensPerDay.toLocaleString(),
              })}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("settings:brain.cost.pricing", {
                inCost: cost.inputCostPer1M,
                outCost: cost.outputCostPer1M,
                date: PRICING_LAST_UPDATED,
              })}
            </p>
          </div>
        ) : null}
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
          <p className={`text-xs ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
            {message}
          </p>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{t("settings:brain.adminOnly")}</p>
      )}
    </div>
  );
}
