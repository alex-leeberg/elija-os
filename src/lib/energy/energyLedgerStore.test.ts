import { beforeEach, describe, expect, it, vi } from "vitest";

import { getEnergyChipSnapshot } from "./ledgerChipStore";
import {
  __resetLedgerStore,
  getLedgerSnapshot,
  ledgerSubscriberCount,
  reloadLedger,
  setLedgerFetcher,
  setLedgerState,
  setLedgerPreview,
  subscribeLedger,
} from "./energyLedgerStore";

type State = Parameters<typeof setLedgerState>[1];

const stateFor = (charge: number) =>
  ({
    currentCharge: charge,
    endCharge: charge - 10,
    items: [{ id: "a", delta: -8, charge: charge - 8, label: "Schule" }],
  }) as unknown as State;

describe("energyLedgerStore", () => {
  beforeEach(() => __resetLedgerStore());

  it("fetches once for a date and shares the snapshot with every subscriber", async () => {
    const fetcher = vi.fn(async () => stateFor(90));
    setLedgerFetcher("2026-08-27", fetcher as never);
    const a = vi.fn();
    const b = vi.fn();
    subscribeLedger("2026-08-27", a);
    subscribeLedger("2026-08-27", b);
    await reloadLedger("2026-08-27");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getLedgerSnapshot("2026-08-27").state?.currentCharge).toBe(90);
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });

  it("keeps the chips while any subscriber is mounted (no ownership handover)", async () => {
    setLedgerFetcher("2026-08-27", (async () => stateFor(80)) as never);
    const stopCard = subscribeLedger("2026-08-27", () => {});
    const stopStrip = subscribeLedger("2026-08-27", () => {});
    await reloadLedger("2026-08-27");
    expect(getEnergyChipSnapshot().get("a")?.delta).toBe(-8);

    stopCard(); // the Live hero card unmounts on a tab switch
    expect(getEnergyChipSnapshot().get("a")?.delta).toBe(-8);
    expect(ledgerSubscriberCount("2026-08-27")).toBe(1);

    stopStrip();
    expect(getEnergyChipSnapshot().size).toBe(0);
  });

  it("notifies subscribers when the scroll prediction row changes, and only then", () => {
    const listener = vi.fn();
    subscribeLedger("2026-08-27", listener);
    const before = getLedgerSnapshot("2026-08-27");
    setLedgerPreview("2026-08-27", "a");
    setLedgerPreview("2026-08-27", "a");
    expect(listener).toHaveBeenCalledTimes(1);
    const after = getLedgerSnapshot("2026-08-27");
    expect(after.previewItemId).toBe("a");
    expect(after.previewPhase).toBe("now");
    expect(after).not.toBe(before);
  });

  it("notifies when only the prediction phase changes", () => {
    const listener = vi.fn();
    subscribeLedger("2026-08-27", listener);
    setLedgerPreview("2026-08-27", "a", "now");
    setLedgerPreview("2026-08-27", "a", "forecast");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getLedgerSnapshot("2026-08-27").previewPhase).toBe("forecast");
  });

  it("publishes a fresh snapshot when ledger state changes", () => {
    subscribeLedger("2026-08-27", () => {});
    const before = getLedgerSnapshot("2026-08-27");
    setLedgerState("2026-08-27", stateFor(75));
    const after = getLedgerSnapshot("2026-08-27");
    expect(after.state?.currentCharge).toBe(75);
    expect(after).not.toBe(before);
  });
});
