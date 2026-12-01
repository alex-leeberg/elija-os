import { describe, expect, it } from "vitest";
import { talkSendTarget, talkWheelHomeSlot, talkWheelLogical, talkWheelRecenter, talkWheelSlots } from "./talkWheel";

describe("talk wheel", () => {
  it("does not loop with one or two entries", () => {
    expect(talkWheelSlots(1)).toEqual([0]);
    expect(talkWheelSlots(2)).toEqual([0, 1]);
    expect(talkWheelRecenter(0, 2)).toBeNull();
  });
  it("loops from three entries so the last shows above the first", () => {
    const slots = talkWheelSlots(3);
    expect(slots).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2]);
    const home = talkWheelHomeSlot(0, 3);
    expect(slots[home - 1]).toBe(2);
  });
  it("recenters into the middle copy keeping the same entry", () => {
    expect(talkWheelRecenter(1, 3)).toBe(4);
    expect(talkWheelRecenter(7, 3)).toBe(4);
    expect(talkWheelRecenter(4, 3)).toBeNull();
    expect(talkWheelLogical(7, 3)).toBe(1);
  });
  it("centred favourite (record + one favourite) selects the favourite", () => {
    expect(talkWheelLogical(1, 2)).toBe(1);
    expect(talkWheelLogical(talkWheelHomeSlot(1, 4), 4)).toBe(1);
  });
  it("a centred favourite can be sent without a new recording", () => {
    expect(talkSendTarget(1, 1, false)).toBe("favorite");
    expect(talkSendTarget(2, 2, true)).toBe("favorite");
  });
  it("the record bubble needs a recording", () => {
    expect(talkSendTarget(0, 1, false)).toBeNull();
    expect(talkSendTarget(0, 1, true)).toBe("clip");
  });
  it("an index past the favourites sends nothing", () => {
    expect(talkSendTarget(3, 2, true)).toBeNull();
  });
});
