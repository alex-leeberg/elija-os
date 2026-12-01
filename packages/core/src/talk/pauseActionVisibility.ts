/**
 * Which tiles the child sees in Pause & Help for a given mitbestimmung mode.
 * Shared by the real Pause drawer and the parent's preview in the guided
 * creator, so the preview can never promise something the child won't get.
 */
import type { ChildChoiceMode } from "../kid/childChoiceMode";
import { TALK_PAUSE_ACTIONS, type TalkPauseActionId } from "./talkPauseActions";

export function visiblePauseActionIds(mode: ChildChoiceMode, hasSteps: boolean): TalkPauseActionId[] {
  const visible = new Set<TalkPauseActionId>(["flow", "talk", "parents"]);
  if (mode === "free_choice") visible.add("choice");
  if (mode === "flexible") visible.add("delay");
  if (hasSteps) visible.add("steps");
  return TALK_PAUSE_ACTIONS.filter((action) => visible.has(action.id)).map((a) => a.id);
}
