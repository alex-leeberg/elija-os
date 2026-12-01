/**
 * threadStatus — pure state machine for a Service-Inbox thread.
 *
 * Three states only, because a one-person desk does not need more:
 *   open    — the visitor wrote, nobody answered yet
 *   pending — we answered, the ball is with the visitor
 *   closed  — done
 *
 * Keeping the transitions here (instead of inline in the server) means the
 * rules are testable and identical for every entry point: a founder reply, a
 * manual status change in the UI, and an inbound mail arriving through the
 * webhook all funnel through the same three functions.
 */

export type SupportThreadStatus = "open" | "pending" | "closed";

/** A founder reply always hands the ball back to the visitor. */
export function statusAfterOutboundReply(_current: SupportThreadStatus): SupportThreadStatus {
  return "pending";
}

/**
 * A visitor message always re-opens the thread — including a closed one, so a
 * late "one more thing" can never disappear from the inbox.
 */
export function statusAfterInboundMessage(_current: SupportThreadStatus): SupportThreadStatus {
  return "open";
}

/**
 * Manual change from the UI. Marking as spam forces the thread out of the
 * working queue; un-marking puts it back at the top as unanswered work.
 */
export function statusAfterManualChange(input: {
  current: SupportThreadStatus;
  requested: SupportThreadStatus;
  markSpam?: boolean;
  unmarkSpam?: boolean;
}): { status: SupportThreadStatus; isSpam?: boolean } {
  if (input.markSpam) return { status: "closed", isSpam: true };
  if (input.unmarkSpam) return { status: "open", isSpam: false };
  return { status: input.requested };
}

/** Which scope a thread shows up in — mirrors the inbox tabs exactly. */
export function threadScope(input: {
  status: SupportThreadStatus;
  isSpam: boolean;
}): "inbox" | "closed" | "spam" {
  if (input.isSpam) return "spam";
  return input.status === "closed" ? "closed" : "inbox";
}
