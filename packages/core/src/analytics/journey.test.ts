import { describe, expect, it } from "vitest";

import {
  buildFunnel,
  buildJourneys,
  hourHistogram,
  topBy,
  type RawEventRow,
} from "./journey";

function row(partial: Partial<RawEventRow> & { occurredAt: string; event: string }): RawEventRow {
  return {
    path: "/",
    visitorHash: "v1",
    sessionRef: null,
    city: null,
    country: null,
    device: null,
    locale: null,
    referrerHost: null,
    utmSource: null,
    props: null,
    ...partial,
  };
}

describe("buildJourneys", () => {
  it("groups one session thread in chronological order", () => {
    const journeys = buildJourneys([
      row({ occurredAt: "2026-09-01T10:00:10Z", event: "view_switched_kid", sessionRef: "s1" }),
      row({ occurredAt: "2026-09-01T10:00:00Z", event: "pageview", sessionRef: "s1", city: "Hamburg" }),
    ]);
    expect(journeys).toHaveLength(1);
    expect(journeys[0]!.steps.map((s) => s.event)).toEqual(["pageview", "view_switched_kid"]);
    expect(journeys[0]!.durationSeconds).toBe(10);
    expect(journeys[0]!.city).toBe("Hamburg");
    expect(journeys[0]!.eventCount).toBe(2);
  });

  it("splits the same visitor after a 30 minute gap", () => {
    const journeys = buildJourneys([
      row({ occurredAt: "2026-09-01T10:00:00Z", event: "pageview" }),
      row({ occurredAt: "2026-09-01T11:00:00Z", event: "pageview" }),
    ]);
    expect(journeys).toHaveLength(2);
    // Newest first.
    expect(journeys[0]!.startedAt).toBe("2026-09-01T11:00:00Z");
  });

  it("keeps different visitors apart and honours the limit", () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      row({ occurredAt: `2026-09-01T10:0${i}:00Z`, event: "pageview", visitorHash: `v${i}` }),
    );
    expect(buildJourneys(rows)).toHaveLength(5);
    expect(buildJourneys(rows, 2)).toHaveLength(2);
  });
});

describe("buildFunnel", () => {
  it("counts distinct visitors per stage", () => {
    const stages = buildFunnel([
      row({ occurredAt: "2026-09-01T10:00:00Z", event: "pageview", visitorHash: "a" }),
      row({ occurredAt: "2026-09-01T10:00:01Z", event: "pageview", visitorHash: "a" }),
      row({ occurredAt: "2026-09-01T10:00:02Z", event: "pageview", visitorHash: "b" }),
      row({ occurredAt: "2026-09-01T10:00:03Z", event: "pricing_opened", visitorHash: "b" }),
    ]);
    expect(stages[0]).toEqual({ event: "pageview", visitors: 2 });
    expect(stages.find((s) => s.event === "pricing_opened")!.visitors).toBe(1);
    expect(stages.find((s) => s.event === "checkout_started")!.visitors).toBe(0);
  });
});

describe("hourHistogram", () => {
  it("buckets in Berlin time, not UTC", () => {
    const buckets = hourHistogram([row({ occurredAt: "2026-09-01T22:30:00Z", event: "pageview" })]);
    // 22:30 UTC in September Berlin (UTC+2) is midnight the next day.
    expect(buckets[0]).toBe(1);
    expect(buckets[22]).toBe(0);
  });
});

describe("topBy", () => {
  it("ranks by hits with distinct visitor counts", () => {
    const result = topBy(
      [
        row({ occurredAt: "2026-09-01T10:00:00Z", event: "pageview", path: "/", visitorHash: "a" }),
        row({ occurredAt: "2026-09-01T10:00:01Z", event: "pageview", path: "/", visitorHash: "a" }),
        row({
          occurredAt: "2026-09-01T10:00:02Z",
          event: "pageview",
          path: "/science",
          visitorHash: "b",
        }),
      ],
      (r) => r.path,
    );
    expect(result[0]).toEqual({ label: "/", count: 2, visitors: 1 });
    expect(result[1]).toEqual({ label: "/science", count: 1, visitors: 1 });
  });
});
