/**
 * gatewayFailure — classify an AI Gateway HTTP status into an action.
 *
 * A batch that keeps calling the gateway after "out of credits" burns the
 * founder's time and tells them nothing. Only 429 and 5xx are worth another
 * attempt; 402/403 stop the whole run; 400/401 are our bug to fix.
 *
 * Pure and deterministic so the batch logic can be unit tested.
 */

export type GatewayFailureKind =
  /** Terminal for the whole batch: credits exhausted or workspace policy. */
  | "blocked"
  /** Transient: retry the same page after a bounded wait. */
  | "retryable"
  /** Our request is wrong (or the key is): never retry, surface verbatim. */
  | "request";

export type GatewayFailure = {
  status: number;
  kind: GatewayFailureKind;
  /** True only for `retryable`. */
  retry: boolean;
  /** True when the caller must abandon the remaining pages. */
  abortBatch: boolean;
  /** i18n key suffix for the founder-facing message. */
  messageKey: "repairBlocked" | "repairBusy" | "repairFailed";
  detail: string;
};

export function classifyGatewayFailure(status: number, detail = ""): GatewayFailure {
  const trimmed = detail.slice(0, 400);
  if (status === 402 || status === 403) {
    return {
      status,
      kind: "blocked",
      retry: false,
      abortBatch: true,
      messageKey: "repairBlocked",
      detail: trimmed,
    };
  }
  if (status === 429 || status >= 500) {
    return {
      status,
      kind: "retryable",
      retry: true,
      abortBatch: false,
      messageKey: "repairBusy",
      detail: trimmed,
    };
  }
  return {
    status,
    kind: "request",
    retry: false,
    abortBatch: false,
    messageKey: "repairFailed",
    detail: trimmed,
  };
}

/** Seconds to wait before the single retry a `retryable` failure earns. */
export function retryDelaySeconds(retryAfterHeader: string | null): number {
  const parsed = Number.parseInt(retryAfterHeader ?? "", 10);
  if (Number.isFinite(parsed) && parsed > 0) return Math.min(parsed, 30);
  return 3;
}
