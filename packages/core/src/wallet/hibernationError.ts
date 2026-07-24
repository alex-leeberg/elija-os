/**
 * Hibernation error contract — the pure serializer/parser used by both
 * the server (to emit a 402 Response) and the client (to detect the
 * "empty wallet → Winterschlaf" state without string-matching messages).
 *
 * Trauma-informed rule: an empty wallet is NOT a failure. It is a state
 * the Bear enters. This module carries the *shape* of that state across
 * the RPC boundary; the UX/copy lives in `HibernationNotice` and i18n.
 *
 * Kernel purity: no React, no fetch, no i18n. Just data.
 */

/** HTTP status used everywhere for the hibernation contract. */
export const HIBERNATION_STATUS = 402 as const;

/** Machine-readable code embedded in the response body. */
export const HIBERNATION_CODE = "HIBERNATION" as const;

export type HibernationPayload = {
  code: typeof HIBERNATION_CODE;
  /** Optional family-configured bear name; UI falls back to i18n default. */
  bearName?: string | null;
  /**
   * Which withAiBudget reason produced this state. `"empty-wallet"` is the
   * canonical Winterschlaf trigger; `"over-budget"` is treated the same
   * way in UX (bear is out of energy for now) so callers can share a
   * single fallback surface.
   */
  reason?: "empty-wallet" | "over-budget";
};

/** Build the JSON body sent from the server. */
export function serializeHibernationPayload(
  input: { bearName?: string | null; reason?: HibernationPayload["reason"] } = {},
): HibernationPayload {
  return {
    code: HIBERNATION_CODE,
    bearName: input.bearName ?? null,
    reason: input.reason ?? "empty-wallet",
  };
}

/**
 * Detect whether an unknown thrown value represents the hibernation
 * contract. Handles three shapes:
 *   1. A structured payload object (`{ code: "HIBERNATION", … }`)
 *   2. An Error whose message is the JSON payload (TanStack Start's RPC
 *      layer serializes `throw new Response(...)` this way on the client)
 *   3. An Error whose message contains `"HIBERNATION"` as a fallback
 *      substring match — kept last so accidental matches are rare.
 */
export function parseHibernationError(input: unknown): HibernationPayload | null {
  if (input == null) return null;
  if (typeof input === "object") {
    const maybe = input as Partial<HibernationPayload> & { code?: unknown };
    if (maybe.code === HIBERNATION_CODE) {
      return serializeHibernationPayload({
        bearName: typeof maybe.bearName === "string" ? maybe.bearName : null,
        reason: maybe.reason === "over-budget" ? "over-budget" : "empty-wallet",
      });
    }
    if (input instanceof Error) {
      // Try JSON body first.
      try {
        const parsed = JSON.parse(input.message);
        if (parsed && typeof parsed === "object" && parsed.code === HIBERNATION_CODE) {
          return serializeHibernationPayload({
            bearName: typeof parsed.bearName === "string" ? parsed.bearName : null,
            reason: parsed.reason === "over-budget" ? "over-budget" : "empty-wallet",
          });
        }
      } catch {
        // Fall through to substring check.
      }
      if (input.message.includes(HIBERNATION_CODE)) {
        return serializeHibernationPayload();
      }
    }
  }
  return null;
}

export function isHibernationError(input: unknown): boolean {
  return parseHibernationError(input) !== null;
}
