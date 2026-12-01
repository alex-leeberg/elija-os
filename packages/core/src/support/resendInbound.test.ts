import { describe, expect, it } from "vitest";

import { normaliseInboundMail } from "./inboundMail";
import { parseResendReceivedEvent, pickRecipient, resendToInboundPayload } from "./resendInbound";

const event = {
  type: "email.received",
  data: {
    email_id: "em_1",
    from: "Mara <mara@example.com>",
    to: ["Hi@Elija.life"],
    subject: "Frage",
    message_id: "<abc@mail>",
    attachments: [{ filename: "a.pdf" }],
  },
};

describe("parseResendReceivedEvent", () => {
  it("reads the received event", () => {
    expect(parseResendReceivedEvent(event)).toMatchObject({
      emailId: "em_1",
      to: ["hi@elija.life"],
      hasAttachments: true,
    });
  });
  it("ignores other event types", () => {
    expect(parseResendReceivedEvent({ ...event, type: "email.sent" })).toBeNull();
    expect(parseResendReceivedEvent(null)).toBeNull();
  });
});

describe("pickRecipient", () => {
  it("prefers our own domain", () => {
    expect(pickRecipient(["x@other.de", "Security <security@elija.life>"])).toBe("security@elija.life");
  });
});

describe("resendToInboundPayload", () => {
  it("feeds the shared normaliser", () => {
    const parsed = parseResendReceivedEvent(event)!;
    const payload = resendToInboundPayload(parsed, { html: "<p>Hallo</p><p>Team</p>" });
    expect(payload.recipient).toBe("hi@elija.life");
    expect(payload.message_id).toBe("<abc@mail>");
    expect(normaliseInboundMail(payload)).toMatchObject({
      fromEmail: "mara@example.com",
      body: "Hallo\nTeam",
      externalId: "<abc@mail>",
    });
  });
  it("falls back to Resend's id", () => {
    const parsed = parseResendReceivedEvent({ type: "email.received", data: { email_id: "em_2" } })!;
    expect(resendToInboundPayload(parsed, {}).message_id).toBe("resend:em_2");
  });
});
