export type KidCardMotionState = "idle" | "pressed" | "dragging" | "inserting";

export type KidCardMotionInput = {
  pressed: boolean;
  dragging: boolean;
  inserting: boolean;
};

/**
 * A card can only communicate one physical state at a time. Completion and
 * dragging always beat a press so a lifted card returns to its exact slot size
 * before it travels toward the dock.
 */
export function resolveKidCardMotionState({
  pressed,
  dragging,
  inserting,
}: KidCardMotionInput): KidCardMotionState {
  if (inserting) return "inserting";
  if (dragging) return "dragging";
  if (pressed) return "pressed";
  return "idle";
}