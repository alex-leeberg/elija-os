import { describe, expect, it } from "vitest";

import { inferChannelFromPrompt, resolveReminderPhones, type PhoneLink } from "./outboundSms.logic";

const phones: PhoneLink[] = [
  { user_id: "u-alice", phone_e164: "+491111", twilio_number: null },
  { user_id: "u-bob", phone_e164: "+492222", twilio_number: null },
];

describe("resolveReminderPhones", () => {
  it("returns no_phones when family has no phone links", () => {
    const r = resolveReminderPhones({ recipientUserIds: ["u-alice"], phones: [] });
    expect(r.phones).toEqual([]);
    expect(r.reason).toBe("no_phones");
    expect(r.usedFallback).toBe(false);
  });

  it("broadcasts to all phones when no recipients given", () => {
    const r = resolveReminderPhones({ recipientUserIds: [], phones });
    expect(r.phones).toHaveLength(2);
    expect(r.reason).toBe("no_recipients_use_all");
    expect(r.usedFallback).toBe(false);
  });

  it("matches recipient_user_ids when present", () => {
    const r = resolveReminderPhones({ recipientUserIds: ["u-bob"], phones });
    expect(r.phones.map((p) => p.user_id)).toEqual(["u-bob"]);
    expect(r.reason).toBe("explicit_match");
  });

  it("falls back to all phones when recipient_user_ids don't match (the Remind-me bug)", () => {
    const r = resolveReminderPhones({ recipientUserIds: ["u-orphan"], phones });
    expect(r.phones).toHaveLength(2);
    expect(r.usedFallback).toBe(true);
    expect(r.reason).toBe("fallback_all");
  });

  it("respects fallbackOnNoMatch=false (escalations that must NOT broadcast)", () => {
    const r = resolveReminderPhones({
      recipientUserIds: ["u-orphan"],
      phones,
      fallbackOnNoMatch: false,
    });
    expect(r.phones).toEqual([]);
    expect(r.reason).toBe("no_phones");
  });
});

describe("inferChannelFromPrompt", () => {
  it("trusts an explicit 'sms' model choice", () => {
    expect(inferChannelFromPrompt({ prompt: "do whatever", modelChannel: "sms" })).toBe("sms");
  });
  it("trusts an explicit 'both' model choice", () => {
    expect(inferChannelFromPrompt({ prompt: "do whatever", modelChannel: "both" })).toBe("both");
  });
  it("promotes 'web' → 'sms' when prompt contains 'sms'", () => {
    expect(inferChannelFromPrompt({ prompt: "remind me by sms tomorrow", modelChannel: "web" })).toBe("sms");
  });
  it("promotes 'web' → 'both' for 'text Anna in 30 minutes'", () => {
    expect(inferChannelFromPrompt({ prompt: "text Anna in 30 minutes", modelChannel: "web" })).toBe("both");
  });
  it("promotes 'web' → 'both' for 'message my husband'", () => {
    expect(inferChannelFromPrompt({ prompt: "message my husband at 5pm", modelChannel: "web" })).toBe("both");
  });
  it("recognises German 'schreib mir'", () => {
    expect(inferChannelFromPrompt({ prompt: "schreib mir morgen früh", modelChannel: "web" })).toBe("both");
  });
  it("recognises 'nur SMS' as sms-only", () => {
    expect(inferChannelFromPrompt({ prompt: "nur SMS bitte um 7", modelChannel: "web" })).toBe("sms");
  });
  it("keeps 'web' when the prompt explicitly says push/in the app", () => {
    expect(inferChannelFromPrompt({ prompt: "push notification at 8am", modelChannel: "web" })).toBe("web");
  });
  it("falls back to default when nothing matches", () => {
    expect(inferChannelFromPrompt({ prompt: "remind me at 5pm", modelChannel: "", fallback: "both" })).toBe("both");
  });
  it("falls back to default for null prompt", () => {
    expect(inferChannelFromPrompt({ prompt: null, modelChannel: null, fallback: "web" })).toBe("web");
  });
});
