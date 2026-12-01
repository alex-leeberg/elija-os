import { describe, expect, it } from "vitest";

import {
  CONTACT_LIMITS,
  deriveSubject,
  evaluateContactSubmission,
  scoreContactSpam,
} from "./contactGuard";

const base = {
  name: "Anna",
  email: "anna@example.com",
  subject: "Frage zur Kinder-Ansicht",
  message: "Hallo, läuft das auch auf einem alten iPad?",
  elapsedMs: 9000,
};

describe("evaluateContactSubmission", () => {
  it("accepts a normal human submission", () => {
    const verdict = evaluateContactSubmission(base);
    expect(verdict).toMatchObject({ ok: true, isSpam: false });
  });

  it("rejects a filled honeypot", () => {
    expect(evaluateContactSubmission({ ...base, honeypot: "http://x" })).toEqual({
      ok: false,
      reason: "bot",
    });
  });

  it("rejects impossibly fast submissions", () => {
    expect(
      evaluateContactSubmission({ ...base, elapsedMs: CONTACT_LIMITS.minElapsedMs - 1 }),
    ).toEqual({ ok: false, reason: "bot" });
  });

  it("accepts submissions without a timing signal (JS-less fallback)", () => {
    const { elapsedMs: _drop, ...noTiming } = base;
    expect(evaluateContactSubmission(noTiming).ok).toBe(true);
  });

  it("rejects malformed email and empty message", () => {
    expect(evaluateContactSubmission({ ...base, email: "anna@" })).toEqual({
      ok: false,
      reason: "invalid-email",
    });
    expect(evaluateContactSubmission({ ...base, message: "   " })).toEqual({
      ok: false,
      reason: "empty-message",
    });
  });

  it("rejects oversized fields", () => {
    expect(
      evaluateContactSubmission({ ...base, message: "a".repeat(CONTACT_LIMITS.message + 1) }),
    ).toEqual({ ok: false, reason: "too-long" });
  });

  it("quarantines link-farm spam instead of dropping it", () => {
    const verdict = evaluateContactSubmission({
      ...base,
      subject: "CHEAP SEO BACKLINKS",
      message: "https://a.com https://b.com https://c.com buy backlink packages now",
    });
    expect(verdict).toMatchObject({ ok: true, isSpam: true });
  });

  it("scores a clean message at zero", () => {
    expect(scoreContactSpam(base)).toBe(0);
  });
});

describe("deriveSubject", () => {
  it("keeps an explicit subject", () => {
    expect(deriveSubject("Rechnung", "egal")).toBe("Rechnung");
  });

  it("falls back to the first message line", () => {
    expect(deriveSubject("  ", "Hallo Alex\nzweite Zeile")).toBe("Hallo Alex");
  });

  it("truncates long fallbacks", () => {
    expect(deriveSubject("", "x".repeat(200)).endsWith("…")).toBe(true);
  });
});
