import { suggestFocusIcon } from "./suggestFocusIcon";

/** An explicit choice wins; only omitted creation fields get a suggestion. */
export function initialFocusIcon(choice: string | null | undefined, conceptKey: string, label: string, canonical?: string | null): string | null {
  if (choice !== undefined) return choice?.trim() || null;
  return canonical?.trim() || suggestFocusIcon(conceptKey, label);
}

export function resolveFocusIcon(own: string | null | undefined, canonical: string | null | undefined): string | null {
  return own?.trim() || canonical?.trim() || null;
}