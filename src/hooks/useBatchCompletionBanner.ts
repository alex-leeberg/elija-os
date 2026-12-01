import { useEffect, useRef, useState } from "react";
import { BatchCompletionTracker, type CompletionRow } from "@/lib/images/batchCompletion";

/** Both guided editors consume their existing polling, never another job source. */
export function useBatchCompletionBanner(sessionKey: string | null, rows: readonly CompletionRow[]) {
  const tracker = useRef(new BatchCompletionTracker());
  const [readySetIds, setReadySetIds] = useState<string[]>([]);
  useEffect(() => {
    tracker.current = new BatchCompletionTracker();
    setReadySetIds([]);
  }, [sessionKey]);
  useEffect(() => {
    if (!sessionKey) return;
    const finished = tracker.current.update(rows);
    if (finished.length) setReadySetIds((previous) => [...new Set([...previous, ...finished])]);
  }, [sessionKey, rows]);
  return { readySetIds, dismiss: () => setReadySetIds([]) };
}