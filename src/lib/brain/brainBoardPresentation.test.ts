import { describe, expect, it } from "vitest";

import {
  formatBerlinDateTime,
  localizedAgentCopy,
  runStatusDescriptor,
  scheduleDescriptor,
} from "./brainBoardPresentation";

const module = {
  title: "Deutscher Titel",
  titleEn: "English title",
  description: "Deutsche Beschreibung",
  descriptionEn: "English description",
  whyItMatters: "Deutsche Verantwortung",
  whyItMattersEn: "English responsibility",
  isLlm: false,
};

describe("Brainboard presentation", () => {
  it("never leaks German copy into English", () => {
    expect(localizedAgentCopy(module, "en-US", { title: "Fallback", llm: "AI", deterministic: "Rule" })).toEqual({
      title: "English title",
      description: "English description",
      responsibility: "English responsibility",
    });
  });

  it("uses translated fallbacks for missing English copy", () => {
    expect(
      localizedAgentCopy(
        { ...module, titleEn: null, descriptionEn: null, whyItMattersEn: null },
        "en",
        { title: "Agent", llm: "AI fallback", deterministic: "Rule fallback" },
      ),
    ).toEqual({ title: "Agent", description: null, responsibility: "Rule fallback" });
  });

  it("maps backend statuses without exposing unknown values", () => {
    expect(runStatusDescriptor("success").key).toBe("brainboard:runStatus.success");
    expect(runStatusDescriptor("running").key).toBe("brainboard:runStatus.running");
    expect(runStatusDescriptor("unexpected-new-value").key).toBe("brainboard:runStatus.unknown");
  });

  it("describes common schedules without exposing cron", () => {
    expect(scheduleDescriptor("*/15 * * * *")).toEqual({
      key: "brainboard:schedule.everyMinutes",
      values: { count: 15 },
    });
    expect(scheduleDescriptor("0 11 * * *")).toEqual({
      key: "brainboard:schedule.dailyAt",
      values: { time: "11:00" },
    });
    expect(scheduleDescriptor("30 8 * * 1")).toEqual({
      key: "brainboard:schedule.weeklyAt1",
      values: { time: "08:30" },
    });
    expect(scheduleDescriptor("not-a-schedule")).toEqual({
      key: "brainboard:schedule.automatic",
    });
  });

  it("formats telemetry in Berlin time", () => {
    expect(formatBerlinDateTime("2026-09-19T00:40:14Z", "de")).toContain("02:40");
  });
});