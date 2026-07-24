import { describe, expect, it } from "vitest";

import type { DayTemplate } from "@/server/dayTemplates.server";
import {
  computeAutoDayType,
  pickTemplateForWeekdayAndType,
  weekdayKeyForIsoDate,
} from "./dayResolver.server";

function tpl(partial: Partial<DayTemplate> & { id: string }): DayTemplate {
  return {
    id: partial.id,
    familyId: partial.familyId ?? "fam",
    name: partial.name ?? `Template ${partial.id}`,
    description: null,
    defaultWeekdays: partial.defaultWeekdays ?? "mon,tue,wed,thu,fri",
    dayType: partial.dayType ?? "standard",
    isActive: partial.isActive ?? true,
    blocks: [],
  };
}

describe("weekdayKeyForIsoDate", () => {
  it("maps fixed dates to the right weekday key regardless of host TZ", () => {
    expect(weekdayKeyForIsoDate("2026-06-08")).toBe("mon");
    expect(weekdayKeyForIsoDate("2026-06-09")).toBe("tue");
    expect(weekdayKeyForIsoDate("2026-06-10")).toBe("wed");
    expect(weekdayKeyForIsoDate("2026-06-13")).toBe("sat");
    expect(weekdayKeyForIsoDate("2026-06-14")).toBe("sun");
  });
});

describe("computeAutoDayType", () => {
  it("returns standard when no calendar row exists", () => {
    expect(computeAutoDayType(null)).toBe("standard");
  });

  it("maps public_holiday to the configured auto-holiday tag (default holiday_home)", () => {
    expect(computeAutoDayType({ kind: "public_holiday" })).toBe("holiday_home");
  });

  it("maps school_holiday to the configured auto-holiday tag", () => {
    expect(computeAutoDayType({ kind: "school_holiday" })).toBe("holiday_home");
  });

  it("respects an alternate auto-holiday preference", () => {
    expect(computeAutoDayType({ kind: "public_holiday" }, "holiday_trip")).toBe(
      "holiday_trip",
    );
  });

  it("returns standard for explicit 'regular' calendar rows", () => {
    expect(computeAutoDayType({ kind: "regular" })).toBe("standard");
  });
});

describe("pickTemplateForWeekdayAndType", () => {
  const monStandard = tpl({ id: "mo-school", defaultWeekdays: "mon", dayType: "standard" });
  const wedStandard = tpl({ id: "we-school", defaultWeekdays: "wed", dayType: "standard" });
  const holidayHome = tpl({
    id: "ferien-home",
    defaultWeekdays: "mon,tue,wed,thu,fri,sat,sun",
    dayType: "holiday_home",
  });
  const standardFallback = tpl({
    id: "std-fallback",
    defaultWeekdays: "",
    dayType: "standard",
  });
  const inactive = tpl({
    id: "tu-inactive",
    defaultWeekdays: "tue",
    dayType: "standard",
    isActive: false,
  });

  it("returns the weekday-matching template for a standard day", () => {
    const out = pickTemplateForWeekdayAndType(
      [monStandard, wedStandard, holidayHome],
      "wed",
      "standard",
    );
    expect(out?.id).toBe("we-school");
  });

  it("respects the dayType — holiday_home is not satisfied by a Standard template", () => {
    const out = pickTemplateForWeekdayAndType(
      [monStandard, wedStandard, holidayHome],
      "wed",
      "holiday_home",
    );
    expect(out?.id).toBe("ferien-home");
  });

  it("falls back to any active template of the same dayType when no weekday match", () => {
    const out = pickTemplateForWeekdayAndType(
      [monStandard, standardFallback],
      "fri",
      "standard",
    );
    expect(out?.id).toBe("mo-school");
  });

  it("skips inactive templates", () => {
    const out = pickTemplateForWeekdayAndType([inactive], "tue", "standard");
    expect(out).toBeNull();
  });

  it("returns null when no template at all matches the dayType", () => {
    const out = pickTemplateForWeekdayAndType(
      [monStandard],
      "mon",
      "holiday_transit",
    );
    expect(out).toBeNull();
  });
});
