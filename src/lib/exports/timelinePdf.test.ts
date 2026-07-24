import { describe, expect, it } from "vitest";

import { deriveExportRange } from "./timelinePdf";

describe("deriveExportRange", () => {
  it("returns fallback when nothing selected", () => {
    expect(
      deriveExportRange([], { fromDate: "2026-01-01", toDate: "2026-01-31" }),
    ).toEqual({ fromDate: "2026-01-01", toDate: "2026-01-31" });
  });

  it("returns min/max of selection regardless of input order", () => {
    expect(
      deriveExportRange(["2026-03-04", "2026-02-01", "2026-04-15"], {
        fromDate: "1970-01-01",
        toDate: "1970-01-02",
      }),
    ).toEqual({ fromDate: "2026-02-01", toDate: "2026-04-15" });
  });

  it("handles a single-day selection", () => {
    expect(
      deriveExportRange(["2026-05-26"], {
        fromDate: "x",
        toDate: "y",
      }),
    ).toEqual({ fromDate: "2026-05-26", toDate: "2026-05-26" });
  });
});
