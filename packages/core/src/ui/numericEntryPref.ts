/**
 * numericEntryPref — remembers, per field variant, whether a mobile user wants
 * the tactile wheel or a typed keypad.
 *
 * The wheel is the default because it never opens the on-screen keyboard, but
 * precise values (weight 14.6 kg) are faster to type, so the wheel drawer
 * offers a keyboard escape hatch and the choice sticks for that variant.
 */

export type NumericEntryMode = "wheel" | "typed";
export type NumericEntryVariant = "duration" | "time" | "integer";

export function numericEntryPrefKey(variant: NumericEntryVariant): string {
  return `elija.numberEntry.${variant}`;
}

/** Parse a stored value; anything unrecognised falls back to the wheel. */
export function parseNumericEntryMode(raw: string | null | undefined): NumericEntryMode {
  return raw === "typed" ? "typed" : "wheel";
}
