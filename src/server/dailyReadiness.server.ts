/**
 * getDailyReadiness — wraps loadDailyHealthContext + computeMorningReadiness
 * for any given day. Used by the History UI day pills and (later) by the
 * brain context summary.
 */
import { loadDailyHealthContext } from "@/lib/health/dailyHealthContext.server";
import {
  computeMorningReadiness,
  type ReadinessResult,
} from "@/lib/health/morningReadiness";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type DailyReadinessRow = {
  day: string;
  readiness: ReadinessResult | null;
  sleepMinutes: number | null;
  sleepScoreAvg: number | null;
  spo2NightAvg: number | null;
  spo2NightMin: number | null;
};

export async function getDailyReadiness(
  accessToken: string,
  days: string[],
): Promise<DailyReadinessRow[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const uniq = Array.from(new Set(days)).slice(0, 31);

  const rows = await Promise.all(
    uniq.map(async (day) => {
      const ctx = await loadDailyHealthContext(admin.familyId, day);
      const hasAnyHealth =
        ctx.sleep.sleepMinutes != null ||
        ctx.spo2NightAvg != null ||
        ctx.hrvMorningLast != null;
      const readiness = hasAnyHealth
        ? computeMorningReadiness({
            sleepMinutes: ctx.sleep.sleepMinutes,
            sleepScore: ctx.sleep.sleepScoreAvg,
            hrvLast: ctx.hrvMorningLast,
            hrvBaseline: ctx.hrvBaseline14d,
          })
        : null;
      return {
        day,
        readiness,
        sleepMinutes: ctx.sleep.sleepMinutes,
        sleepScoreAvg: ctx.sleep.sleepScoreAvg,
        spo2NightAvg: ctx.spo2NightAvg,
        spo2NightMin: ctx.spo2NightMin,
      } satisfies DailyReadinessRow;
    }),
  );
  return rows;
}
