import { describe, expect, it } from "vitest";
import { fetchByIds } from "./fetchAllRows";

describe("fetchByIds", () => {
  it("dedupes, chunks large id lists and returns every row", async () => {
    const ids = Array.from({ length: 1200 }, (_, i) => `id${i}`);
    const chunks: number[] = [];
    const { data } = await fetchByIds([...ids, "id0", null], async (chunk, from, to) => {
      if (from === 0) chunks.push(chunk.length);
      return { data: chunk.slice(from, to + 1).map((id) => ({ id })), error: null };
    }, 500);
    expect(data).toHaveLength(1200);
    expect(chunks).toEqual([500, 500, 200]);
  });
  it("throws instead of returning a partial list", async () => {
    await expect(fetchByIds(["a"], async () => ({ data: null, error: { message: "x" } }))).rejects.toThrow();
  });
});
