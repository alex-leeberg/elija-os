import { createServerFn } from "@tanstack/react-start";

import { getElijaPreviewSnapshotInternal } from "./devPreview.server";

/**
 * DEV-ONLY: Returns the first family's planner snapshot for visual
 * development inside the Lovable Editor preview iframe. Production deploys
 * (`NODE_ENV=production`) return the local fallback — see `devPreview.server.ts`.
 */
export const getElijaPreviewSnapshot = createServerFn({ method: "GET" }).handler(
  async () => getElijaPreviewSnapshotInternal(),
);
