/**
 * AnalyticsBoard — the founder's window into a cookieless stream.
 *
 * Everything here is aggregated and pseudonymous: a visitor is a daily-rotating
 * hash of IP + user agent, never a stored identifier on the device. That is
 * why the product needs no cookie banner, and why the journeys below say
 * "Besucher 7" instead of a name.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { GlassPanel } from "@/components/ui/glass-panel";
import { fetchAnalyticsOverview } from "@/server/analytics.functions";
import type { AnalyticsOverview, AnalyticsRange } from "@/server/analytics.server";

const RANGES: AnalyticsRange[] = ["24h", "7d", "30d"];

/** Journeys read in the founder's own wall-clock time, not UTC. */
const clockFormat = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  minute: "2-digit",
});

function berlinClock(iso: string): string {
  try {
    return clockFormat.format(new Date(iso));
  } catch {
    return "--:--";
  }
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <GlassPanel tone="slate" className="grid gap-1 p-4">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</span>
      <span className="text-2xl font-semibold text-slate-900">{value}</span>
    </GlassPanel>
  );
}

function CountedList({
  title,
  rows,
  emptyLabel,
}: {
  title: string;
  rows: Array<{ label: string; count: number; visitors: number }>;
  emptyLabel: string;
}) {
  return (
    <GlassPanel tone="slate" className="grid gap-2 p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-base text-slate-700">{emptyLabel}</p>
      ) : (
        <ul className="grid gap-1">
          {rows.map((row) => (
            <li key={row.label} className="flex items-baseline justify-between gap-3">
              <span className="truncate text-base text-slate-800">{row.label}</span>
              <span className="shrink-0 text-base font-semibold text-slate-900">
                {row.count}
                <span className="ml-1 text-sm font-normal text-slate-600">/ {row.visitors}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}

function HourBars({ hours, title }: { hours: number[]; title: string }) {
  const max = Math.max(1, ...hours);
  return (
    <GlassPanel tone="slate" className="grid gap-2 p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">{title}</h3>
      <div className="flex h-24 items-end gap-[3px]" aria-hidden>
        {hours.map((value, hour) => (
          <div
            key={hour}
            className="flex-1 rounded-t bg-primary/70"
            style={{ height: `${Math.round((value / max) * 100)}%`, minHeight: value > 0 ? 3 : 1 }}
          />
        ))}
      </div>
      <div className="flex justify-between text-sm text-slate-600">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
    </GlassPanel>
  );
}

export function AnalyticsBoard({
  getAccessToken,
}: {
  getAccessToken: () => Promise<string | null>;
}) {
  const { t } = useTranslation(["settings"]);
  const [range, setRange] = useState<AnalyticsRange>("7d");
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (nextRange: AnalyticsRange) => {
      setLoading(true);
      setFailed(false);
      try {
        const accessToken = await getAccessToken();
        if (!accessToken) return;
        const result = (await fetchAnalyticsOverview({
          data: { accessToken, range: nextRange },
        })) as unknown as AnalyticsOverview;
        setData(result);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [getAccessToken],
  );

  useEffect(() => {
    void load(range);
  }, [load, range]);

  const empty = t("settings:analytics.empty");

  return (
    <div className="grid gap-4">
      <GlassPanel tone="slate" className="grid gap-3 p-4">
        <p className="text-base leading-relaxed text-slate-700">
          {t("settings:analytics.privacyNote")}
        </p>
        <div className="flex flex-wrap gap-2">
          {RANGES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRange(value)}
              aria-pressed={range === value}
              className={
                range === value
                  ? "inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
                  : "inline-flex min-h-11 items-center rounded-full border border-border glass-slate px-5 text-sm font-semibold text-slate-800"
              }
            >
              {t(`settings:analytics.range.${value}`)}
            </button>
          ))}
        </div>
      </GlassPanel>

      {failed ? <p className="text-base text-destructive">{t("settings:analytics.failed")}</p> : null}
      {loading && !data ? <p className="text-base text-slate-700">{t("settings:analytics.loading")}</p> : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={t("settings:analytics.visitors")} value={data.visitors} />
            <Stat label={t("settings:analytics.pageviews")} value={data.pageviews} />
            <Stat label={t("settings:analytics.demoSessions")} value={data.demoSessions} />
            <Stat label={t("settings:analytics.events")} value={data.events} />
          </div>

          <GlassPanel tone="slate" className="grid gap-2 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {t("settings:analytics.funnel")}
            </h3>
            <ul className="grid gap-1">
              {data.funnel.map((stage) => (
                <li key={stage.event} className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-base text-slate-800">
                    {t(`settings:analytics.event.${stage.event}`, { defaultValue: stage.event })}
                  </span>
                  <span className="text-base font-semibold text-slate-900">{stage.visitors}</span>
                </li>
              ))}
            </ul>
          </GlassPanel>

          <HourBars hours={data.hours} title={t("settings:analytics.hours")} />

          <div className="grid gap-3 md:grid-cols-2">
            <CountedList title={t("settings:analytics.pages")} rows={data.pages} emptyLabel={empty} />
            <CountedList title={t("settings:analytics.cities")} rows={data.cities} emptyLabel={empty} />
            <CountedList
              title={t("settings:analytics.countries")}
              rows={data.countries}
              emptyLabel={empty}
            />
            <CountedList
              title={t("settings:analytics.devices")}
              rows={data.devices}
              emptyLabel={empty}
            />
            <CountedList
              title={t("settings:analytics.referrers")}
              rows={data.referrers}
              emptyLabel={empty}
            />
            <CountedList
              title={t("settings:analytics.campaigns")}
              rows={data.campaigns}
              emptyLabel={empty}
            />
          </div>

          <CountedList
            title={t("settings:analytics.eventCounts")}
            rows={data.eventCounts.map((row) => ({
              ...row,
              label: t(`settings:analytics.event.${row.label}`, { defaultValue: row.label }),
            }))}
            emptyLabel={empty}
          />

          <GlassPanel tone="slate" className="grid gap-3 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {t("settings:analytics.journeys")}
            </h3>
            {data.journeys.length === 0 ? (
              <p className="text-base text-slate-700">{empty}</p>
            ) : (
              <ul className="grid gap-3">
                {data.journeys.map((journey, index) => (
                  <li key={journey.key} className="grid gap-1 border-t border-border/60 pt-3 first:border-0 first:pt-0">
                    <p className="text-base font-semibold text-slate-900">
                      {t("settings:analytics.visitorLabel", { number: index + 1 })}
                      <span className="ml-2 text-sm font-normal text-slate-600">
                        {[journey.city, journey.country].filter(Boolean).join(", ") ||
                          t("settings:analytics.unknownPlace")}
                      </span>
                    </p>
                    <ol className="grid gap-0.5">
                      {journey.steps.map((step, stepIndex) => (
                        <li key={`${step.occurredAt}-${stepIndex}`} className="text-base text-slate-700">
                          <span className="tabular-nums text-sm text-slate-600">{berlinClock(step.occurredAt)}</span>{" "}
                          {t(`settings:analytics.event.${step.event}`, { defaultValue: step.event })}
                          {step.path ? (
                            <span className="text-sm text-slate-600"> · {step.path}</span>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>

          {data.truncated ? (
            <p className="text-base text-slate-700">{t("settings:analytics.truncated")}</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
