/**
 * The instant-refresh ping is only worth anything if every artwork mutation
 * actually sends it. A missing call is invisible in the UI (the realtime tables
 * still catch up a beat later), so it is pinned here instead.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workbench = readFileSync(
  "src/components/admin/symbols/SymbolsWorkbench.tsx",
  "utf8",
);
const contract = readFileSync(
  "packages/core/src/symbols/thumbnailContract.ts",
  "utf8",
);

describe("symbols change broadcast", () => {
  it("is wired at every artwork mutation in the workbench", () => {
    // activate, reset override, upload, generate, reactivate, delete version,
    // queue generation, install-and-activate.
    const calls = workbench.match(/pingSymbolsChanged\(\)/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(8);
    expect(workbench).toContain("publishSymbolsChanged");
  });

  it("keeps list thumbnails sharp enough for parent cards and kid rows", () => {
    expect(contract).toMatch(/LIST_THUMBNAIL_WIDTH = 512/);
  });

  it("signs list URLs for a full day, so an all-day kid view keeps its images", () => {
    expect(contract).toMatch(/SIGNED_URL_TTL_SECONDS = 24 \* 60 \* 60/);
  });

  it("has no stray 256 px / 15 min thumbnail contract left in the symbol servers", () => {
    for (const file of [
      "src/server/adminSymbols.server.ts",
      "src/server/symbolCommunity.server.ts",
    ]) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("listThumbnailTransform()");
      expect(source).not.toMatch(/createSignedUrl\([^)]*15 \* 60/);
    }
  });
});
