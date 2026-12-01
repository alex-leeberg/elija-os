import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";

import { twilioSignedUrl, verifyTwilioSignature } from "./twilioSignature.server";

function signature(token: string, url: string, params: Record<string, string>): string {
  let payload = url;
  for (const key of Object.keys(params).sort()) payload += key + params[key];
  return createHmac("sha1", token).update(payload).digest("base64");
}

describe("twilioSignedUrl", () => {
  it("uses the first public proxy protocol and host", () => {
    const request = new Request("http://internal:3000/api/public/sms-inbound?x=1", {
      headers: {
        "x-forwarded-proto": "https, http",
        "x-forwarded-host": "elija.life, internal:3000",
      },
    });
    expect(twilioSignedUrl(request)).toBe("https://elija.life/api/public/sms-inbound?x=1");
  });

  it("falls back to the request URL", () => {
    const request = new Request("https://example.test/api/public/sms-inbound");
    expect(twilioSignedUrl(request)).toBe("https://example.test/api/public/sms-inbound");
  });
});

describe("verifyTwilioSignature", () => {
  const token = "test-token";
  const url = "https://elija.life/api/public/sms-inbound";
  const params = { Body: "Hilfe", From: "+491234", To: "+499999" };

  it("accepts a valid signature", () => {
    expect(verifyTwilioSignature(token, url, params, signature(token, url, params))).toBe(true);
  });

  it("rejects a signature after body or URL manipulation", () => {
    const signed = signature(token, url, params);
    expect(verifyTwilioSignature(token, url, { ...params, Body: "ACK 123456" }, signed)).toBe(false);
    expect(verifyTwilioSignature(token, `${url}?fake=1`, params, signed)).toBe(false);
  });

  it("rejects missing and malformed signatures", () => {
    expect(verifyTwilioSignature(token, url, params, "")).toBe(false);
    expect(verifyTwilioSignature(token, url, params, "not-a-signature")).toBe(false);
  });
});