import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { FOCUS_REPORT_STABLE_MS, parentFocusOpen, shouldApplyFocusCommand } from "@elija-os/core/kid/focusSync";
import { useLiveState } from "@/lib/live/LiveStateProvider";

/** The child owns the immediate picture state; network work happens afterwards. */
export function useKidFocusState(nightActive: boolean) {
  const { kidFocus, reportKidFocus, familyId } = useLiveState();
  const [opened, commitOpened] = useState(false);
  const [tapRevision, setTapRevision] = useState(0);
  const openedRef = useRef(false);
  const touched = useRef(false);
  const consumed = useRef(-1);
  const generation = useRef(0);
  const setOpened = useCallback((value: SetStateAction<boolean>) => {
    // Update before React commits: every tap sees its immediate predecessor,
    // and invalidates a waiting report even during the same render frame.
    const next = typeof value === "function" ? value(openedRef.current) : value;
    openedRef.current = next;
    touched.current = true;
    ++generation.current;
    commitOpened(next);
    // Even an even-numbered burst ending on the same state restarts stability.
    setTapRevision((revision) => revision + 1);
  }, []);
  useEffect(() => {
    consumed.current = -1;
    touched.current = false;
    openedRef.current = false;
    ++generation.current;
    commitOpened(false);
  }, [familyId]);
  useEffect(() => {
    if (!kidFocus || !shouldApplyFocusCommand(consumed.current, kidFocus.commandSequence)) return;
    const first = consumed.current < 0;
    consumed.current = kidFocus.commandSequence;
    if (first && kidFocus.commandSequence === 0) return;
    const next = !nightActive && (first && touched.current ? openedRef.current : first ? parentFocusOpen(kidFocus) : kidFocus.commandOpen);
    openedRef.current = next;
    ++generation.current;
    commitOpened(next);
    // Remote commands receive an immediate acknowledgement, child play waits 5s.
    if (!first) void reportKidFocus(next, kidFocus.commandSequence);
  }, [kidFocus?.commandSequence, kidFocus?.commandOpen, nightActive]);
  useEffect(() => {
    if (nightActive) {
      openedRef.current = false;
      ++generation.current;
      commitOpened(false);
    }
  }, [nightActive]);
  const shown = opened && !nightActive;
  useEffect(() => {
    const current = ++generation.current;
    if (!familyId || !kidFocus) return;
    const timer = window.setTimeout(() => {
      if (generation.current === current) void reportKidFocus(shown, consumed.current);
    }, FOCUS_REPORT_STABLE_MS);
    return () => { ++generation.current; window.clearTimeout(timer); };
  }, [shown, tapRevision, kidFocus !== null, kidFocus?.commandSequence, familyId, reportKidFocus]);
  return { opened: shown, setOpened };
}