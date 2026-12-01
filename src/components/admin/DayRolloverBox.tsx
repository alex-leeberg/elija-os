/**
 * DayRolloverBox — "Tageswechsel" box under the last card of the live day.
 *
 * Answers three questions a parent kept having to guess:
 *   1. Which day am I looking at, and when does it flip? (03:00 Berlin)
 *   2. What is already planned for tomorrow? (template + item count)
 *   3. Can I end the day early and see tomorrow now?
 *
 * The skip is a DISPLAY look-ahead only (see dayRollover.server.ts): today's
 * day row is untouched, tomorrow is never re-dated, and the state expires by
 * itself once the real 03:00 rollover catches up.
 *
 * Demo tenants get the very same box, including countdown and controls; the
 * controls open the shared "the AI would take over here" drawer instead of
 * touching the curated day.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { CalendarClock, CalendarDays, Eraser, FastForward, Undo2 } from "lucide-react";

import {
  canSkipDay,
  msUntilNextRollover,
  splitDuration,
} from "@elija-os/core/planner/dayRollover";
import { berlinDateISO, berlinMinutesOfDay } from "@/lib/time/berlinNow";
import { openDemoAiTeaser } from "@/lib/demo/aiTeaserStore";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { requestKidMessagesReload } from "@/lib/kid/kidMessagesBus";
import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import {
  DrawerNestedRoot,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { LiveSectionButton } from "@/components/admin/LiveSectionButton";
import { LiveControlList, LiveControlRow } from "@/components/admin/LiveControlRow";
import {
  getDayRolloverStateFn,
  setLiveDayOverrideFn,
} from "@/server/dayRollover.functions";

type State = Awaited<ReturnType<typeof getDayRolloverStateFn>>;

export function DayRolloverBox({
  /** The plan_date currently rendered by the live view. */
  planDate,
  onDayChange,
}: {
  planDate: string;
  onDayChange?: (nextDate: string | null) => void;
}) {
  const { t, i18n } = useTranslation(["live", "common"]);
  const loadState = useServerFn(getDayRolloverStateFn);
  const setOverride = useServerFn(setLiveDayOverrideFn);

  const [state, setState] = useState<State | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const next = (await loadState({ data: { accessToken } })) as State;
    setState(next);
  }, [loadState]);

  useEffect(() => {
    void refresh();
  }, [refresh, planDate]);

  // One tick a minute keeps the countdown honest without a render storm.
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const countdown = useMemo(() => {
    const { hours, minutes } = splitDuration(msUntilNextRollover(new Date(nowMs)));
    return { hours, minutes };
  }, [nowMs]);

  const dateLabel = useCallback(
    (dayKey: string) =>
      new Date(`${dayKey}T12:00:00Z`).toLocaleDateString(i18n.language, {
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
    [i18n.language],
  );

  if (!state) return null;

  const overrideActive = state.overrideDate != null && state.overrideDate === planDate;
  const decision = canSkipDay({
    isDemo: state.isDemo,
    tomorrowItemCount: state.tomorrow.itemCount,
    berlinMinutes: berlinMinutesOfDay(),
    overrideActive,
  });
  // The demo shows the SAME box with the SAME controls — the honest boundary
  // sits in one place only: tapping opens the "the AI would take over here"
  // drawer instead of re-dating the curated day.
  const isDemo = state.isDemo;

  const tomorrowLine =
    state.tomorrow.itemCount > 0
      ? state.tomorrow.templateName
        ? t("live:rollover.tomorrowWithTemplate", {
            template: state.tomorrow.templateName,
            count: state.tomorrow.itemCount,
          })
        : t("live:rollover.tomorrowCount", { count: state.tomorrow.itemCount })
      : isDemo
        ? t("live:rollover.demoHint")
        : t("live:rollover.tomorrowEmpty");

  return (
    <LiveSectionButton
      icon={<CalendarClock />}
      title={t("live:rollover.title")}
      status={tomorrowLine}
    >
    <div className="flex w-full flex-col items-center">
      <div className="glass-slate w-full overflow-hidden rounded-3xl px-4 py-2">
        <LiveControlList>
          <LiveControlRow
            icon={<CalendarClock className="h-5 w-5" />}
            title={
              overrideActive
                ? t("live:rollover.showingTomorrow", { date: dateLabel(planDate) })
                : t("live:rollover.showingToday", {
                    // Demo: curated day, labelled with the Berlin calendar date.
                    date: dateLabel(isDemo ? berlinDateISO() : planDate),
                  })
            }
            hint={t("live:rollover.countdown", {
              hours: countdown.hours,
              minutes: countdown.minutes,
            })}
          />

          <LiveControlRow
            icon={<CalendarDays className="h-5 w-5" />}
            title={tomorrowLine}
            hint={t("live:rollover.tomorrowHint")}
            wideControl
            control={<ViewTomorrowButton isDemo={isDemo} />}
          />

          {/* A day the parent cleared on purpose is never re-filled by the
              automation — say so instead of leaving them guessing. */}
          {!isDemo && state.tomorrow.isCleared ? (
            <LiveControlRow
              icon={<Eraser className="h-5 w-5" />}
              title={t("live:rollover.tomorrowClearedTitle")}
              hint={t("live:rollover.tomorrowClearedHint")}
            />
          ) : null}

          {!isDemo && overrideActive ? (
            <LiveControlRow
              icon={<Undo2 className="h-5 w-5" />}
              title={t("live:rollover.backToTodayTitle")}
              hint={t("live:rollover.backToTodayHint")}
              wideControl
              control={
                <AsyncButton
                  size="sm"
                  variant="secondary"
                  className="min-h-11 rounded-full px-4"
                  onClick={async () => {
                    const accessToken = await getFreshAccessToken();
                    if (!accessToken) throw new Error(t("live:rollover.notSignedIn"));
                    await setOverride({ data: { accessToken, overrideDate: null } });
                    await refresh();
                    onDayChange?.(null);
                    requestKidMessagesReload();
                  }}
                  successToast={t("live:rollover.backToTodayDone")}
                >
                  {t("live:rollover.backToToday")}
                </AsyncButton>
              }
            />
          ) : (
            <LiveControlRow
              icon={<FastForward className="h-5 w-5" />}
              title={t("live:rollover.loadTomorrowTitle")}
              hint={
                isDemo || decision.allowed
                  ? t("live:rollover.loadTomorrowHint")
                  : decision.reason === "no-plan"
                    ? t("live:rollover.loadTomorrowBlockedEmpty")
                    : t("live:rollover.loadTomorrowBlockedEarly")
              }
              wideControl
              control={
                <Button
                  size="sm"
                  className="min-h-11 rounded-full px-4"
                  disabled={!isDemo && !decision.allowed}
                  onClick={() => (isDemo ? openDemoAiTeaser() : setConfirmOpen(true))}
                >
                  {t("live:rollover.loadTomorrow")}
                </Button>
              }
            />
          )}
        </LiveControlList>
      </div>


      {/* One deliberate step before the jump: the parent should know that the
          running day is closed but stays in the log, and nothing is deleted. */}
      <DrawerNestedRoot open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DrawerContent className="px-5 pb-8 pt-2">
          <DrawerTitle className="text-lg font-semibold">
            {t("live:rollover.confirmTitle", { date: dateLabel(state.tomorrowKey) })}
          </DrawerTitle>
          <DrawerDescription className="mt-2 text-base leading-relaxed text-slate-700">
            {t("live:rollover.confirmBody")}
          </DrawerDescription>
          <div className="mt-5 flex flex-col gap-2">
            <AsyncButton
              className="min-h-12 w-full rounded-full"
              onClick={async () => {
                const accessToken = await getFreshAccessToken();
                if (!accessToken) throw new Error(t("live:rollover.notSignedIn"));
                await setOverride({
                  data: { accessToken, overrideDate: state.tomorrowKey },
                });
                await refresh();
                onDayChange?.(state.tomorrowKey);
                requestKidMessagesReload();
                setConfirmOpen(false);
              }}
              successToast={t("live:rollover.loadTomorrowDone")}
            >
              {t("live:rollover.confirmCta")}
            </AsyncButton>
            <Button
              variant="ghost"
              className="min-h-11 w-full rounded-full"
              onClick={() => setConfirmOpen(false)}
            >
              {t("common:cancel")}
            </Button>
          </div>
        </DrawerContent>
      </DrawerNestedRoot>
    </div>
    </LiveSectionButton>
  );
}

function ViewTomorrowButton({ isDemo }: { isDemo: boolean }) {
  const { t } = useTranslation(["live"]);
  const navigate = useNavigate();
  // /admin/plan/day opens on the "tomorrow" tab by default — no search param.
  return (
    <AsyncButton
      size="sm"
      variant="secondary"
      className="min-h-11 rounded-full px-4"
      onClick={async () => {
        if (isDemo) {
          openDemoAiTeaser();
          return;
        }
        await navigate({ to: "/admin/plan/day" });
      }}
    >
      {t("live:rollover.viewTomorrow")}
    </AsyncButton>
  );
}
