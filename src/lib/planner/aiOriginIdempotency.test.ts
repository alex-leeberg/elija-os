import { describe, expect, it } from "vitest";

import {
  buildOriginPrefix,
  buildOriginTag,
  matchesOrigin,
  parseOriginTag,
} from "./aiOriginIdempotency";

describe("buildOriginTag", () => {
  it("formats as ai:<cronName>:<planDate>", () => {
    expect(buildOriginTag("rolling-horizon", "2026-05-22")).toBe(
      "ai:rolling-horizon:2026-05-22",
    );
  });

  it("rejects malformed plan dates", () => {
    expect(() => buildOriginTag("rolling-horizon", "2026-5-22")).toThrow(/invalid planDate/);
    expect(() => buildOriginTag("rolling-horizon", "tomorrow")).toThrow(/invalid planDate/);
  });
});

describe("buildOriginPrefix", () => {
  it("is the prefix shared across all dates for a cron", () => {
    expect(buildOriginPrefix("proactive-prep")).toBe("ai:proactive-prep:");
    expect(buildOriginTag("proactive-prep", "2026-05-22")).toMatch(
      new RegExp("^" + buildOriginPrefix("proactive-prep")),
    );
  });
});

describe("matchesOrigin", () => {
  it("matches when metadata.origin starts with the cron prefix", () => {
    expect(matchesOrigin({ origin: "ai:rolling-horizon:2026-05-22" }, "rolling-horizon")).toBe(
      true,
    );
  });
  it("rejects a different cron", () => {
    expect(matchesOrigin({ origin: "ai:proactive-prep:2026-05-22" }, "rolling-horizon")).toBe(
      false,
    );
  });
  it("tolerates null / non-object / missing origin", () => {
    expect(matchesOrigin(null, "rolling-horizon")).toBe(false);
    expect(matchesOrigin(undefined, "rolling-horizon")).toBe(false);
    expect(matchesOrigin("string", "rolling-horizon")).toBe(false);
    expect(matchesOrigin({}, "rolling-horizon")).toBe(false);
    expect(matchesOrigin({ origin: 42 }, "rolling-horizon")).toBe(false);
  });
});

describe("parseOriginTag", () => {
  it("round-trips with buildOriginTag", () => {
    const tag = buildOriginTag("adaptive-replanning", "2026-05-22");
    expect(parseOriginTag(tag)).toEqual({
      cronName: "adaptive-replanning",
      planDate: "2026-05-22",
    });
  });
  it("returns null for malformed tags", () => {
    expect(parseOriginTag("manual:something:2026-05-22")).toBeNull();
    expect(parseOriginTag("ai:cron")).toBeNull();
    expect(parseOriginTag("ai:cron:not-a-date")).toBeNull();
  });
});
