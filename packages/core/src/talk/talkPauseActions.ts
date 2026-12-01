/** Fixed visual places shown in the child-facing Pause & Help drawer. */
export const TALK_PAUSE_AREA = "pause" as const;

export const TALK_PAUSE_ACTIONS = [
  { id: "flow", key: "talk.pause.flow", symbolKey: "waves", glyph: "〰️" },
  { id: "choice", key: "talk.pause.choice", symbolKey: "heart-handshake", glyph: "🧩" },
  { id: "delay", key: "talk.pause.delay", symbolKey: "arrow-left-right", glyph: "↔️" },
  { id: "steps", key: "talk.pause.steps", symbolKey: "footprints", glyph: "👣" },
  { id: "talk", key: "talk.pause.talk", symbolKey: "message-circle", glyph: "💬" },
  { id: "parents", key: "talk.pause.parents", symbolKey: "users", glyph: "👨‍👩‍👧" },
] as const;

export type TalkPauseActionId = (typeof TALK_PAUSE_ACTIONS)[number]["id"];

export function talkPauseActionKey(id: TalkPauseActionId): string {
  return TALK_PAUSE_ACTIONS.find((action) => action.id === id)?.key ?? `talk.pause.${id}`;
}

export function isTalkPauseActionKey(key: string): boolean {
  return TALK_PAUSE_ACTIONS.some((action) => action.key === key);
}