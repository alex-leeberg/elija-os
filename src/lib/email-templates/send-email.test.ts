import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@lovable.dev/email-js", () => ({
  sendLovableEmail: mocks.send,
  EmailAPIError: class extends Error { code = "recipient_suppressed"; constructor(_status: number, message: string, _retry?: number | null, _code?: string) { super(message); } },
}));
import { EmailAPIError } from "@lovable.dev/email-js";
import { sendTemplateEmail } from "./send-email";

describe("support template transport", () => {
  beforeEach(() => { vi.stubEnv("LOVABLE_API_KEY", "test-only-key"); mocks.send.mockReset(); });
  afterEach(() => vi.unstubAllEnvs());
  it("uses the delegated sender and monitored Reply-To with stable event deduplication", async () => {
    mocks.send.mockResolvedValue({});
    expect(await sendTemplateEmail("support-reply", "visitor@example.test", {
      templateData: { body: "Test", locale: "de", subject: "Re: Frage" },
      replyTo: "hi@elija.life", idempotencyKey: "support-reply-event-1",
      from: "Familie hinter Elija OS <hi@notify.elija.life>",
    })).toEqual({ sent: true });
    const payload = mocks.send.mock.calls[0]?.[0];
    expect(payload).toMatchObject({
      to: "visitor@example.test", sender_domain: "notify.elija.life",
      reply_to: "hi@elija.life", idempotency_key: "support-reply-event-1",
      purpose: "transactional", label: "support-reply", subject: "Re: Frage",
    });
    expect(payload).not.toHaveProperty("unsubscribe_token");
  });
  it("returns suppression as an expected outcome without retrying", async () => {
    mocks.send.mockRejectedValue(new EmailAPIError(403, "suppressed", null, "recipient_suppressed"));
    expect(await sendTemplateEmail("contact-received", "visitor@example.test")).toEqual({ sent: false, reason: "recipient_suppressed" });
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
});