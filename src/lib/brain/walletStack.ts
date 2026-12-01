/**
 * Register gesture model for the Brain wallet.
 *
 * A register is `collapsed` or `expanded`. Only the grip drives it, and a drag
 * never navigates — horizontal pill rails and page scroll keep their own finger.
 */
export const WALLET_STACK_CONTRACT = {
  upper: { overlapRem: 1.5, visibleEdge: "bottom" as const },
  lower: { overlapRem: 3, visibleEdge: "top" as const },
} as const;

export type RegisterState = "collapsed" | "expanded";

export const WALLET_GESTURE = {
  /** Travel toward the open direction that snaps a register open. */
  openPx: 28,
  /** Travel away from the open direction that closes it again. */
  closePx: 20,
  openVelocity: 520,
  closeVelocity: 420,
  /** How far the grip can travel while dragging. */
  maxTravelPx: 120,
} as const;

/** A register drag only changes height; it never hands off to navigation. */
export function registerStateAfterDrag(
  offsetY: number,
  velocityY: number,
  direction: "upper" | "lower",
  current: RegisterState,
): RegisterState {
  const signedOffset = direction === "upper" ? offsetY : -offsetY;
  const signedVelocity = direction === "upper" ? velocityY : -velocityY;
  if (signedOffset >= WALLET_GESTURE.openPx || signedVelocity >= WALLET_GESTURE.openVelocity) {
    return "expanded";
  }
  if (signedOffset <= -WALLET_GESTURE.closePx || signedVelocity <= -WALLET_GESTURE.closeVelocity) {
    return "collapsed";
  }
  return current;
}

export function registerVisibleCount(total: number, expanded: boolean, collapsedCount: number) {
  return expanded ? Math.max(0, total) : Math.min(Math.max(0, collapsedCount), Math.max(0, total));
}

/**
 * Live follow of the finger. The opening direction gets the full travel, the
 * closing direction is rubber-banded, so upper and lower registers both feel
 * like they follow the hand.
 */
export function walletDragTravel(offsetY: number, direction: "upper" | "lower" = "lower") {
  const max = WALLET_GESTURE.maxTravelPx;
  const opening = direction === "upper" ? offsetY > 0 : offsetY < 0;
  const magnitude = Math.abs(offsetY);
  const travel = opening ? Math.min(max, magnitude) : Math.min(max * 0.25, magnitude * 0.35);
  return offsetY < 0 ? -travel : travel;
}

/**
 * Surfaces a register can sit on. A register never relies on the page canvas:
 * the pixels behind its rounded corners always belong to the register that
 * actually continues there, and the stack keeps painting past the last card so
 * the cards read as flowing off-screen.
 */
export type WalletTone = "canvas" | "research" | "agent" | "future" | "live" | "ink";

export function walletToneClass(tone: WalletTone) {
  return `wallet-tone-${tone}`;
}

/**
 * For each card: which tone shows through its rounded corners, plus the tone
 * that continues past the last card to the edge of the screen.
 *
 * Lower cards are rounded at the top, so the register *above* shows through.
 * Upper cards are rounded at the bottom, so the register *below* shows
 * through — that is what keeps the black agents card running upward behind the
 * research card's bottom corners instead of exposing the page.
 */
export function walletStackTones(
  tones: readonly WalletTone[],
  direction: "upper" | "lower" = "lower",
): {
  underlays: WalletTone[];
  tail: WalletTone;
} {
  const underlays = tones.map((_, index) =>
    direction === "upper"
      ? (tones[index + 1] ?? "canvas")
      : index === 0
        ? "canvas"
        : tones[index - 1]!,
  );
  return { underlays, tail: tones[tones.length - 1] ?? "canvas" };
}

/** Every register reveals content downward: down when closed, up when open. */
export function walletGripRotation(_direction: "upper" | "lower", expanded: boolean) {
  return expanded ? 180 : 0;
}

