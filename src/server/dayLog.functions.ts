/**
 * dayLog.functions — the day's log entries for the live plan and the history.
 *
 * One entry point for both surfaces: whatever the live plan learns to show, the
 * history shows too, because there is only one reader behind it.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { DayLogChip } from "@elija-os/core/dayFeed/logChip";

const ListSchema = z.object({
  accessToken: z.string().min(1),
  /** Elija day key (YYYY-MM-DD); defaults to the family's live day. */
  dayKey: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const listDayLogFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }): Promise<{ dayKey: string; chips: DayLogChip[] }> => {
    const { getVerifiedAdminFamily } = await import("./plannerSync.server");
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { resolveFamilyLiveDay } = await import("./dayRollover.server");
    const live = await resolveFamilyLiveDay(admin.familyId);
    const dayKey = data.dayKey ?? live.dayKey;
    const pulledForwardAt = dayKey === live.dayKey ? live.pulledForwardAt : null;

    const { getTalkSymbolMap } = await import("./talkSymbols.server");
    // A missing picture must never cost the whole protocol.
    const pictures = await getTalkSymbolMap(data.accessToken)
      .then((res) => res.pictures)
      .catch(() => ({}));

    const { loadDayLogChips } = await import("./dayLog.server");
    return { dayKey, chips: await loadDayLogChips(admin.familyId, dayKey, pictures, pulledForwardAt) };
  });
