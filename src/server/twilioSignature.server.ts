import { createHmac, timingSafeEqual } from "crypto";

function firstForwardedValue(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim();
  return first || null;
}

/** Rebuild the public URL Twilio signed before the request crossed the proxy. */
export function twilioSignedUrl(request: Request): string {
  const incoming = new URL(request.url);
  const proto = firstForwardedValue(request.headers.get("x-forwarded-proto"))
    ?? incoming.protocol.replace(":", "");
  const host = firstForwardedValue(request.headers.get("x-forwarded-host"))
    ?? request.headers.get("host")
    ?? incoming.host;
  return `${proto}://${host}${incoming.pathname}${incoming.search}`;
}

export function verifyTwilioSignature(
  authToken: string,
  fullUrl: string,
  params: Record<string, string>,
  receivedSignature: string,
): boolean {
  const sortedKeys = Object.keys(params).sort();
  let payload = fullUrl;
  for (const key of sortedKeys) payload += key + params[key];
  const expected = createHmac("sha1", authToken).update(payload).digest("base64");
  try {
    const actualBytes = Buffer.from(receivedSignature);
    const expectedBytes = Buffer.from(expected);
    return actualBytes.length === expectedBytes.length
      && timingSafeEqual(actualBytes, expectedBytes);
  } catch {
    return false;
  }
}