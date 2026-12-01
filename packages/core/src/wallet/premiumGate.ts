/**
 * Premium gate — the pure decision layer behind every sky-blue AI action.
 *
 * The UI contract ("Winterschlaf" / hibernating bear) is deliberately NOT
 * a `disabled` button: an empty wallet must still be clickable so the tap
 * opens the Reward Center instead of doing nothing. This module answers
 * only one question — may this action run, or should the click be
 * intercepted? — so both the button component and its tests can rely on
 * the same math.
 */
import { FISH_PRICES, fixedFishFor } from "@elija-os/core/pricing/fishRates";

export type PremiumActionState =
  /** Wallet can pay the fixed price — render sky-blue, run the action. */
  | { kind: "ready"; priceFish: number }
  /** Free feature (chat) — never gated, never priced. */
  | { kind: "free"; priceFish: 0 }
  /** Wallet cannot cover the price — render grey bear, intercept the click. */
  | { kind: "hibernating"; priceFish: number; missingFish: number };

export function resolvePremiumAction(input: {
  action: string;
  fishBalance: number;
  /** Variable-price actions (e.g. chosen image model) override the table price. */
  priceOverride?: number;
}): PremiumActionState {
  const priceFish =
    input.priceOverride != null && Number.isFinite(input.priceOverride)
      ? Math.max(0, Math.round(input.priceOverride))
      : fixedFishFor(input.action);
  if (priceFish <= 0) return { kind: "free", priceFish: 0 };

  const balance = Number.isFinite(input.fishBalance)
    ? Math.max(0, Math.floor(input.fishBalance))
    : 0;
  if (balance >= priceFish) return { kind: "ready", priceFish };
  return { kind: "hibernating", priceFish, missingFish: priceFish - balance };
}

/** True when a click must be swallowed and the Reward Center opened instead. */
export function shouldInterceptClick(state: PremiumActionState): boolean {
  return state.kind === "hibernating";
}

export { FISH_PRICES };
