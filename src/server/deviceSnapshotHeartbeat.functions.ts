import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { recordDeviceSnapshotHeartbeat } from "./deviceSnapshotHeartbeat.server";

export const reportDeviceSnapshotFreshnessFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        deviceToken: z.string().min(8).max(256),
        slot: z.enum(["planner", "live"]),
        version: z.number().int().min(0).max(1_000_000_000),
      })
      .parse(input),
  )
  .handler(async ({ data }) => recordDeviceSnapshotHeartbeat(data));
