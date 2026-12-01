import { describe, expect, it } from "vitest";
import { parseKidSettingsPing } from "./kidSettingsChangeBus";

describe("kid settings ping", () => {
  it("keeps a valid bear appearance", () => {
    expect(parseKidSettingsPing({ bearPresence: "animated" })).toEqual({ bearPresence: "animated" });
  });
  it("falls back to the picture default for unknown values", () => {
    expect(parseKidSettingsPing({ bearPresence: "loud" })).toEqual({ bearPresence: "picture" });
  });
  it("ignores empty payloads", () => {
    expect(parseKidSettingsPing(null)).toEqual({});
  });
});
