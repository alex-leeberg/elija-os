import { describe, expect, it } from "vitest";

import {
  TALK_BOOKING_STEP,
  decideTalkEnergyBooking,
  talkBookingPoints,
} from "./talkEnergyBooking";

const now = new Date("2026-09-09T12:00:00.000Z");
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

describe("talkBookingPoints", () => {
  it("maps a hint onto one step of the shared ladder", () => {
    expect(talkBookingPoints({ delta: -1 })).toBe(-TALK_BOOKING_STEP);
    expect(talkBookingPoints({ delta: 1 })).toBe(TALK_BOOKING_STEP);
  });

  it("stays silent without a hint", () => {
    expect(talkBookingPoints(null)).toBeNull();
    expect(talkBookingPoints(undefined)).toBeNull();
    expect(talkBookingPoints({ delta: 0 })).toBeNull();
  });
});

describe("decideTalkEnergyBooking", () => {
  it("books a draining sentence immediately", () => {
    expect(
      decideTalkEnergyBooking({ hint: { delta: -1 }, phraseId: "body.tired", history: [], now }),
    ).toEqual({ status: "booked", points: -9 });
  });

  it("books support sentences on the plus side", () => {
    expect(
      decideTalkEnergyBooking({ hint: { delta: 1 }, phraseId: "feeling.empty", history: [], now }),
    ).toEqual({ status: "booked", points: 9 });
  });

  it("ignores sentences without energy meaning", () => {
    expect(
      decideTalkEnergyBooking({ hint: null, phraseId: "repair.other", history: [], now }),
    ).toEqual({ status: "none" });
  });

  it("blocks the same sentence inside 30 minutes", () => {
    expect(
      decideTalkEnergyBooking({
        hint: { delta: -1 },
        phraseId: "body.tired",
        history: [{ phraseId: "body.tired", at: minutesAgo(10) }],
        now,
      }),
    ).toEqual({ status: "throttled", reason: "cooldown" });
  });

  it("lets the same sentence book again after 30 minutes", () => {
    expect(
      decideTalkEnergyBooking({
        hint: { delta: -1 },
        phraseId: "body.tired",
        history: [{ phraseId: "body.tired", at: minutesAgo(31) }],
        now,
      }),
    ).toMatchObject({ status: "booked" });
  });

  it("caps the hour at three bookings", () => {
    const history = [
      { phraseId: "a", at: minutesAgo(5) },
      { phraseId: "b", at: minutesAgo(20) },
      { phraseId: "c", at: minutesAgo(50) },
    ];
    expect(
      decideTalkEnergyBooking({ hint: { delta: -1 }, phraseId: "d", history, now }),
    ).toEqual({ status: "throttled", reason: "hourly" });
  });

  it("does not count bookings older than an hour against the cap", () => {
    const history = [
      { phraseId: "a", at: minutesAgo(61) },
      { phraseId: "b", at: minutesAgo(90) },
      { phraseId: "c", at: minutesAgo(120) },
    ];
    expect(
      decideTalkEnergyBooking({ hint: { delta: -1 }, phraseId: "d", history, now }),
    ).toMatchObject({ status: "booked" });
  });
});
