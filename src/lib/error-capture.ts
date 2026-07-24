/**
 * Out-of-band error capture for the SSR airbag (`src/server.ts`).
 *
 * h3 catches in-handler throws internally and returns a `Response` with body
 * `{"unhandled":true,"message":"HTTPError"}` — the original `Error` never
 * escapes to our try/catch, so we'd have no stack trace to log. These
 * globalThis listeners stash the most recent error so the response normalizer
 * can correlate and `console.error` the real stack into Worker logs.
 *
 * Short TTL (5s) avoids correlating an unrelated request's error with a
 * later catastrophic response.
 */
let lastCapturedError: { error: unknown; at: number } | undefined;
const TTL_MS = 5_000;

function record(error: unknown) {
  lastCapturedError = { error, at: Date.now() };
}

if (typeof globalThis.addEventListener === "function") {
  try {
    globalThis.addEventListener("error", (event) => {
      const ev = event as ErrorEvent;
      record(ev?.error ?? ev);
    });
    globalThis.addEventListener("unhandledrejection", (event) => {
      const ev = event as PromiseRejectionEvent;
      record(ev?.reason);
    });
  } catch {
    // some runtimes restrict addEventListener; safe to ignore — wrapper still
    // catches synchronous throws via try/catch.
  }
}

export function consumeLastCapturedError(): unknown {
  if (!lastCapturedError) return undefined;
  if (Date.now() - lastCapturedError.at > TTL_MS) {
    lastCapturedError = undefined;
    return undefined;
  }
  const { error } = lastCapturedError;
  lastCapturedError = undefined;
  return error;
}
