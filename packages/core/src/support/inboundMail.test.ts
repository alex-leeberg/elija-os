import { describe, expect, it } from "vitest";

import {
  normaliseInboundMail,
  parseAddress,
  stripQuotedReply,
  stripSubjectPrefixes,
} from "./inboundMail";

describe("parseAddress", () => {
  it("splits display name and address", () => {
    expect(parseAddress("Alex Leeberg <Alex@Example.com>")).toEqual({
      email: "alex@example.com",
      name: "Alex Leeberg",
    });
  });

  it("handles quoted names and bare addresses", () => {
    expect(parseAddress('"Pocs, Almos" <a@b.de>').name).toBe("Pocs, Almos");
    expect(parseAddress(" a@b.de ")).toEqual({ email: "a@b.de", name: null });
  });
});

describe("stripSubjectPrefixes", () => {
  it("removes chained prefixes in both languages", () => {
    expect(stripSubjectPrefixes("Re: AW: Fwd: Frage zum Planer")).toBe("Frage zum Planer");
    expect(stripSubjectPrefixes("Frage")).toBe("Frage");
  });
});

describe("stripQuotedReply", () => {
  it("cuts the quoted history", () => {
    const body = "Danke!\n\nAm 23.08.2026 schrieb Alex:\n> alte Nachricht";
    expect(stripQuotedReply(body)).toBe("Danke!");
  });

  it("keeps plain bodies intact", () => {
    expect(stripQuotedReply("Hallo\n\nzwei Absätze")).toBe("Hallo\n\nzwei Absätze");
  });
});

describe("normaliseInboundMail", () => {
  it("normalises a flat provider payload", () => {
    expect(
      normaliseInboundMail({
        from: "Mara <mara@example.com>",
        subject: "Re: Deine Antwort",
        text: "Passt, danke!\n\n> vorher",
        message_id: "abc-1",
      }),
    ).toEqual({
      fromEmail: "mara@example.com",
      fromName: "Mara",
      subject: "Deine Antwort",
      body: "Passt, danke!",
      externalId: "abc-1",
    });
  });

  it("normalises a Postmark-shaped payload", () => {
    const result = normaliseInboundMail({
      message: { From: "b@c.de", FromName: "B", Subject: "Hallo", TextBody: "Text", MessageID: "m1" },
    });
    expect(result).toMatchObject({ fromEmail: "b@c.de", fromName: "B", externalId: "m1" });
  });

  it("falls back to a derived subject", () => {
    expect(normaliseInboundMail({ from: "a@b.de", text: "Kurze Frage" })?.subject).toBe(
      "Kurze Frage",
    );
  });

  it("rejects unusable payloads", () => {
    expect(normaliseInboundMail(null)).toBeNull();
    expect(normaliseInboundMail({ text: "kein Absender" })).toBeNull();
    expect(normaliseInboundMail({ from: "a@b.de", text: "> nur Zitat" })).toBeNull();
  });
});
