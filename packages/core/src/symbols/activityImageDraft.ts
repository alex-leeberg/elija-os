const VAGUE_SINGLE_WORDS = new Set([
  "bild", "foto", "aktivität", "activity", "image", "photo", "something", "etwas",
]);

/** A useful prompt contains at least a subject and an action, without pretending to parse language. */
export function isActivityImagePromptReady(prompt: string): boolean {
  const words = prompt.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  return !words.every((word) => VAGUE_SINGLE_WORDS.has(word));
}