export type LiveRoutineDisclosure =
  | { mode: "closed"; routineId: null; anchorId: string | null }
  | { mode: "manual" | "auto" | "dismissed"; routineId: string; anchorId: string | null };

export const CLOSED_LIVE_ROUTINE_DISCLOSURE: LiveRoutineDisclosure = {
  mode: "closed",
  routineId: null,
  anchorId: null,
};

export function isLiveRoutineExpanded(state: LiveRoutineDisclosure, routineId: string): boolean {
  return state.routineId === routineId && (state.mode === "manual" || state.mode === "auto");
}

export function openLiveRoutine(
  state: LiveRoutineDisclosure,
  routineId: string,
): LiveRoutineDisclosure {
  return { mode: "manual", routineId, anchorId: state.anchorId };
}

export function collapseLiveRoutine(
  state: LiveRoutineDisclosure,
  routineId: string,
): LiveRoutineDisclosure {
  if (!isLiveRoutineExpanded(state, routineId)) return state;
  return { mode: "dismissed", routineId, anchorId: state.anchorId };
}

/**
 * A routine becoming Now opens once. A deliberate close is respected until
 * the actual Now anchor changes; scrolling and child actions never enter here.
 */
export function updateLiveRoutineAnchor(
  state: LiveRoutineDisclosure,
  anchorId: string | null,
  anchorIsRoutine: boolean,
): LiveRoutineDisclosure {
  if (state.anchorId === anchorId) return state;
  if (anchorId && anchorIsRoutine) return { mode: "auto", routineId: anchorId, anchorId };
  return { mode: "closed", routineId: null, anchorId };
}
