/**
 * Who pays for a content translation, and whether it runs at all. Pure.
 *
 * Shared (canon) texts serve every family → translated on system cost,
 * never blocked by one family's AI pause. Family texts are only translated
 * when the family really uses the target language, and a family AI pause
 * stops them quietly.
 */
export type TranslationPayer = "system" | "family" | "skip";
export type TranslationSkipReason = "language-not-used" | "ai-paused" | "same-language";

export function decideTranslation(input: {
  scope: "canon" | "family";
  sourceLocale: string;
  targetLocale: string;
  /** Languages in use in the family (parent profiles + kid view). */
  familyLocales: readonly string[];
  familyAiPaused: boolean;
}): { payer: TranslationPayer; reason?: TranslationSkipReason } {
  const src = (input.sourceLocale || "de").slice(0, 2);
  const target = input.targetLocale.slice(0, 2);
  if (src === target) return { payer: "skip", reason: "same-language" };
  if (input.scope === "canon") return { payer: "system" };
  const used = new Set(input.familyLocales.map((l) => (l || "").slice(0, 2)).filter(Boolean));
  if (!used.has(target)) return { payer: "skip", reason: "language-not-used" };
  if (input.familyAiPaused) return { payer: "skip", reason: "ai-paused" };
  return { payer: "family" };
}
