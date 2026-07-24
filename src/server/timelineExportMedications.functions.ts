/**
 * Ticket #1 hotfix — isolated server function for the doctor-ready PDF's
 * detailed medications fetch.
 *
 * Lives in its own `.functions.ts` file so the TanStack server-fn Vite plugin
 * emits a guaranteed-unique RPC stub. Previously this fn shared a file (and
 * an identical hoisted Zod validator closure) with `exportTimelineCsvFn`,
 * which collided in the deployed client bundle and resolved to `undefined`,
 * crashing the entire Timeline route at `useServerFn(undefined)`.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { loadMedicationsForExport } from "./timelineExport.server";

const MedicationsExportSchema = z.object({
  accessToken: z.string().min(1),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dayDates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .max(1000)
    .optional(),
});

export const exportTimelineMedicationsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => MedicationsExportSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const medications = await loadMedicationsForExport({
      familyId: admin.familyId,
      fromDate: data.fromDate,
      toDate: data.toDate,
      dayDates: data.dayDates,
    });
    return { medications };
  });
