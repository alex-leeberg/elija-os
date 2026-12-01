/**
 * The server's upload gate and the browser's compressor must agree.
 *
 * History: the client compressed to at most 800 KB while the server only issued
 * tickets up to 300 KB, so every attempt to REPLACE an existing symbol picture
 * failed while fresh AI images (which never take that path) worked. This test
 * binds the two numbers together for good.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { IMAGE_PRESETS } from "@elija-os/core/images/compressImage";

describe("symbol upload size limit", () => {
  it("derives the server limit from the shared symbol preset", () => {
    const source = readFileSync("src/server/adminSymbols.server.ts", "utf8");
    expect(source).toContain("MAX_SYMBOL_IMAGE_BYTES = IMAGE_PRESETS.symbol.hardMaxBytes");
  });

  it("uses the same ceiling in the request validator", () => {
    const source = readFileSync("src/server/adminSymbols.functions.ts", "utf8");
    expect(source).not.toMatch(/fileSizeBytes[^\n]*300 \* 1024/);
    expect(source).toContain(
      "fileSizeBytes: z.number().int().positive().max(IMAGE_PRESETS.symbol.hardMaxBytes)",
    );
  });

  it("keeps a headroom the compressor can actually hit", () => {
    expect(IMAGE_PRESETS.symbol.hardMaxBytes).toBeGreaterThanOrEqual(
      IMAGE_PRESETS.symbol.targetBytes,
    );
  });
});
