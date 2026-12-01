/**
 * Free, AI-less language hint for a reply body: counts common German vs English
 * function words. Ties and empty text fall back to the given default.
 */
const DE = new Set(["und","ich","du","sie","nicht","ist","das","die","der","mit","für","auf","ein","eine","wir","dir","dich","danke","hallo","gerne","bitte","viele","grüße","auch","noch","schon","wie","bei"]);
const EN = new Set(["and","the","you","is","not","to","for","with","we","your","thanks","thank","hello","hi","please","best","regards","this","that","are","have","can","will","of","it"]);

export function guessTextLocale(text: string, fallback: "de" | "en" = "de"): "de" | "en" {
  let de = 0;
  let en = 0;
  for (const raw of text.toLowerCase().split(/[^a-zäöüß]+/)) {
    if (!raw) continue;
    if (/[äöüß]/.test(raw)) de += 1;
    if (DE.has(raw)) de += 1;
    if (EN.has(raw)) en += 1;
  }
  if (de === en) return fallback;
  return de > en ? "de" : "en";
}
