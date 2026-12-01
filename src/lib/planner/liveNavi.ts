import type { TimelineVisualState } from "./nowAnchor";

export type LiveNaviActions = {
  showComplete: boolean;
  showEdit: boolean;
  showRemove: boolean;
};

export type LiveNaviSections = {
  beforeNowIndex: number;
  afterNowIndex: number;
};

/** Pure presentation boundaries for the Bisher → Jetzt → Danach reading flow. */
export function resolveLiveNaviSections(
  rowIds: string[],
  nowItemId: string | null,
): LiveNaviSections {
  if (!nowItemId) return { beforeNowIndex: -1, afterNowIndex: -1 };
  const nowIndex = rowIds.indexOf(nowItemId);
  if (nowIndex < 0) return { beforeNowIndex: -1, afterNowIndex: -1 };
  return {
    beforeNowIndex: nowIndex > 0 ? nowIndex : -1,
    afterNowIndex: nowIndex < rowIds.length - 1 ? nowIndex : -1,
  };
}

/** Presentation-only action policy for the parent Live navigator. */
export function resolveLiveNaviActions(input: {
  visualState: TimelineVisualState;
  selected: boolean;
  readOnly: boolean;
  vetoed: boolean;
  canComplete: boolean;
  canRemove: boolean;
}): LiveNaviActions {
  if (input.readOnly || input.vetoed) {
    return { showComplete: false, showEdit: false, showRemove: false };
  }

  return {
    showComplete:
      input.canComplete &&
      (input.visualState === "now" || (input.selected && input.visualState === "future")),
    showEdit: input.visualState === "now" || input.selected,
    showRemove: input.canRemove && (input.visualState === "now" || input.selected),
  };
}

/** Keep the live episode below the sticky cockpit instead of centring it. */
export function liveNowTargetTop(stickyBottom: number, viewportHeight: number): number {
  return Math.max(stickyBottom + 12, Math.min(160, viewportHeight * 0.16));
}
/**
 * FIRM START CONTRACT (do not replace with auto-scroll): Live today opens with
 * the Now episode at scroll position 0. Everything before Now is not rendered
 * until the parent pulls upward. Returns the node index from which rendering
 * starts (0 = render everything).
 */
export function liveRenderStartIndex(input: {
  liveToday: boolean;
  nested: boolean;
  revealed: boolean;
  nowNodeIndex: number;
}): number {
  if (!input.liveToday || input.nested || input.revealed) return 0;
  return input.nowNodeIndex > 0 ? input.nowNodeIndex : 0;
}

/**
 * The bear's template status hangs right under the Now box all day, so it is
 * visible without pulling the past open; without a Now (e.g. nested views)
 * it falls back to the day's first activity.
 */
export function liveStatusSlotIndex(input: {
  liveToday: boolean;
  nested: boolean;
  nowNodeIndex: number;
  firstItemIndex: number;
}): number {
  // Always under the day's first activity ("Aufstehen"), never riding along
  // with the Now box (PO 2026-11-19); the past pull reveals it later in the day.
  void input.liveToday; void input.nested; void input.nowNodeIndex;
  return input.firstItemIndex;
}

/** Upward pull at the very top reveals the earlier day. */
export function shouldRevealPast(input: { scrollTop: number; pullDistancePx: number; thresholdPx?: number }): boolean {
  return input.scrollTop <= 2 && input.pullDistancePx >= (input.thresholdPx ?? 56);
}

/** The Now box counts as docked when its top touches the toolbox's bottom. */
export function isNowDocked(episodeTop: number, toolboxBottom: number, tolerancePx = 3): boolean {
  return Math.abs(episodeTop - toolboxBottom) <= tolerancePx;
}

/** Scroll distance that puts the Now box's top flush under the toolbox. */
export function liveNowDockDistance(episodeTop: number, toolboxBottom: number): number {
  return episodeTop - toolboxBottom;
}

/**
 * Scroll distance that puts the insert row `gapPx` under the toolbox.
 * The toolbox is sticky: until it reaches its sticky top it rides up WITH the
 * page (`stickyGapPx` = its current top minus its sticky top), so a downward
 * scroll must add that ride or the row ends that far below the toolbox.
 */
export function insertAlignScrollDelta(input: {
  slotTop: number;
  toolboxBottom: number;
  stickyGapPx: number;
  gapPx?: number;
}): number {
  const raw = input.slotTop - input.toolboxBottom - (input.gapPx ?? 8);
  if (raw <= 0) return raw;
  return raw + Math.max(0, input.stickyGapPx);
}

export type LiveCountRow = {
  id: string;
  parentItemId?: string | null;
  status: string;
  vetoedAt?: string | null;
  completedAt?: string | null;
};

/**
 * Separator counters: Zuvor = closed (completed/vetoed) top-level rows before
 * Now, also while hidden; Danach = open top-level rows after Now. A routine
 * block counts as one row because its children are never top-level.
 */
export function liveSectionCounts(
  rows: ReadonlyArray<LiveCountRow>,
  nowItemId: string | null,
): { before: number; after: number } {
  const top = rows.filter((row) => !row.parentItemId);
  const nowIndex = nowItemId ? top.findIndex((row) => row.id === nowItemId) : -1;
  if (nowIndex < 0) return { before: 0, after: 0 };
  const closed = (row: LiveCountRow) => row.status === "completed" || Boolean(row.completedAt) || Boolean(row.vetoedAt);
  return {
    before: top.slice(0, nowIndex).filter(closed).length,
    after: top.slice(nowIndex + 1).filter((row) => !closed(row)).length,
  };
}

/**
 * Insert-row magnet: the gap (identified by the row it follows) whose bottom
 * edge is closest to the reading line just below the toolbox.
 */
export function nearestInsertGap(
  gaps: ReadonlyArray<{ afterItemId: string; bottom: number }>,
  readingY: number,
): string | null {
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const gap of gaps) {
    const distance = Math.abs(gap.bottom - readingY);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = gap.afterItemId;
    }
  }
  return best;
}

export type LivePreviewNode =
  | { kind: "gap" }
  | {
      kind: "item";
      item: { status: string; vetoedAt?: string | null; completedAt?: string | null; parentItemId?: string | null };
    };

/**
 * Index of the card shown half-visible above "Zuvor" while the past is
 * hidden: the last closed (completed/vetoed) top-level item before Now.
 * Never an open row; a routine is one card. -1 = no preview.
 */
export function livePastPreviewIndex(nodes: ReadonlyArray<LivePreviewNode>, liveStartIndex: number): number {
  for (let i = Math.min(liveStartIndex, nodes.length) - 1; i >= 0; i--) {
    const node = nodes[i];
    if (node.kind !== "item" || node.item.parentItemId) continue;
    const closed = node.item.status === "completed" || Boolean(node.item.completedAt) || Boolean(node.item.vetoedAt);
    if (closed) return i;
  }
  return -1;
}
