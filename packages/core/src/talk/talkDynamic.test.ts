import { describe, expect, it } from "vitest";

import {
  TALK_DYNAMIC_MAX,
  parseTalkDynamicSlotKey,
  resolveTalkDynamicSentence,
  talkDynamicSentence,
  talkSlugify,
  selectFoodTiles,
  selectPeopleTiles,
  selectTopicTiles,
  talkDynamicSlotKey,
} from "./talkDynamic";

describe("food tiles", () => {
  it("groups by category, then alphabetically, and keeps all twelve", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({
      tag_key: `t${i}`,
      label: `Essen ${String(12 - i).padStart(2, "0")}`,
      category: i % 2 === 0 ? "b-warm" : "a-kalt",
    }));
    const tiles = selectFoodTiles(rows);
    expect(tiles).toHaveLength(12);
    expect(TALK_DYNAMIC_MAX).toBe(Number.POSITIVE_INFINITY);
    expect(tiles[0]?.label).toBe("Essen 01");
    expect(selectFoodTiles(rows)).toEqual(tiles);
  });

  it("skips deleted and inactive tags and falls back to the key as label", () => {
    const tiles = selectFoodTiles([
      { tag_key: "apple", label: null, category: null },
      { tag_key: "gone", label: "Weg", category: null, is_deleted: true },
      { tag_key: "off", label: "Aus", category: null, is_active: false },
    ]);
    expect(tiles).toEqual([{ key: "apple", label: "apple" }]);
  });
});

describe("people tiles", () => {
  it("puts the closest adult first and drops nameless rows", () => {
    const tiles = selectPeopleTiles([
      { user_id: "u2", display_name: "Papa", escalation_priority: 20 },
      { user_id: "u1", display_name: "Mama", escalation_priority: 10 },
      { user_id: "u3", display_name: "   " },
    ]);
    expect(tiles.map((t) => t.label)).toEqual(["Mama", "Papa"]);
    expect(tiles[0]?.key).toBe("u1");
  });

  it("falls back to the name when there is no account yet", () => {
    expect(selectPeopleTiles([{ display_name: "Oma" }])[0]?.key).toBe("oma");
  });
});

describe("topic tiles", () => {
  it("keeps burning interests, strongest first", () => {
    const tiles = selectTopicTiles([
      { tag: "Bagger", intensity: 2, started_at: "2026-01-01" },
      { tag: "Züge", intensity: 5, started_at: "2026-02-01" },
      { tag: "Alt", intensity: 9, faded_at: "2026-03-01" },
    ]);
    expect(tiles.map((t) => t.label)).toEqual(["Züge", "Bagger"]);
  });

  it("de-duplicates the same interest", () => {
    expect(selectTopicTiles([{ tag: "Züge" }, { tag: "züge" }])).toHaveLength(1);
  });
});

it("builds stable slot keys", () => {
  expect(talkDynamicSlotKey("food", "apple")).toBe("talk.food.apple");
});

describe("stable keys", () => {
  it("turns any label into a machine-safe key", () => {
    expect(talkSlugify("Physics & Gravity (falling objects)")).toBe(
      "physics-gravity-falling-objects",
    );
    expect(talkSlugify("Murmelbahn Ärger")).toBe("murmelbahn-arger");
    expect(talkSlugify("   ")).toBe("");
  });

  it("uses the stored slug for topics, so a rename keeps the place", () => {
    const tiles = selectTopicTiles([{ tag: "Marble runs", slug: "marble-runs" }]);
    expect(tiles[0]).toEqual({ key: "marble-runs", label: "Marble runs" });
    expect(selectTopicTiles([{ tag: "Marble runs" }])[0]?.key).toBe("marble-runs");
  });

  it("never builds a key with spaces for a person", () => {
    expect(selectPeopleTiles([{ display_name: "Tante Anna" }])[0]?.key).toBe("tante-anna");
  });

  it("reads a slot key back", () => {
    expect(parseTalkDynamicSlotKey("talk.topic.marble-runs")).toEqual({
      area: "topic",
      key: "marble-runs",
    });
    expect(parseTalkDynamicSlotKey("talk.custom.abc")).toBeNull();
  });
});

describe("default sentence", () => {
  it("talks about a theme and wishes for food", () => {
    expect(talkDynamicSentence("topic", "Murmelbahnen", "de")).toBe(
      "Ich möchte über Murmelbahnen sprechen.",
    );
    expect(talkDynamicSentence("topic", "marble runs", "en")).toBe(
      "I want to talk about marble runs.",
    );
    expect(talkDynamicSentence("food", "Apfel", "de")).toBe("Ich möchte Apfel.");
    expect(talkDynamicSentence("topic", "", "de")).toBe("");
  });
});

describe("resolveTalkDynamicSentence", () => {
  it("prefers the family's own formulation", () => {
    const wordings = new Map([["talk.topic.bagger", "Ich will Bagger schauen."]]);
    expect(resolveTalkDynamicSentence(wordings, "talk.topic.bagger", "Bagger", "de")).toBe(
      "Ich will Bagger schauen.",
    );
  });

  it("falls back to the area's default sentence", () => {
    expect(resolveTalkDynamicSentence(new Map(), "talk.topic.bagger", "Bagger", "de")).toBe(
      "Ich möchte über Bagger sprechen.",
    );
    expect(resolveTalkDynamicSentence(new Map(), "talk.food.apple", "Apfel", "de")).toBe(
      "Ich möchte Apfel.",
    );
  });

  it("stays empty for a key the board does not own", () => {
    expect(resolveTalkDynamicSentence(new Map(), "talk.custom.abc", "Abc", "de")).toBe("");
  });
});
