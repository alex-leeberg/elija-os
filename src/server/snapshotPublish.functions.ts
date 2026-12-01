import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type {
  SnapshotBundle,
  SnapshotPreview,
} from "@elija-os/core/snapshot/export";

import {
  exportSnapshotBundleForFamily,
  getSnapshotPreview,
} from "./snapshotPublish.server";

const AccessTokenSchema = z.object({
  accessToken: z.string().min(1),
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const getPublicDemoSnapshotPreview = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => {
    return getSnapshotPreview(data.accessToken, data.planDate) as unknown as SnapshotPreview & {
      sourcePlanDate: string | null;
      availableDates: Array<{ planDate: string; itemCount: number }>;
    };
  });

export const exportPublicDemoSnapshot = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<{ bundle: SnapshotBundle; preview: SnapshotPreview }> => {
    const result = await exportSnapshotBundleForFamily(data.accessToken, data.planDate);
    return result as unknown as { bundle: SnapshotBundle; preview: SnapshotPreview };
  });

