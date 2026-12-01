/** Tide Model predictability: which day-flow events count as spontaneous. */
const SPONTANEOUS_EVENTS = new Set(["item_added", "parent_removed", "reordered", "child_vetoed"]);
/** Which day-flow events count as a spontaneous change (Tide predictability). */
export function countsAsSpontaneous(eventType: string): boolean {
  return SPONTANEOUS_EVENTS.has(eventType);
}

/**
 * Events in time order. Planning before the day starts (before the first
 * completion) is preparation, not a spontaneous change — only what happens
 * after the day got going counts.
 */
export function tallyPredictability(events: string[]): { started: boolean; spontaneousChanges: number } {
  let started = false;
  let spontaneousChanges = 0;
  for (const type of events) {
    if (type === "completed") started = true;
    else if (started && countsAsSpontaneous(type)) spontaneousChanges += 1;
  }
  return { started, spontaneousChanges };
}

