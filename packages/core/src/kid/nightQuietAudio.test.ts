import { describe, it, expect } from "vitest";
import { nightQuietAudio, nightAllowsTrigger } from "./nightMode";

const base = { adultMode: false, voiceEnabled: true };
describe("quiet night audio", () => {
  it("silences the bear while the night sleeps and while it is paused", () => {
    expect(nightQuietAudio({ ...base, nightActive: true, paused: false }).bearSilent).toBe(true);
    expect(nightQuietAudio({ ...base, nightActive: true, paused: true }).bearSilent).toBe(true);
  });
  it("blocks every bear announcement at night", () => {
    for (const t of ["announce", "done", "soon", "ask", "tap", "system", "dayDone"]) expect(nightAllowsTrigger(true, t)).toBe(false);
  });
  it("lets talker sentences through at night", () => {
    expect(nightAllowsTrigger(true, "talker")).toBe(true);
    expect(nightAllowsTrigger(true, "childTap")).toBe(true);
  });
  it("mutes tactile sounds and caps speech at 50 % during the night", () => {
    const r = nightQuietAudio({ ...base, nightActive: true, paused: true });
    expect(r.tactileMuted).toBe(true);
    expect(r.speechCap).toBe(0.5);
  });
  it("keeps the screen dimmed only while paused", () => {
    expect(nightQuietAudio({ ...base, nightActive: true, paused: true }).dimmed).toBe(true);
    expect(nightQuietAudio({ ...base, nightActive: true, paused: false }).dimmed).toBe(false);
  });
  it("restores the day after release", () => {
    const r = nightQuietAudio({ ...base, nightActive: false, paused: false });
    expect(r).toEqual({ bearSilent: false, tactileMuted: false, speechCap: 1, dimmed: false });
  });
});
