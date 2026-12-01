import { describe, expect, it } from "vitest";

import {
  TALK_INTERPRETER_MAX_SUGGESTIONS,
  buildTalkSuggestions,
  isInterpreterEnabled,
} from "./talkInterpreter";

const now = new Date("2026-03-10T18:00:00Z");

function taps(phraseId: string, count: number, hourIso = "2026-03-09T14:00:00Z") {
  return Array.from({ length: count }, () => ({ phraseId, at: hourIso }));
}

describe("buildTalkSuggestions", () => {
  it("stays silent below the threshold", () => {
    expect(buildTalkSuggestions(taps("body.tooLoud", 2), now)).toEqual([]);
  });

  it("counts a sensory pattern and keeps its evidence", () => {
    const result = buildTalkSuggestions(
      [...taps("body.tooLoud", 3), ...taps("body.tooBright", 1)],
      now,
    );
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ key: "sensoryLoad", count: 4 });
    expect(result[0]?.evidence).toEqual(["body.tooBright", "body.tooLoud"]);
  });

  it("names a peak hour only when the taps really cluster", () => {
    const clustered = buildTalkSuggestions(taps("body.break", 4), now);
    expect(clustered[0]?.peakHour).toBe(new Date("2026-03-09T14:00:00Z").getHours());
    const spread = buildTalkSuggestions(
      [
        { phraseId: "body.break", at: "2026-03-09T06:00:00Z" },
        { phraseId: "body.break", at: "2026-03-09T11:00:00Z" },
        { phraseId: "body.tired", at: "2026-03-09T16:00:00Z" },
      ],
      now,
    );
    expect(spread[0]?.peakHour).toBeNull();
  });

  it("ignores taps outside the window and in the future", () => {
    expect(
      buildTalkSuggestions(
        [...taps("body.tooLoud", 3, "2026-01-01T10:00:00Z"), ...taps("body.tooLoud", 2, "2026-04-01T10:00:00Z")],
        now,
      ),
    ).toEqual([]);
  });

  it("reacts to two explicit help requests", () => {
    expect(buildTalkSuggestions(taps("wrong.help", 2), now)[0]?.key).toBe("askedForHelp");
  });

  it("shows the strongest patterns first and caps the list", () => {
    const result = buildTalkSuggestions(
      [
        ...taps("body.tooLoud", 9),
        ...taps("body.break", 7),
        ...taps("wrong.help", 5),
        ...taps("repair.misunderstood", 3),
      ],
      now,
    );
    expect(result).toHaveLength(TALK_INTERPRETER_MAX_SUGGESTIONS);
    expect(result.map((s) => s.key)).toEqual(["sensoryLoad", "needsBreak", "askedForHelp"]);
  });
});

describe("family switch", () => {
  it("is on by default and off when the family says so", () => {
    expect(isInterpreterEnabled(null)).toBe(true);
    expect(isInterpreterEnabled({})).toBe(true);
    expect(isInterpreterEnabled({ talker_interpreter: false })).toBe(false);
    expect(isInterpreterEnabled({ talker_interpreter: true })).toBe(true);
  });
});
