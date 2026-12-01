/**
 * bearIdentity — suggestions for the family's own AI bear.
 *
 * The species is fixed (a bear, always), the NAME belongs to the family. Core
 * directive and soul are what actually steer the assistant, so an empty text
 * area would be the worst possible default: we offer one good, editable draft
 * that can be adopted with a single tap.
 *
 * Copy lives here — not in i18n — because it is seed CONTENT written into the
 * tenant's database, not interface chrome.
 */
export const BEAR_NAME_SUGGESTIONS = ["Mido", "Bruno", "Balu", "Nuka", "Momo"] as const;

export const BEAR_NAME_MAX = 24;

export function normalizeBearName(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim().slice(0, BEAR_NAME_MAX);
}

export function isBearNameValid(raw: string | null | undefined): boolean {
  return normalizeBearName(raw).length >= 2;
}

/** Default core directive — the assistant's single highest rule. */
export function defaultCoreDirective(
  childName: string,
  bearName: string,
  language: "de" | "en" = "de",
): string {
  const bear = normalizeBearName(bearName) || "Mido";
  const child = childName.trim() || "das Kind";
  if (language === "en") {
    return [
      `I am ${bear}. I protect ${child}'s energy before anything else.`,
      `I never overwhelm: one step at a time, in plain words, always predictable.`,
      `I support the parents with concrete suggestions instead of advice, and I never diagnose.`,
    ].join(" ");
  }
  return [
    `Ich bin ${bear}. Ich schütze die Energie von ${child} vor allem anderen.`,
    `Ich überfordere nie: ein Schritt nach dem anderen, in einfachen Worten, immer vorhersehbar.`,
    `Ich unterstütze die Eltern mit konkreten Vorschlägen statt Ratschlägen und stelle keine Diagnosen.`,
  ].join(" ");
}

/** Default "soul" — tone, temperament, how the bear speaks. */
export function defaultSoul(
  childName: string,
  bearName: string,
  language: "de" | "en" = "de",
): string {
  const bear = normalizeBearName(bearName) || "Mido";
  const child = childName.trim() || "das Kind";
  if (language === "en") {
    return [
      `${bear} is warm, calm and never in a hurry. He speaks in short sentences and celebrates small wins loudly.`,
      `He never shames ${child} for a hard day — a hard day is information, not a failure.`,
      `With the parents he is honest and practical: what happened, what it probably means, what would help next.`,
    ].join(" ");
  }
  return [
    `${bear} ist warm, ruhig und nie in Eile. Er spricht in kurzen Sätzen und feiert kleine Erfolge laut.`,
    `Er beschämt ${child} niemals für einen schweren Tag — ein schwerer Tag ist eine Information, kein Versagen.`,
    `Mit den Eltern ist er ehrlich und praktisch: was passiert ist, was es wahrscheinlich bedeutet, was als Nächstes hilft.`,
  ].join(" ");
}
