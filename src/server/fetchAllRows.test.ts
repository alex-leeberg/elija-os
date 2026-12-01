import { describe, it, expect } from "vitest";
import { fetchAllRows } from "./fetchAllRows";

describe("fetchAllRows", () => {
  it("reads past the 1000-row cap (1174 pictures stay complete)", async () => {
    const rows = Array.from({ length: 1174 }, (_, i) => i);
    const { data } = await fetchAllRows(async (f, t) => ({ data: rows.slice(f, t + 1), error: null }));
    expect(data.length).toBe(1174);
  });
  it("throws instead of returning a half list when page 2 fails", async () => {
    const rows = Array.from({ length: 1000 }, (_, i) => i);
    await expect(
      fetchAllRows(async (f) => (f === 0 ? { data: rows, error: null } : { data: null, error: { message: "timeout" } })),
    ).rejects.toThrow(/timeout/);
  });
});
