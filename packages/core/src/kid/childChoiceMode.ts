export const CHILD_CHOICE_MODES = ["free_choice", "flexible", "fixed_anchor"] as const;

export type ChildChoiceMode = (typeof CHILD_CHOICE_MODES)[number];

const MODE_SET = new Set<string>(CHILD_CHOICE_MODES);

export function cleanChildChoiceMode(value: unknown): ChildChoiceMode | null {
  return typeof value === "string" && MODE_SET.has(value) ? (value as ChildChoiceMode) : null;
}

export function resolveChildChoiceMode(concept: {
  childChoiceMode?: ChildChoiceMode | string | null;
  registryDefaultMode?: ChildChoiceMode | string | null;
  childChoiceReleased?: boolean | null;
  registryDefault?: boolean | null;
}): ChildChoiceMode {
  const own = cleanChildChoiceMode(concept.childChoiceMode);
  if (own) return own;
  const shared = cleanChildChoiceMode(concept.registryDefaultMode);
  if (shared) return shared;
  if (concept.childChoiceReleased === true || concept.registryDefault === true) return "free_choice";
  if (concept.childChoiceReleased === false || concept.registryDefault === false) return "fixed_anchor";
  return "flexible";
}

export function canOpenChoiceDrawerForMode(mode: ChildChoiceMode): boolean {
  return mode === "free_choice";
}

export function canDelayCurrentActivityForMode(mode: ChildChoiceMode): boolean {
  return mode === "flexible";
}
