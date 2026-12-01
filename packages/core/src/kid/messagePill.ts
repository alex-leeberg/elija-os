/**
 * Which controls a child sentence shows in its Live chat pill.
 *
 * The pill never holds more than two slots, so a bubble keeps the height it
 * had with play + mute. When there are more actions than slots, the most
 * important one stays visible and everything else moves into a floating menu
 * behind a "more" slot. A booked energy value beats the picture: the left
 * circle then shows the booking and the whole pill takes its colour.
 */
export type MessagePillAction = "energy" | "picture" | "undoEnergy" | "log" | "queue" | "later" | "future" | "promise" | "replace" | "pause" | "play" | "mute";

/** Lower = more important. New actions only need a rank here. */
const PRIORITY: Record<MessagePillAction, number> = { energy: 0, picture: 1, play: 2, mute: 3, undoEnergy: 4, log: 5, queue: 6, promise: 7, later: 8, future: 9, replace: 10, pause: 11 };
/** Order inside the floating menu (the action a parent wants most first). */
const MENU_ORDER: MessagePillAction[] = ["undoEnergy", "log", "queue", "promise", "later", "future", "replace", "pause", "play", "mute"];
/** Actions that only make sense behind the menu, never as a bare slot. */
const MENU_ONLY: MessagePillAction[] = ["undoEnergy", "log", "queue", "later", "future", "promise", "replace", "pause"];

export const MESSAGE_PILL_SLOTS = 2;

export type MessagePillLayout = {
  /** Shown inline, left to right. */
  inline: MessagePillAction[];
  /** Behind the "more" slot; empty = no "more" slot. */
  menu: MessagePillAction[];
};

export function planMessagePill(available: readonly MessagePillAction[]): MessagePillLayout {
  let unique = [...new Set(available)].sort((a, b) => PRIORITY[a] - PRIORITY[b]);
  // The booked energy takes the picture's place in the left circle.
  if (unique.includes("energy")) unique = unique.filter((a) => a !== "picture");
  const needsMenu = unique.length > MESSAGE_PILL_SLOTS || unique.some((a) => MENU_ONLY.includes(a));
  if (!needsMenu) return { inline: unique, menu: [] };
  const [first, ...rest] = unique;
  if (first && MENU_ONLY.includes(first)) return { inline: [], menu: orderMenu(unique) };
  return { inline: [first as MessagePillAction], menu: orderMenu(rest) };
}

function orderMenu(rest: MessagePillAction[]): MessagePillAction[] {
  return MENU_ORDER.filter((a) => rest.includes(a)).concat(rest.filter((a) => !MENU_ORDER.includes(a)));
}

/** Pill colour: energy booking wins, then a logged meal (lighter green). */
export type MessagePillTone = "energyPlus" | "energyMinus" | "logged" | "queued" | "later" | "future" | "replaced" | "paused" | "neutral";

/** Energy wins, then a logged meal, then the wish's answer: gentle no (yellow), next (green), hourglass (amber), promised day (ice). */
export function messagePillTone(input: { energyPoints: number | null; logged: boolean; queued?: boolean; promise?: "timer" | "day" | "pause" | null; replaced?: boolean }): MessagePillTone {
  if (input.energyPoints != null) return input.energyPoints < 0 ? "energyMinus" : "energyPlus";
  if (input.logged) return "logged";
  if (input.replaced) return "replaced";
  if (input.queued) return "queued";
  if (input.promise === "pause") return "paused";
  if (input.promise === "timer") return "later";
  if (input.promise === "day") return "future";
  return "neutral";
}
