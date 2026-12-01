import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** After a parent creates/moves/ends a timed promise: keep the plan in step. */
export const syncWishPromisePlanFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ familyId: z.string().uuid(), promiseId: z.string().uuid().optional() }).parse(input))
  .handler(async ({ data, context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = (context as any).supabase;
    const { data: allowed } = await sb.rpc("can_manage_family", { _family_id: data.familyId });
    if (!allowed) throw new Error("forbidden");
    const { syncPromiseIntoPlan, syncDuePromisesForDate } = await import("./wishPromisePlan.server");
    const { elijaDayKey } = await import("@/lib/time/berlinNow");
    if (data.promiseId) return { outcome: await syncPromiseIntoPlan(data.familyId, data.promiseId) };
    return { inserted: await syncDuePromisesForDate(data.familyId, elijaDayKey()) };
  });
