/**
 * Units for what a child ate or drank. Food: piece / pack / grams. Drinks:
 * glass / millilitres. Kilograms are no longer offered (nobody eats a kilo);
 * old kg entries are read and shown as grams.
 */
export type FoodQuantityUnit = "piece" | "pack" | "g" | "glass" | "ml";

export const FOOD_UNITS: readonly FoodQuantityUnit[] = ["piece", "pack", "g"];
export const DRINK_UNITS: readonly FoodQuantityUnit[] = ["glass", "ml"];

/** Units picked with quick fraction buttons instead of a number wheel. */
export const FRACTION_UNITS: readonly FoodQuantityUnit[] = ["pack", "glass"];
export const FRACTION_STEPS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];

/** The string stored on the entry / as the family's default unit. */
export const STORED_FOOD_UNIT: Record<FoodQuantityUnit, string> = {
  piece: "Stück",
  pack: "Packung",
  g: "g",
  glass: "Glas",
  ml: "ml",
};

/** Is this nutrition tag a drink? Uses the tag's category. */
export function isDrinkCategory(category: string | null | undefined): boolean {
  const value = category?.trim().toLocaleLowerCase();
  return value === "getränk" || value === "getränke" || value === "drink" || value === "drinks";
}

const DRINK_WORDS = /(wasser|saft|tee|milch|kakao|schorle|limo|cola|smoothie|sprudel|getränk|water|juice|tea|milk|cocoa|lemonade|drink)/i;

/** Name-based guess for new foods without a category (mirrors the DB trigger). */
export function guessDrink(label: string | null | undefined): boolean {
  return Boolean(label && DRINK_WORDS.test(label));
}

/** "½ Packung" with 150 g per pack → 75. */
export function packToGrams(amount: number | null, gramsPerPack: number | null | undefined): number | null {
  if (amount == null || !gramsPerPack) return null;
  return Math.round(amount * gramsPerPack);
}

export function isKilogramUnit(unit: string | null | undefined): boolean {
  const value = unit?.trim().toLocaleLowerCase();
  return value === "kg" || value === "kilogram" || value === "kilogramm";
}

export function normalizeFoodQuantityUnit(
  unit: string | null | undefined,
  drink = false,
): FoodQuantityUnit {
  const value = unit?.trim().toLocaleLowerCase();
  if (value === "g" || value === "gram" || value === "gramm" || isKilogramUnit(value)) return "g";
  if (value === "packung" || value === "pack" || value === "package") return "pack";
  if (value === "glas" || value === "glass" || value === "becher" || value === "cup") return "glass";
  if (value === "ml" || value === "l" || value === "liter" || value === "litre") return "ml";
  return drink ? "glass" : "piece";
}

/** Old kg amounts become grams; everything else keeps its number. */
export function legacyAmountToUnit(amount: number | null, storedUnit: string | null | undefined): number | null {
  if (amount == null) return null;
  const value = storedUnit?.trim().toLocaleLowerCase();
  if (isKilogramUnit(value)) return Math.round(amount * 1000);
  if (value === "l" || value === "liter" || value === "litre") return Math.round(amount * 1000);
  return amount;
}

/** Only same-kind units convert; switching between kinds clears nothing but keeps the number unchanged → null means "no conversion". */
export function convertFoodQuantity(
  amount: number | null,
  from: FoodQuantityUnit,
  to: FoodQuantityUnit,
  opts: { mlPerGlass?: number } = {},
): number | null {
  if (amount == null || from === to) return amount;
  const perGlass = opts.mlPerGlass ?? 200;
  if (from === "glass" && to === "ml") return Math.round(amount * perGlass);
  if (from === "ml" && to === "glass") return Math.round((amount / perGlass) * 4) / 4;
  return null;
}

export function foodQuantityStep(unit: FoodQuantityUnit): number {
  return unit === "g" ? 10 : unit === "ml" ? 50 : unit === "piece" ? 1 : 0.25;
}

export function foodQuantityMax(unit: FoodQuantityUnit): number {
  return unit === "g" ? 5_000 : unit === "ml" ? 3_000 : unit === "piece" ? 100 : 10;
}

/** "¼", "½", "1½" … for fraction units. */
export function formatFraction(value: number): string {
  const whole = Math.floor(value);
  const rest = Math.round((value - whole) * 4);
  const frac = rest === 1 ? "¼" : rest === 2 ? "½" : rest === 3 ? "¾" : "";
  if (!frac) return String(whole);
  return whole ? `${whole}${frac}` : frac;
}
