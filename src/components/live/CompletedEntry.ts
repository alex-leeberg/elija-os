/**
 * Shared shape for the "Done strip + drawer" used by both Admin Live and
 * Kid View. Decoupled from the planner timeline on purpose — this is just
 * a chronological list of completions, so Phase 12 (Spontaneous Toolbox)
 * can append unplanned items without disturbing waterfall layout.
 */
export type CompletedEntry = {
  /** Stable identifier for keying. Planned items reuse the planner_item id. */
  id: string;
  label: string;
  /** Optional concept id — used to render the concept image via UniversalIcon. */
  conceptId?: string;
  /** Lucide icon name fallback when no conceptId is available. */
  symbol?: string;
  /** ISO timestamp of completion. */
  completedAt: string;
  /** Where this completion came from. `spontaneous` is reserved for Phase 12. */
  source: "planned" | "spontaneous";
  /** When set, this entry is a child of a routine (for grouping). */
  parentRoutineId?: string;
};
