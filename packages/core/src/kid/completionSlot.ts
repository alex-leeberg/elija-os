/**
 * completionSlot — the pure state machine behind the kid view's "put the card
 * into the slot" gesture, plus the sound each transition is allowed to make.
 *
 * First principles: exactly three moments (peel → aim → insert), each with ONE
 * fixed sound. A transition never fires twice, and going backwards is silent —
 * so waving a card over the slot cannot turn into a noise toy.
 *
 * Pure + React-free; tested in completionSlot.test.ts.
 */

export type CompletionSlotPhase = "closed" | "peeled" | "open" | "inserted";

export type CompletionSlotSound = "velcro" | "latch" | "clack" | null;

export type CompletionSlotInput = {
  /** The child holds the card. */
  dragging: boolean;
  /** The card has travelled far enough to count as "aiming at the slot". */
  nearSlot: boolean;
  /** The completion animation is running (card disappears into the slot). */
  completing: boolean;
};

export type CompletionSlotGuard = {
  hasActiveItem: boolean;
  itemLocked: boolean;
  timerLocked: boolean;
  busy: boolean;
};

export type CompletionSlotGeometryInput = {
  cardTop: number;
  faceBottom: number;
  slotTop: number;
};

/**
 * Measure the gesture against the real mouth of the dock. Keeping this pure
 * makes the merged control/slot geometry predictable at every viewport size.
 */
export function completionSlotGeometry({
  cardTop,
  faceBottom,
  slotTop,
}: CompletionSlotGeometryInput): { dropThreshold: number; insertDistance: number } {
  const values = [cardTop, faceBottom, slotTop];
  if (!values.every(Number.isFinite)) return { dropThreshold: 140, insertDistance: 300 };

  const dropThreshold = Math.max(72, Math.min(190, slotTop - faceBottom + 18));
  const insertDistance = Math.max(dropThreshold + 80, slotTop - cardTop + 20);
  return {
    dropThreshold: Math.round(dropThreshold),
    insertDistance: Math.round(insertDistance),
  };
}

export function resolveSlotPhase(input: CompletionSlotInput): CompletionSlotPhase {
  if (input.completing) return "inserted";
  if (!input.dragging) return "closed";
  return input.nearSlot ? "open" : "peeled";
}

const FORWARD_SOUND: Partial<Record<CompletionSlotPhase, CompletionSlotSound>> = {
  peeled: "velcro",
  open: "latch",
  inserted: "clack",
};

const ORDER: CompletionSlotPhase[] = ["closed", "peeled", "open", "inserted"];

/**
 * Sound for a phase change. Only forward steps make a sound; letting go, or
 * pulling the card back out of the slot's reach, stays silent.
 */
export function selectSlotSound(
  previous: CompletionSlotPhase,
  next: CompletionSlotPhase,
): CompletionSlotSound {
  if (previous === next) return null;
  if (ORDER.indexOf(next) < ORDER.indexOf(previous)) return null;
  return FORWARD_SOUND[next] ?? null;
}

/** How far the drag has to travel (px) before the slot opens. */
export const COMPLETION_SLOT_OPEN_RATIO = 0.55;

export function isNearSlot(dragDistance: number, dropThreshold: number): boolean {
  if (!Number.isFinite(dragDistance) || dropThreshold <= 0) return false;
  return dragDistance >= dropThreshold * COMPLETION_SLOT_OPEN_RATIO;
}

/** Drag and the accessible check action must obey exactly the same gate. */
export function canCompleteSlot(input: CompletionSlotGuard): boolean {
  return input.hasActiveItem && !input.itemLocked && !input.timerLocked && !input.busy;
}

/** The check action stays calm and becomes nearly immediate with reduced motion. */
export function completionStepDelay(reducedMotion: boolean): number {
  return reducedMotion ? 40 : 180;
}
