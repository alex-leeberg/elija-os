/**
 * builderResults — what the toolbox rail shows, as one pure decision.
 *
 * Two rules the live plan depends on, so they must be testable without a
 * browser:
 *  1. "Create new activity" is ALWAYS the last card of the activity rail — with
 *     or without a search query.
 *  2. While searching, the query is pre-filled as the name of the new activity,
 *     so a fruitless search turns into the next step instead of a dead end.
 */
export type BuilderRailPlan = {
  /** Show the plain "nothing here" sentence. */
  showEmptyHint: boolean;
  /** Render the create card (only when the host wired a handler). */
  showCreateCard: boolean;
  /** Name the create editor opens with. */
  createInitialLabel: string;
};

export function planBuilderRail(input: {
  conceptCount: number;
  routineCount: number;
  searching: boolean;
  query: string;
  canCreate: boolean;
}): BuilderRailPlan {
  const { conceptCount, routineCount, searching, query, canCreate } = input;
  return {
    showEmptyHint: conceptCount === 0 && (!searching || routineCount === 0),
    showCreateCard: canCreate,
    createInitialLabel: searching ? query.trim() : "",
  };
}
