import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { buildTimelineCsv } from "./timelineExport.server";

const Iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const ExportSchema = z.object({
  accessToken: z.string().min(1),
  fromDate: Iso,
  toDate: Iso,
  // Phase 6 — Optional explicit selection. When non-empty, wins over range.
  dayDates: z.array(Iso).max(1000).optional(),
});

export const exportTimelineCsvFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ExportSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const csv = await buildTimelineCsv({
      familyId: admin.familyId,
      fromDate: data.fromDate,
      toDate: data.toDate,
      dayDates: data.dayDates,
    });
    return { csv, fromDate: data.fromDate, toDate: data.toDate };
  });

// Ticket #1 — `exportTimelineMedicationsFn` now lives in its own file
// (`./timelineExportMedications.functions.ts`) to avoid an RPC-stub collision
// in the client bundle that crashed the Timeline route on render.
