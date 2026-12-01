/**
 * Shared props for the adaptive numeric field so the mobile wheel drawer and
 * the desktop inline input can live in separate modules without a cycle.
 */
export type NumberFieldProps = {
  variant: "duration" | "time" | "integer";
  /** For `duration` / `integer` → numeric value. For `time` → "HH:MM" string. */
  value: number | string | null | undefined;
  onChange: (next: number | string | null) => void;
  /** Trigger label prefix (e.g. "Dauer", "Start"). */
  label?: string;
  /** Optional placeholder when value is empty. */
  placeholder?: string;
  /** Inclusive bounds for `duration` / `integer`. Ignored for `time`. */
  min?: number;
  max?: number;
  /** Wheel/step increment. Defaults: duration=5, integer=1, time minute=5. */
  step?: number;
  /** Unit suffix shown in the trigger and drawer (e.g. "Min", "g"). */
  unit?: string;
  /** Allow Reset/Clear → onChange(null). */
  clearable?: boolean;
  /** Drawer title; defaults from variant. */
  title?: string;
  className?: string;
  triggerClassName?: string;
  /** Collapse a duration trigger to icon + value on narrow screens. */
  compactMobile?: boolean;
  /** Always render the short form (icon + value′), at every width. */
  compact?: boolean;
  /** Compact trigger shows only the icon while empty (no "—"). */
  iconOnlyWhenEmpty?: boolean;
  /** Additional clamp for `time`: minimum allowed "HH:MM". */
  minTime?: string;
  disabled?: boolean;
  /** Mobile escape hatch: shown in the wheel drawer header to switch to typing. */
  onSwitchToTyped?: () => void;
  /** Mobile escape hatch: shown next to the typed field to go back to the wheel. */
  onSwitchToWheel?: () => void;
  /**
   * Stacking escape hatch. The wheel drawer defaults to the shared `z-50`, which
   * renders *behind* host drawers that raise themselves (e.g. the Science CMS
   * shell at `z-[132]`), making the trigger look dead. Pass raised z-classes.
   */
  drawerClassName?: string;
  drawerOverlayClassName?: string;
};
