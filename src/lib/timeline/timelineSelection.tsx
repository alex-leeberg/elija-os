/**
 * Phase 5 — In-memory multi-select context for the Life Timeline.
 *
 * Lives outside the URL by design (selection is transient + power-user only).
 * Exposes a tiny imperative API: enter/exit select mode, toggle individual
 * day ISO strings, clear, and a snapshot of the current selection.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type Ctx = {
  selectMode: boolean;
  selected: ReadonlySet<string>;
  count: number;
  enter: () => void;
  enterWith: (iso: string) => void;
  toggle: (iso: string) => void;
  clear: () => void;
  exit: () => void;
  has: (iso: string) => boolean;
};

const TimelineSelectionContext = createContext<Ctx | null>(null);

export function TimelineSelectionProvider({ children }: { children: ReactNode }) {
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  const enter = useCallback(() => setSelectMode(true), []);

  const enterWith = useCallback((iso: string) => {
    setSelectMode(true);
    setSelected((prev) => {
      const next = new Set(prev);
      next.add(iso);
      return next;
    });
  }, []);

  const toggle = useCallback((iso: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(iso)) next.delete(iso);
      else next.add(iso);
      return next;
    });
  }, []);

  const clear = useCallback(() => setSelected(new Set()), []);

  const exit = useCallback(() => {
    setSelected(new Set());
    setSelectMode(false);
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      selectMode,
      selected,
      count: selected.size,
      enter,
      enterWith,
      toggle,
      clear,
      exit,
      has: (iso: string) => selected.has(iso),
    }),
    [selectMode, selected, enter, enterWith, toggle, clear, exit],
  );

  return (
    <TimelineSelectionContext.Provider value={value}>
      {children}
    </TimelineSelectionContext.Provider>
  );
}

export function useTimelineSelection(): Ctx {
  const ctx = useContext(TimelineSelectionContext);
  if (!ctx) {
    throw new Error("useTimelineSelection must be used inside TimelineSelectionProvider");
  }
  return ctx;
}
