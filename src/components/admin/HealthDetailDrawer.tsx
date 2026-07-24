import { useEffect, useState } from "react";
import {
  Heart,
  Droplet,
  Activity,
  Moon,
  Brain,
  Settings as SettingsIcon,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getLiveBiometricsDetailFn } from "@/server/biometricsLive.functions";
import type { LiveBiometricsState, LiveBiometricsDetail } from "@/server/biometricsLive.server";

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function formatDay(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString([], { weekday: "short" });
  } catch {
    return iso.slice(5);
  }
}

export function HealthDetailDrawer({
  open,
  onOpenChange,
  compactState,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  compactState: LiveBiometricsState;
}) {
  const { t } = useTranslation(["live"]);
  const fetchDetail = useServerFn(getLiveBiometricsDetailFn);
  const [detail, setDetail] = useState<LiveBiometricsDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const r = (await fetchDetail({ data: { accessToken } })) as LiveBiometricsDetail;
        if (!cancelled) setDetail(r);
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, fetchDetail]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="bg-zinc-950 text-zinc-100 border-zinc-800 max-h-[88vh]">
        <DrawerHeader>
          <DrawerTitle className="text-zinc-50">
            {t("live:biometrics.drawer.title")}
          </DrawerTitle>
          <DrawerDescription className="text-zinc-400">
            {t("live:biometrics.drawer.description")}
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex-1 overflow-y-auto px-4 pb-6">
          {/* "Now" snapshot */}
          <div className="grid grid-cols-4 gap-2 rounded-xl bg-zinc-900/60 p-3 ring-1 ring-zinc-800">
            <Stat
              icon={<Heart className="h-4 w-4 text-rose-400" />}
              value={compactState.latestBpm != null ? Math.round(compactState.latestBpm) : "—"}
              unit={t("live:biometrics.bpm")}
              caption={formatTime(compactState.latestAt)}
            />
            <Stat
              icon={<Droplet className="h-4 w-4 text-sky-400" />}
              value={compactState.latestSpo2 != null ? Math.round(compactState.latestSpo2) : "—"}
              unit="%"
              caption={formatTime(compactState.latestSpo2At)}
            />
            <Stat
              icon={<Activity className="h-4 w-4 text-emerald-400" />}
              value={compactState.latestHrv != null ? Math.round(compactState.latestHrv) : "—"}
              unit="ms"
              caption={formatTime(compactState.latestHrvAt)}
            />
            <Stat
              icon={<Moon className="h-4 w-4 text-indigo-300" />}
              value={compactState.readiness != null ? compactState.readiness.score : "—"}
              unit="/100"
              caption={
                compactState.readiness != null
                  ? t(`live:biometrics.cap.${compactState.readiness.cap}`)
                  : "—"
              }
            />
          </div>

          {/* Trends */}
          <Tabs defaultValue="hr" className="mt-4">
            <TabsList className="grid grid-cols-4 bg-zinc-900 ring-1 ring-zinc-800">
              <TabsTrigger value="hr" className="text-xs">
                {t("live:biometrics.drawer.hr")}
              </TabsTrigger>
              <TabsTrigger value="spo2" className="text-xs">
                {t("live:biometrics.drawer.spo2")}
              </TabsTrigger>
              <TabsTrigger value="hrv" className="text-xs">
                {t("live:biometrics.drawer.hrv")}
              </TabsTrigger>
              <TabsTrigger value="sleep" className="text-xs">
                {t("live:biometrics.drawer.sleep")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="hr" className="mt-3">
              <ChartFrame loading={loading} empty={!detail?.hr24h?.length}>
                <ResponsiveContainer width="100%" height={160}>
                  <LineChart data={detail?.hr24h ?? []}>
                    <XAxis dataKey="observedAt" hide />
                    <YAxis stroke="#71717a" fontSize={10} width={28} />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid #3f3f46",
                        fontSize: 12,
                      }}
                      labelFormatter={(v) => formatTime(String(v))}
                    />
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
              </ChartFrame>
            </TabsContent>

            <TabsContent value="spo2" className="mt-3">
              <ChartFrame loading={loading} empty={!detail?.spo224h?.length}>
                <ResponsiveContainer width="100%" height={160}>
                  <LineChart data={detail?.spo224h ?? []}>
                    <XAxis dataKey="observedAt" hide />
                    <YAxis
                      stroke="#71717a"
                      fontSize={10}
                      width={28}
                      domain={[85, 100]}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid #3f3f46",
                        fontSize: 12,
                      }}
                      labelFormatter={(v) => formatTime(String(v))}
                    />
                    <Line
                      type="monotone"
                      dataKey="pct"
                      stroke="#38bdf8"
                      strokeWidth={1.5}
                      dot={{ r: 2, fill: "#38bdf8" }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartFrame>
            </TabsContent>

            <TabsContent value="hrv" className="mt-3">
              <ChartFrame loading={loading} empty={!detail?.hrv14d?.length}>
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart data={detail?.hrv14d ?? []}>
                    <XAxis
                      dataKey="day"
                      stroke="#71717a"
                      fontSize={10}
                      tickFormatter={formatDay}
                    />
                    <YAxis stroke="#71717a" fontSize={10} width={28} />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid #3f3f46",
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="ms" fill="#34d399" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartFrame>
            </TabsContent>

            <TabsContent value="sleep" className="mt-3">
              <ChartFrame loading={loading} empty={!detail?.sleep7d?.length}>
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart data={detail?.sleep7d ?? []}>
                    <XAxis
                      dataKey="day"
                      stroke="#71717a"
                      fontSize={10}
                      tickFormatter={formatDay}
                    />
                    <YAxis stroke="#71717a" fontSize={10} width={28} />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid #3f3f46",
                        fontSize: 12,
                      }}
                      formatter={(v: number) => [`${Math.round(v / 60 * 10) / 10}h`, "sleep"]}
                    />
                    <Bar dataKey="minutes" fill="#a5b4fc" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartFrame>
            </TabsContent>
          </Tabs>

          {/* AI Learnings */}
          <div className="mt-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Brain className="h-4 w-4 text-violet-400" aria-hidden />
              {t("live:biometrics.drawer.learnings")}
            </div>
            {loading && !detail ? (
              <div className="rounded-xl border border-dashed border-zinc-800 p-4 text-xs text-zinc-500">
                {t("live:biometrics.drawer.loading")}
              </div>
            ) : detail?.learnings?.length ? (
              <ul className="space-y-2">
                {detail.learnings.map((l) => (
                  <li
                    key={l.id}
                    className="rounded-xl bg-zinc-900/60 p-3 ring-1 ring-zinc-800"
                  >
                    <div className="text-[10px] uppercase tracking-wide text-zinc-500">
                      {formatTime(l.occurredAt)} · {l.eventType ?? "thought"}
                    </div>
                    <div className="mt-1 text-sm text-zinc-200">{l.summary}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-800 p-4 text-xs text-zinc-500">
                {t("live:biometrics.drawer.learningsEmpty")}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between text-[11px] text-zinc-500">
            <span>
              {t("live:biometrics.drawer.lastSync", {
                time: formatTime(detail?.lastSyncAt ?? compactState.latestAt),
              })}
            </span>
            <Link
              to="/admin/settings"
              className="inline-flex items-center gap-1 text-zinc-300 hover:text-zinc-100"
            >
              <SettingsIcon className="h-3 w-3" aria-hidden />
              {t("live:biometrics.drawer.openSettings")}
            </Link>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function Stat({
  icon,
  value,
  unit,
  caption,
}: {
  icon: React.ReactNode;
  value: number | string;
  unit: string;
  caption: string;
}) {
  return (
    <div className="flex flex-col items-start">
      <div>{icon}</div>
      <div className="mt-1 flex items-baseline gap-0.5">
        <span className="text-lg font-semibold tabular-nums text-zinc-50 leading-none">
          {value}
        </span>
        <span className="text-[9px] text-zinc-500">{unit}</span>
      </div>
      <div className="text-[9px] uppercase text-zinc-600">{caption}</div>
    </div>
  );
}

function ChartFrame({
  loading,
  empty,
  children,
}: {
  loading: boolean;
  empty: boolean;
  children: React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="flex h-[160px] items-center justify-center rounded-lg border border-dashed border-zinc-800 text-xs text-zinc-500">
        …
      </div>
    );
  }
  if (empty) {
    return (
      <div className="flex h-[160px] items-center justify-center rounded-lg border border-dashed border-zinc-800 text-xs text-zinc-500">
        —
      </div>
    );
  }
  return <div className="rounded-lg bg-zinc-900/40 p-2 ring-1 ring-zinc-800">{children}</div>;
}
