export type BrainPlusPlacement = "solo" | "rail" | "none";

/** One add affordance owns a row at a time: never render the solo and rail forms together. */
export function brainPlusPlacement(input: {
  hasQuestion: boolean;
  logCount: number;
  canAdd: boolean;
}): BrainPlusPlacement {
  if (!input.canAdd) return "none";
  if (input.logCount > 0) return "rail";
  return input.hasQuestion ? "solo" : "none";
}