import { describe, expect, it } from "vitest";
import {
  FOCUS_ANCHOR_DONE, FOCUS_ANCHOR_HELP, canExitFocus, isFocusShown,
  reorderFocusKeys, resolveFocusPhrases,
} from "./focusMode";

describe("focus mode", () => {
  it("always ends with done, then help", () => {
    expect(resolveFocusPhrases("x", [])).toEqual([FOCUS_ANCHOR_DONE, FOCUS_ANCHOR_HELP]);
    const out = resolveFocusPhrases("hande-waschen", [], { canonEnabled: true });
    expect(out.slice(-2)).toEqual([FOCUS_ANCHOR_DONE, FOCUS_ANCHOR_HELP]);
    expect(out[0]).toBe("focus.soapEmpty");
  });
  it("family order wins and hidden removes canon tiles", () => {
    const out = resolveFocusPhrases("hande-waschen", [
      { phraseKey: "focus.towel", sortOrder: 0, hidden: false },
      { phraseKey: "focus.soapEmpty", sortOrder: 1, hidden: true },
    ], { canonEnabled: true });
    expect(out[0]).toBe("focus.towel");
    expect(out).not.toContain("focus.soapEmpty");
  });
  it("never caps family tiles (20 rows + 2 anchors)", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ phraseKey: `k${i}`, sortOrder: i, hidden: false }));
    expect(resolveFocusPhrases("x", rows)).toHaveLength(22);
  });
  it("knete-spielen includes the ten colour words", () => {
    expect(resolveFocusPhrases("knete-spielen", []).filter((k) => k.startsWith("focus.color.")).length).toBe(10);
  });
  it("the child can leave even after a parent focus command", () => {
    expect(canExitFocus(true, false)).toBe(true);
    expect(canExitFocus(true, true)).toBe(true);
    expect(isFocusShown({ opened: false, focusLock: true, nightActive: false })).toBe(false);
  });
  it("night mode beats focus", () => {
    expect(isFocusShown({ opened: true, focusLock: true, nightActive: true })).toBe(false);
  });
  it("reorder produces dense order", () => {
    expect(reorderFocusKeys(["a", "b", "c"], 2, 0).map((r) => r.phraseKey)).toEqual(["c", "a", "b"]);
  });
});

import { FOCUS_CANON_DEFAULTS, FOCUS_PHRASES, focusCanonKeys, focusWishConcept } from "./focusMode";
import { allTalkPhrases } from "../talk/talkBoard";
import { talkPhraseText } from "../talk/talkUtterance";

describe("focus curation v2", () => {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-zäöüß ]/g, "").trim();
  it("never duplicates an existing talker sentence", () => {
    const board = new Set(allTalkPhrases().map((p) => norm(talkPhraseText(p.id as never, "de") ?? "")));
    for (const [k, v] of Object.entries(FOCUS_PHRASES)) expect(board.has(norm(v.de)), k).toBe(false);
  });
  it("every canon key is a known sentence or a wish", () => {
    const board = new Set(allTalkPhrases().map((p) => p.id as string));
    for (const k of focusCanonKeys()) expect(!!FOCUS_PHRASES[k] || board.has(k) || !!focusWishConcept(k), k).toBe(true);
  });
  it("children's room offers toy wishes, garden offers puddle jumping", () => {
    expect(FOCUS_CANON_DEFAULTS["spielzeit-kinderzimmer"]).toContain("wish:lego-bauen");
    expect(FOCUS_CANON_DEFAULTS["spielzeit-kinderzimmer"]).toContain("wish:kleben-basteln");
    expect(FOCUS_CANON_DEFAULTS["garden"]).toContain("wish:matschpfütze_springen");
  });
  it("birthday has both full songs, each in its own language", () => {
    const b = FOCUS_CANON_DEFAULTS["geburtstags-party"]!;
    expect(b).toEqual(expect.arrayContaining(["focus.birthdaySongDe", "focus.birthdaySongEn"]));
    expect(FOCUS_PHRASES["focus.birthdaySongEn"]!.de).toMatch(/^Happy birthday to you/);
    expect(FOCUS_PHRASES["focus.birthdaySongDe"]!.en).toMatch(/^Zum Geburtstag viel Glück/);
  });
});

describe("focus phrases resolve for the server speech path", () => {
  it("every focus.* key has DE and EN text", async () => {
    const { FOCUS_PHRASES, focusPhraseText } = await import("./focusMode");
    for (const key of Object.keys(FOCUS_PHRASES)) {
      expect(focusPhraseText(key, "de")).toBeTruthy();
      expect(focusPhraseText(key, "en")).toBeTruthy();
    }
    expect(focusPhraseText("focus.soapEmpty", "de")).toBe("Die Seife ist leer.");
  });
});
