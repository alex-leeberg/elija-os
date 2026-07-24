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

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

export const getPublicDemoSnapshotPreview = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<SnapshotPreview> => {
    return getSnapshotPreview(data.accessToken) as unknown as SnapshotPreview;
  });

export const exportPublicDemoSnapshot = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<{ bundle: SnapshotBundle; preview: SnapshotPreview }> => {
    const result = await exportSnapshotBundleForFamily(data.accessToken);
    return result as unknown as { bundle: SnapshotBundle; preview: SnapshotPreview };
  });

