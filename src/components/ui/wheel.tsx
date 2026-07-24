/**
 * Wave 3 shim — the real implementation lives in `@elija-os/core/ui/wheel`.
 * Kept at this path so existing imports (`@/components/ui/wheel`) and
 * co-located consumers remain stable across the tenant/kernel split.
 */
export {
  Wheel,
  WHEEL_ITEM_H,
  loopRecenterDelta,
  loopSelectedValue,
  wheelRange,
} from "@elija-os/core/ui/wheel";
