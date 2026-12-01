import { describe, expect, it } from "vitest";

import { TALK_BOARD } from "./talkBoard";
import {
  isTalkSlotKey,
  effectiveTalkThemeSetId,
  resolveTalkSymbols,
  talkAreaSlotKey,
  talkAutoLogSlotKey,
  talkMedicineSlotKey,
  talkSlots,
  type TalkSymbolRow,
} from "./talkSymbols";
import { TALK_PAUSE_ACTIONS, talkPauseActionKey } from "./talkPauseActions";

const FAMILY = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

function row(partial: Partial<TalkSymbolRow>): TalkSymbolRow {
  return {
    symbolKey: "feeling.happy",
    familyId: null,
    storagePath: "p.png",
    altText: "alt",
    ...partial,
  };
}

describe("talk symbol places", () => {
  it("offers one place per area plus one per phrase, keys unique", () => {
    const slots = talkSlots();
    const phraseCount = TALK_BOARD.reduce((sum, area) => sum + area.phrases.length, 0);
    expect(slots.length).toBe(TALK_BOARD.length + phraseCount);
    expect(new Set(slots.map((s) => s.key)).size).toBe(slots.length);
    expect(slots[0]?.key).toBe(talkAreaSlotKey("feeling"));
  });

  it("only accepts keys the board owns", () => {
    expect(isTalkSlotKey("feeling.happy")).toBe(true);
    expect(isTalkSlotKey("area.food")).toBe(true);
    expect(isTalkSlotKey("feeling.whatever")).toBe(false);
  });

  it("accepts every fixed Pause & Help picture place and keeps the keys unique", () => {
    expect(TALK_PAUSE_ACTIONS).toHaveLength(6);
    expect(new Set(TALK_PAUSE_ACTIONS.map((action) => action.key)).size).toBe(6);
    expect(isTalkSlotKey(talkPauseActionKey("flow"))).toBe(true);
    expect(isTalkSlotKey(talkPauseActionKey("parents"))).toBe(true);
  });
});

describe("resolveTalkSymbols", () => {
  it("prefers the family picture over the founder standard", () => {
    const map = resolveTalkSymbols(
      [
        row({ storagePath: "global.png" }),
        row({ familyId: FAMILY, storagePath: "mine.png" }),
      ],
      FAMILY,
    );
    expect(map.get("feeling.happy")).toMatchObject({ scope: "family", storagePath: "mine.png" });
  });

  it("keeps the family picture even when the standard row comes last", () => {
    const map = resolveTalkSymbols(
      [row({ familyId: FAMILY, storagePath: "mine.png" }), row({ storagePath: "global.png" })],
      FAMILY,
    );
    expect(map.get("feeling.happy")?.storagePath).toBe("mine.png");
  });

  it("never leaks another family's picture", () => {
    const map = resolveTalkSymbols([row({ familyId: OTHER, storagePath: "theirs.png" })], FAMILY);
    expect(map.size).toBe(0);
  });

  it("drops rows for places the board does not have", () => {
    const map = resolveTalkSymbols([row({ symbolKey: "ghost.place" })], FAMILY);
    expect(map.size).toBe(0);
  });

  it("falls back to the founder standard when the family has none", () => {
    const map = resolveTalkSymbols([row({ storagePath: "global.png" })], FAMILY);
    expect(map.get("feeling.happy")).toMatchObject({ scope: "global" });
  });
});

