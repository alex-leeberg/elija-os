import { describe, expect, it, vi } from "vitest";

import { runSingleFlight, type SingleFlightSlot } from "./singleFlight";

describe("single flight", () => {
  it("coalesces parallel requests and allows a later retry", async () => {
    const slot: SingleFlightSlot<string> = { current: null };
    const task = vi.fn(async () => "saved");

    const first = runSingleFlight(slot, task);
    const second = runSingleFlight(slot, task);
    expect(first).toBe(second);
    await expect(first).resolves.toBe("saved");
    expect(task).toHaveBeenCalledTimes(1);

    await runSingleFlight(slot, task);
    expect(task).toHaveBeenCalledTimes(2);
  });

  it("releases the slot after failure", async () => {
    const slot: SingleFlightSlot<string> = { current: null };
    const task = vi.fn().mockRejectedValueOnce(new Error("save failed")).mockResolvedValue("saved");
    await expect(runSingleFlight(slot, task)).rejects.toThrow("save failed");
    await expect(runSingleFlight(slot, task)).resolves.toBe("saved");
    expect(task).toHaveBeenCalledTimes(2);
  });
});