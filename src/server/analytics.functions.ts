/**
 * analytics.functions — founder-only RPC over the cookieless analytics tables.
 *
 * Ingest deliberately does NOT live here: it is a raw HTTP endpoint
 * (`/api/public/analytics/collect`) so the browser can fire it with
 * `keepalive` while navigating away.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getAnalyticsOverview, type AnalyticsRange } from "./analytics.server";

const OverviewSchema = z.object({
  accessToken: z.string().min(1),
  range: z.enum(["24h", "7d", "30d"]).default("7d"),
});

export const fetchAnalyticsOverview = createServerFn({ method: "POST" })
  .inputValidator((data) => OverviewSchema.parse(data))
  .handler(async ({ data }) =>
    getAnalyticsOverview(data.accessToken, data.range as AnalyticsRange),
  );
