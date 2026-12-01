import { describe, expect, it } from "vitest";
import { messagePillTone, planMessagePill } from "./messagePill";

describe("planMessagePill", () => {
  it("voice-only sentence shows play and mute directly", () => {
    expect(planMessagePill(["mute", "play"])).toEqual({ inline: ["play", "mute"], menu: [] });
  });
  it("activity wish shows the picture, the rest behind more", () => {
    expect(planMessagePill(["play", "mute", "queue", "picture"])).toEqual({ inline: ["picture"], menu: ["queue", "play", "mute"] });
  });
  it("food wish shows the picture, logging first in the menu", () => {
    expect(planMessagePill(["picture", "play", "mute", "log"])).toEqual({ inline: ["picture"], menu: ["log", "play", "mute"] });
  });
  it("energy booking replaces the picture, undo leads the menu", () => {
    expect(planMessagePill(["picture", "energy", "undoEnergy", "log", "play", "mute"])).toEqual({ inline: ["energy"], menu: ["undoEnergy", "log", "play", "mute"] });
  });
  it("food without voice still opens a menu to log it", () => {
    expect(planMessagePill(["picture", "log"])).toEqual({ inline: ["picture"], menu: ["log"] });
  });
  it("never more than two inline slots", () => {
    expect(planMessagePill(["picture", "queue", "play", "mute"]).inline.length).toBeLessThanOrEqual(2);
  });
});

describe("messagePillTone", () => {
  it("energy beats the logged meal", () => {
    expect(messagePillTone({ energyPoints: 18, logged: true })).toBe("energyPlus");
    expect(messagePillTone({ energyPoints: -12, logged: false })).toBe("energyMinus");
  });
  it("logged meal without energy is the light green", () => {
    expect(messagePillTone({ energyPoints: null, logged: true })).toBe("logged");
    expect(messagePillTone({ energyPoints: null, logged: false })).toBe("neutral");
  });
});

describe("wish answers", () => {
  it("promise actions live in the menu after queue", async () => {
    const { planMessagePill, messagePillTone } = await import("./messagePill");
    expect(planMessagePill(["picture", "queue", "later", "future", "play", "mute"]).menu).toEqual(["queue", "later", "future", "play", "mute"]);
    expect(messagePillTone({ energyPoints: null, logged: false, promise: "timer" })).toBe("later");
    expect(messagePillTone({ energyPoints: null, logged: false, promise: "day" })).toBe("future");
    expect(messagePillTone({ energyPoints: null, logged: false, queued: true, promise: "day" })).toBe("queued");
  });
});
