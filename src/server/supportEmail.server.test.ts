import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn(), insert: vi.fn() }));
vi.mock("@/lib/email-templates/send-email", () => ({ sendTemplateEmail: mocks.send }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert: mocks.insert }) } }));
import { sendSupportEmail } from "./supportEmail.server";

describe("managed support email outcomes", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.insert.mockResolvedValue({ error: null }); });
  const options = { replyTo: "hi@elija.life", idempotencyKey: "support-reply-event-1", templateData: { locale: "de" } };
  it("preserves Reply-To and records a sent outcome", async () => {
    mocks.send.mockResolvedValue({ sent: true });
    expect(await sendSupportEmail("support-reply", "visitor@example.test", options)).toBe(true);
    expect(mocks.send).toHaveBeenCalledWith("support-reply", "visitor@example.test", expect.objectContaining(options));
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ status: "sent", template_name: "support-reply" }));
  });
  it("records suppression without retrying or claiming the reply sent", async () => {
    mocks.send.mockResolvedValue({ sent: false, reason: "recipient_suppressed" });
    expect(await sendSupportEmail("support-reply", "visitor@example.test", options)).toBe(false);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ status: "suppressed" }));
  });
  it("keeps a failed send distinguishable from a sent reply", async () => {
    mocks.send.mockRejectedValue(new Error("dispatch failed"));
    expect(await sendSupportEmail("support-reply", "visitor@example.test", options)).toBe(false);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", error_message: "dispatch failed" }));
  });
  it("does not turn an accepted email into failure when audit storage fails", async () => {
    mocks.send.mockResolvedValue({ sent: true });
    mocks.insert.mockResolvedValue({ error: { code: "audit", message: "audit unavailable" } });
    expect(await sendSupportEmail("contact-received", "visitor@example.test", options)).toBe(true);
  });
});