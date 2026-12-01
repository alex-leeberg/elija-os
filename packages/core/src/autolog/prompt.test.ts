import { describe, expect, it } from "vitest";

import {
  AUTOLOG_IDLE_CLOSE_SECONDS,
  AUTOLOG_NONE,
  AUTOLOG_KINDS,
  AUTOLOG_STORABLE_KINDS,
  effectiveAutoLogKind,
  AUTOLOG_PULSE_MS,
  autoLogIdleCloseMs,
  resolveAutoLogPrompt,
  shouldPulseAutoLogChip,
} from "./prompt";

describe("resolveAutoLogPrompt", () => {
  it("returns the food question with tiles and multiple answers", () => {
    const prompt = resolveAutoLogPrompt({ autologKind: "food", autologEnabled: true });
    expect(prompt).toMatchObject({ kind: "food", shape: "tiles", multiple: true });
  });

  it("asks nothing without a kind", () => {
    expect(resolveAutoLogPrompt({ autologKind: null })).toBeNull();
    expect(resolveAutoLogPrompt({ autologKind: "  " })).toBeNull();
    expect(resolveAutoLogPrompt(null)).toBeNull();
  });

  it("asks nothing for unknown kinds", () => {
    expect(resolveAutoLogPrompt({ autologKind: "blood-pressure" })).toBeNull();
  });

  it("respects the activity switch", () => {
    expect(resolveAutoLogPrompt({ autologKind: "food", autologEnabled: false })).toBeNull();
  });

  it("respects the family switch", () => {
    expect(
      resolveAutoLogPrompt({ autologKind: "food", autologEnabled: true }, { autologEnabled: false }),
    ).toBeNull();
  });

  it("defaults to on when the activity has no explicit switch", () => {
    expect(resolveAutoLogPrompt({ autologKind: "weight" }, {})).toMatchObject({ shape: "number" });
  });

  it("uses a scale for sleep and a free text for notes", () => {
    expect(resolveAutoLogPrompt({ autologKind: "sleep" })?.shape).toBe("scale");
    expect(resolveAutoLogPrompt({ autologKind: "note" })?.shape).toBe("text");
  });
});

describe("autoLogIdleCloseMs", () => {
  it("falls back to the calm default", () => {
    expect(autoLogIdleCloseMs(null)).toBe(AUTOLOG_IDLE_CLOSE_SECONDS * 1000);
    expect(autoLogIdleCloseMs(0)).toBe(AUTOLOG_IDLE_CLOSE_SECONDS * 1000);
    expect(autoLogIdleCloseMs(999)).toBe(AUTOLOG_IDLE_CLOSE_SECONDS * 1000);
  });

  it("honours a configured value inside the sane range", () => {
    expect(autoLogIdleCloseMs(25)).toBe(25_000);
  });
});

describe("shouldPulseAutoLogChip", () => {
  it("pulses only the newest unanswered chip", () => {
    expect(shouldPulseAutoLogChip({ chipId: "a", newestChipId: "a", ageMs: 1_000 })).toBe(true);
    expect(shouldPulseAutoLogChip({ chipId: "b", newestChipId: "a", ageMs: 1_000 })).toBe(false);
  });

  it("stops pulsing after the window and once answered", () => {
    expect(
      shouldPulseAutoLogChip({ chipId: "a", newestChipId: "a", ageMs: AUTOLOG_PULSE_MS + 1 }),
    ).toBe(false);
    expect(
      shouldPulseAutoLogChip({ chipId: "a", newestChipId: "a", ageMs: 10, answered: true }),
    ).toBe(false);
  });
});

describe("effectiveAutoLogKind — curating for all families", () => {
  it("inherits the standard default when a family never decided", () => {
    expect(effectiveAutoLogKind(null, "food")).toBe("food");
    expect(effectiveAutoLogKind("", "medication")).toBe("medication");
  });

  it("never overwrites a family's own decision", () => {
    expect(effectiveAutoLogKind("weight", "food")).toBe("weight");
    expect(effectiveAutoLogKind(AUTOLOG_NONE, "food")).toBeNull();
  });

  it("ignores an unknown or missing default", () => {
    expect(effectiveAutoLogKind(null, null)).toBeNull();
    expect(effectiveAutoLogKind(null, "nonsense")).toBeNull();
  });
});

describe("AUTOLOG_STORABLE_KINDS", () => {
  it("contains the explicit 'asks nothing' decision", () => {
    expect(AUTOLOG_STORABLE_KINDS).toContain(AUTOLOG_NONE);
  });

  it("contains every question the day can ask", () => {
    for (const kind of AUTOLOG_KINDS) expect(AUTOLOG_STORABLE_KINDS).toContain(kind);
  });

  it("holds nothing else (the DB check constraint mirrors it)", () => {
    expect([...AUTOLOG_STORABLE_KINDS].sort()).toEqual(
      [AUTOLOG_NONE, ...AUTOLOG_KINDS].sort(),
    );
  });
});