describe("resolveTalkSymbols across themes", () => {
  const REAL = "aaaaaaaa-0000-0000-0000-000000000001";
  const BEARS = "aaaaaaaa-0000-0000-0000-000000000002";
  const options = { activeSetId: REAL, setPriority: [BEARS, REAL] };

  it("prefers the family picture made for the active theme", () => {
    const map = resolveTalkSymbols(
      [
        row({ familyId: FAMILY, setId: null, storagePath: "mine-all.png" }),
        row({ familyId: FAMILY, setId: REAL, storagePath: "mine-real.png" }),
        row({ setId: REAL, storagePath: "global-real.png" }),
      ],
      FAMILY,
      options,
    );
    expect(map.get("feeling.happy")).toMatchObject({
      storagePath: "mine-real.png",
      scope: "family",
      setId: REAL,
      matchedActiveSet: true,
    });
  });

  it("uses the family's every-theme picture before any standard", () => {
    const map = resolveTalkSymbols(
      [
        row({ setId: REAL, storagePath: "global-real.png" }),
        row({ familyId: FAMILY, setId: null, storagePath: "mine-all.png" }),
      ],
      FAMILY,
      options,
    );
    expect(map.get("feeling.happy")?.storagePath).toBe("mine-all.png");
  });

  it("falls back to the standard for the active theme, then to every-theme", () => {
    const active = resolveTalkSymbols(
      [row({ setId: null, storagePath: "global-all.png" }), row({ setId: REAL, storagePath: "global-real.png" })],
      FAMILY,
      options,
    );
    expect(active.get("feeling.happy")?.storagePath).toBe("global-real.png");

    const onlyAll = resolveTalkSymbols([row({ setId: null, storagePath: "global-all.png" })], FAMILY, options);
    expect(onlyAll.get("feeling.happy")?.storagePath).toBe("global-all.png");
  });

  it("never leaves the place empty: another theme's picture is last resort", () => {
    const map = resolveTalkSymbols([row({ setId: BEARS, storagePath: "global-bears.png" })], FAMILY, options);
    expect(map.get("feeling.happy")).toMatchObject({
      storagePath: "global-bears.png",
      matchedActiveSet: false,
    });
  });

  it("prefers the family's other-theme picture over the standard's other-theme picture", () => {
    const map = resolveTalkSymbols(
      [
        row({ setId: BEARS, storagePath: "global-bears.png" }),
        row({ familyId: FAMILY, setId: BEARS, storagePath: "mine-bears.png" }),
      ],
      FAMILY,
      options,
    );
    expect(map.get("feeling.happy")?.storagePath).toBe("mine-bears.png");
  });

  it("keeps the old behaviour when no theme is known", () => {
    const map = resolveTalkSymbols(
      [row({ storagePath: "global.png" }), row({ familyId: FAMILY, storagePath: "mine.png" })],
      FAMILY,
    );
    expect(map.get("feeling.happy")).toMatchObject({ scope: "family", setId: null });
  });

  it("lets an explicit Talker theme standard beat an older universal family picture", () => {
    const map = resolveTalkSymbols(
      [
        row({ familyId: FAMILY, setId: null, storagePath: "mine-all.png" }),
        row({ setId: REAL, storagePath: "global-real.png" }),
      ],
      FAMILY,
      { ...options, preferActiveThemeAcrossScopes: true },
    );
    expect(map.get("feeling.happy")?.storagePath).toBe("global-real.png");
  });

  it("still lets a family picture in the explicit Talker theme win", () => {
    const map = resolveTalkSymbols(
      [
        row({ familyId: FAMILY, setId: REAL, storagePath: "mine-real.png" }),
        row({ setId: REAL, storagePath: "global-real.png" }),
      ],
      FAMILY,
      { ...options, preferActiveThemeAcrossScopes: true },
    );
    expect(map.get("feeling.happy")?.storagePath).toBe("mine-real.png");
  });
});

describe("effectiveTalkThemeSetId", () => {
  it("defaults an unset setting to Klar", () => {
    expect(effectiveTalkThemeSetId(undefined, "bears", "clear")).toEqual({
      setId: "clear",
      followsGeneralTheme: false,
    });
  });

  it("uses the general theme only after the family explicitly chooses it", () => {
    expect(effectiveTalkThemeSetId(null, "bears", "clear")).toEqual({
      setId: "bears",
      followsGeneralTheme: true,
    });
  });
});

describe("log question places", () => {
  it("accepts the question and medicine places as talker places", () => {
    expect(isTalkSlotKey(talkAutoLogSlotKey("food"))).toBe(true);
    expect(isTalkSlotKey(talkAutoLogSlotKey("medication"))).toBe(true);
    expect(isTalkSlotKey(talkMedicineSlotKey("ibuprofen-saft"))).toBe(true);
  });

  it("still rejects a free key", () => {
    expect(isTalkSlotKey("talk.autolog.Ünsafe")).toBe(false);
    expect(isTalkSlotKey("talk.whatever.food")).toBe(false);
  });

  it("resolves a curated picture for a question place", () => {
    const map = resolveTalkSymbols(
      [
        {
          symbolKey: talkAutoLogSlotKey("food"),
          familyId: FAMILY,
          setId: null,
          storagePath: "mine-food-question.png",
          altText: "Essen",
        },
      ],
      FAMILY,
    );
    expect(map.get("talk.autolog.food")?.storagePath).toBe("mine-food-question.png");
  });
});

import { isTalkSlotKey as _isSlot } from "./talkSymbols";
import { describe as _d, it as _i, expect as _e } from "vitest";
_d("focus slot keys", () => {
  _i("accepts family focus sentences like focus.mama.happyBirthday", () => {
    _e(_isSlot("focus.mama.happyBirthday")).toBe(true);
    _e(_isSlot("focus.cake")).toBe(true);
    _e(_isSlot("focus.a.b.c")).toBe(false);
  });
});
