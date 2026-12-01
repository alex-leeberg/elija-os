/**
 * What a tile tap does on the server. With `desired` the tap says what it
 * wants ("on"/"off"), so a repeated send (quiet retry, weak network) can never
 * flip a stored answer back out. Without it the old toggle stays.
 */
export type AutoLogToggleAction = "insert" | "remove" | "keep-on" | "keep-off";

export function decideAutoLogToggle(exists: boolean, desired?: "on" | "off" | null): AutoLogToggleAction {
  if (desired === "on") return exists ? "keep-on" : "insert";
  if (desired === "off") return exists ? "remove" : "keep-off";
  return exists ? "remove" : "insert";
}

/**
 * Food and medication are repeatable: the same thing twice a day is two
 * entries. A tap only takes something back when it names the exact entry it
 * created a moment ago (`entryId`) — an earlier answer is never removed by a tap.
 */
export type RepeatableTapAction = "insert" | "remove" | "keep-off";

export function decideRepeatableTap(desired?: "on" | "off" | null, entryId?: string | null): RepeatableTapAction {
  if (desired === "off") return entryId ? "remove" : "keep-off";
  return "insert";
}
