import { useEffect, useState, useCallback } from "react";
import {
  Heart,
  Droplet,
  Moon,
  Activity,
  AlertTriangle,
} from "lucide-react";
import { Line, LineChart, ResponsiveContainer } from "recharts";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getLiveBiometricsFn } from "@/server/biometricsLive.functions";
import { cn } from "@/lib/utils";
import { HealthDetailDrawer } from "./HealthDetailDrawer";

type State = Awaited<ReturnType<typeof getLiveBiometricsFn>> extends infer T
  ? T extends { samples: unknown }
    ? T
    : never
  : never;

const EMPTY: State = {
  samples: [],
  latestBpm: null,
  latestAt: null,
  latestSpo2: null,
  latestSpo2At: null,
  latestHrv: null,
  latestHrvAt: null,
  sleepMinutes: null,
  sleepScore: null,
  readiness: null,
  lastSpikeAt: null,
  spikeToday: false,
} as State;

function formatTime(iso: string | null): string {
  if (!iso) return "--:--";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "--:--";
  }
}

export function LiveBiometricsCard({ familyId }: { familyId: string | null }) {
  const { t } = useTranslation(["live"]);
  const fetchState = useServerFn(getLiveBiometricsFn);
  const [state, setState] = useState<State>(EMPTY);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const result = (await fetchState({ data: { accessToken } })) as State;
      setState(result);
    } catch {
      /* silent */
    }
  }, [fetchState]);

  useEffect(() => {
    void load();
    const interval = window.setInterval(load, 60_000);
    return () => window.clearInterval(interval);
  }, [load]);

  useEffect(() => {
    if (!familyId) return;
    const channel = supabase
      .channel(`live-bio:${familyId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "health_observations",
          filter: `family_id=eq.${familyId}`,
        },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [familyId, load]);

  const {
    samples,
    latestBpm,
    latestAt,
    latestSpo2,
    latestHrv,
    sleepScore,
    sleepMinutes,
    readiness,
    spikeToday,
    lastSpikeAt,
  } = state;
  const hasHr = samples.length > 0;

  // Sleep display value: prefer Apple Sleep Score, else hours from sleep minutes.
  const sleepDisplay =
    sleepScore != null
      ? Math.round(sleepScore).toString()
      : sleepMinutes != null
        ? (sleepMinutes / 60).toFixed(1)
        : "—";
  const sleepUnit =
    sleepScore != null
      ? t("live:biometrics.scoreUnit")
      : sleepMinutes != null
        ? t("live:biometrics.hUnit")
        : "";

  const readinessPct = readiness?.score ?? 0;
  const readinessColor =
    readiness == null
      ? "bg-zinc-700"
      : readiness.cap === "low"
        ? "bg-rose-500"
        : readiness.cap === "normal"
          ? "bg-amber-400"
          : "bg-emerald-400";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("live:biometrics.openDetails")}
        className={cn(
          "group relative w-full rounded-2xl border border-zinc-800/80 bg-zinc-950 p-3 text-left text-zinc-100 shadow-sm",
          "ring-1 ring-zinc-800/60 transition hover:ring-zinc-700",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60",
        )}
      >
        {spikeToday ? (
          <span
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-amber-400/40"
            title={t("live:biometrics.lastSpike", { time: formatTime(lastSpikeAt) })}
          >
            <AlertTriangle className="h-3 w-3" aria-hidden />
            {formatTime(lastSpikeAt)}
          </span>
        ) : null}

        <div className="grid grid-cols-3 gap-2">
          {/* Heart Rate */}
          <div className="flex flex-col">
            <div className="flex items-center gap-1 text-zinc-500">
              <Heart
                className={cn("h-3.5 w-3.5 text-rose-400", hasHr && "animate-pulse")}
                aria-hidden
              />
              <span className="text-[10px] uppercase tracking-wide">
                {t("live:biometrics.hrLabel")}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-2xl font-semibold tabular-nums text-zinc-50 leading-none">
                {latestBpm != null ? Math.round(latestBpm) : "—"}
              </span>
              <span className="text-[10px] text-zinc-500">{t("live:biometrics.bpm")}</span>
            </div>
            <div className="mt-1 h-6">
              {hasHr ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={samples}
                    margin={{ top: 2, right: 0, left: 0, bottom: 0 }}
                  >
                    <Line
                      type="monotone"
                      dataKey="bpm"
                      stroke="#fb7185"
                      strokeWidth={1.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full rounded border border-dashed border-zinc-800" />
              )}
            </div>
            <div className="text-[9px] uppercase text-zinc-600">
              {latestAt ? formatTime(latestAt) : t("live:biometrics.noData")}
            </div>
          </div>

          {/* SpO2 */}
          <div className="flex flex-col border-l border-zinc-800/80 pl-2">
            <div className="flex items-center gap-1 text-zinc-500">
              <Droplet className="h-3.5 w-3.5 text-sky-400" aria-hidden />
              <span className="text-[10px] uppercase tracking-wide">
                {t("live:biometrics.spo2Label")}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-2xl font-semibold tabular-nums text-zinc-50 leading-none">
                {latestSpo2 != null ? Math.round(latestSpo2) : "—"}
              </span>
              <span className="text-[10px] text-zinc-500">%</span>
            </div>
            <div className="mt-1 flex h-6 items-center gap-1">
              {latestHrv != null ? (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-400 ring-1 ring-zinc-800">
                  <Activity className="h-3 w-3 text-emerald-400" aria-hidden />
                  <span className="tabular-nums">{Math.round(latestHrv)}</span>
                  <span>ms</span>
                </span>
              ) : (
                <span className="text-[10px] text-zinc-600">
                  {t("live:biometrics.hrvNoData")}
                </span>
              )}
            </div>
            <div className="text-[9px] uppercase text-zinc-600">
              {t("live:biometrics.hrvLabel")}
            </div>
          </div>

          {/* Readiness / Sleep */}
          <div className="flex flex-col border-l border-zinc-800/80 pl-2">
            <div className="flex items-center gap-1 text-zinc-500">
              <Moon className="h-3.5 w-3.5 text-indigo-300" aria-hidden />
              <span className="text-[10px] uppercase tracking-wide">
                {t("live:biometrics.readinessLabel")}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1">
              <span className="text-2xl font-semibold tabular-nums text-zinc-50 leading-none">
                {readiness != null ? readiness.score : "—"}
              </span>
              <span className="text-[10px] text-zinc-500">/100</span>
            </div>
            <div className="mt-1 h-6 flex flex-col justify-center gap-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                <div
                  className={cn("h-full transition-all", readinessColor)}
                  style={{ width: `${readinessPct}%` }}
                />
              </div>
              <div className="text-[9px] uppercase text-zinc-600">
                {t("live:biometrics.sleepShort", { value: sleepDisplay, unit: sleepUnit })}
              </div>
            </div>
          </div>
        </div>
      </button>

      <HealthDetailDrawer
        open={open}
        onOpenChange={setOpen}
        compactState={state}
      />
    </>
  );
}
