/**
 * Auto-Update für Vorlagen — pure, deterministic drift detection (no AI).
 *
 * Templates are waterfalls: order matters, clock times mostly do not. So an
 * activity the parent keeps adding is placed by its NEIGHBOURS (the template
 * activity it usually follows), never by a time the parent typed. Chains of
 * several added activities keep their order. Tide energy tells us when an
 * addition is a regulation bridge right after a draining step.
 *
 * Sequence insights (read-only, never applied): back-to-back drains in the
 * template and "friction" — template steps the child keeps refusing or the
 * parent keeps deleting without reaching the removal threshold. Bridge and
 * stack mean exactly what `energy/tideSequence.ts` says they mean.
 */
import { findSequencePatterns, sequenceKind } from "../energy/tideSequence";
import { isBedtimeActivity } from "../kid/nightMode";

export type AutoUpdateMode = "off" | "relaxed" | "standard" | "max";

export const AUTO_UPDATE_MODES: readonly AutoUpdateMode[] = ["off", "relaxed", "standard", "max"];

export type AutoUpdateThresholds = {
  /** Calendar window every template is judged on; general templates fill it easily. */
  windowDays: number;
  minDays: number;
  minShare: number;
  /**
   * Archetype memory: a template with fewer of its own days in the window
   * (holidays in between) is topped up with its older days of the same kind
   * until it has this many…
   */
  recentDays: number;
  /** …but never from further back than this (long summer holidays still fit). */
  lookbackDays: number;
};

/** Thresholds count template days (one template usually covers some weekdays only). */
export const AUTO_UPDATE_THRESHOLDS: Record<Exclude<AutoUpdateMode, "off">, AutoUpdateThresholds> = {
  relaxed: { windowDays: 35, minDays: 4, minShare: 0.8, recentDays: 5, lookbackDays: 120 },
  standard: { windowDays: 28, minDays: 3, minShare: 0.7, recentDays: 4, lookbackDays: 120 },
  max: { windowDays: 14, minDays: 2, minShare: 1, recentDays: 2, lookbackDays: 120 },
};

function isoDaysBefore(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/**
 * The days one template is judged on ("archetype memory"): every day of its
 * kind inside the calendar window, topped up with its own older days up to
 * `recentDays` when holidays thinned the window out. Days of other kinds never
 * count — they belong to their own template. Newest first; today excluded.
 */
export function selectArchetypeDays<T extends { date: string }>(
  days: readonly T[],
  today: string,
  th: Pick<AutoUpdateThresholds, "windowDays" | "recentDays" | "lookbackDays">,
): T[] {
  const oldest = isoDaysBefore(today, th.lookbackDays);
  const windowStart = isoDaysBefore(today, th.windowDays);
  const past = days
    .filter((d) => d.date < today && d.date >= oldest)
    .sort((a, b) => b.date.localeCompare(a.date));
  const inWindow = past.filter((d) => d.date >= windowStart);
  return inWindow.length >= th.recentDays ? inWindow : past.slice(0, th.recentDays);
}

/** True when the archetype memory had to reach behind the calendar window. */
export function reachedBehindWindow(days: readonly { date: string }[], today: string, windowDays: number): boolean {
  const windowStart = isoDaysBefore(today, windowDays);
  return days.some((d) => d.date < windowStart);
}

/**
 * How closely real days followed their template: the share of template steps
 * that stayed as planned (not deleted by a parent, not refused by the child).
 * Additions do not lower it — they are what the updater looks for. Null when
 * the days hold no template step at all.
 */
export function templateAdherence(days: readonly ObservedDay[]): number | null {
  let total = 0;
  let kept = 0;
  for (const day of days) {
    for (const item of day.items) {
      if (item.source !== "template") continue;
      total += 1;
      if (item.vetoedByChild || (item.isDeleted && item.removedByParent)) continue;
      kept += 1;
    }
  }
  return total ? kept / total : null;
}

export function normalizeAutoUpdateMode(value: unknown): AutoUpdateMode {
  return AUTO_UPDATE_MODES.includes(value as AutoUpdateMode) ? (value as AutoUpdateMode) : "standard";
}

export type TemplateItemInput = { id: string; conceptId: string | null; label: string; position: number };

export type ObservedDayItem = {
  conceptId: string | null;
  label: string;
  /** "template" = materialised from the template; anything else = added by a parent. */
  source: string;
  isDeleted: boolean;
  /** Parent removed it (not a completion/rollover/child veto). */
  removedByParent: boolean;
  /** The child refused it in the Kid View (veto). Friction, never a removal. */
  vetoedByChild?: boolean;
  /** Waterfall order inside the day. */
  position: number;
};

export type ObservedDay = { date: string; items: ObservedDayItem[] };

export type TideStep = "drain2" | "drain1" | "neutral" | "charge1" | "charge2" | null;

export type DriftRemoval = { conceptId: string; label: string; itemIds: string[]; days: number; daysSeen: number };
export type DriftAddition = {
  conceptId: string;
  label: string;
  /** Template activity it follows; null = start of the day. */
  afterConceptId: string | null;
  /** The exact template copy it follows (repeated neighbours); null = start. */
  afterItemId?: string | null;
  afterLabel: string | null;
  /** Share of observed days with exactly this neighbour (0..1). */
  anchorShare: number;
  /** Order inside a chain of additions after the same neighbour. */
  chainOrder: number;
  days: number;
  daysSeen: number;
  /** Charging/neutral step right after a draining one. */
  bridge: boolean;
  /** Tide step of the addition and of its neighbour (display only). */
  step: string | null;
  afterStep: string | null;
};
/** A template step the family keeps deleting at its slot and adding again after another step. */
export type DriftMove = {
  conceptId: string;
  /** The template copy that moves. */
  itemId: string;
  label: string;
  /** Template copy it followed until now (null = start of the day). */
  fromAfterItemId: string | null;
  fromAfterLabel: string | null;
  /** Template copy it follows in real days (null = start of the day). */
  afterItemId: string | null;
  afterConceptId: string | null;
  afterLabel: string | null;
  /** Share of moved days with exactly this new neighbour (0..1). */
  anchorShare: number;
  days: number;
  daysSeen: number;
  bridge: boolean;
  step: string | null;
  afterStep: string | null;
};
export type TemplateDrift = { daysSeen: number; removed: DriftRemoval[]; added: DriftAddition[]; moved: DriftMove[] };

const START = "__start";

export function isDrain(step: TideStep | string | null | undefined) {
  return sequenceKind(step) === "drain";
}
export function isRecovery(step: TideStep | string | null | undefined) {
  return sequenceKind(step) === "calm";
}

export type OccurrenceOutcome = "kept" | "removed" | "moved" | "vetoed" | "absent";

/**
 * What happened to each copy of one template step on one observed day.
 * Copies are matched in waterfall order (materialisation keeps it). A deleted
 * copy only counts as *removed* while the day ends with fewer live copies of
 * the activity than the template planned — deleting it here and adding it
 * again elsewhere is a *move*, and repeated activities stay normal.
 */
export function templateOccurrenceOutcomes(day: ObservedDay, conceptId: string, templateCount: number): OccurrenceOutcome[] {
  const rows = day.items
    .filter((i) => i.conceptId === conceptId && i.source === "template")
    .sort((a, b) => a.position - b.position);
  const live = day.items.filter((i) => i.conceptId === conceptId && !i.isDeleted).length;
  let missing = Math.max(0, templateCount - live);
  const out: OccurrenceOutcome[] = [];
  for (let k = 0; k < templateCount; k += 1) {
    const row = rows[k];
    if (!row) out.push("absent");
    else if (row.vetoedByChild) out.push("vetoed");
    else if (row.isDeleted && row.removedByParent) {
      if (missing > 0) {
        missing -= 1;
        out.push("removed");
      } else out.push("moved");
    } else out.push("kept");
  }
  return out;
}

/** Template copies per activity, in waterfall order. */
function templateCopies(items: TemplateItemInput[]): Map<string, TemplateItemInput[]> {
  const out = new Map<string, TemplateItemInput[]>();
  for (const item of [...items].filter((i) => i.conceptId).sort((a, b) => a.position - b.position)) {
    out.set(item.conceptId as string, [...(out.get(item.conceptId as string) ?? []), item]);
  }
  return out;
}

/** Template rows of one day → the template copy they were materialised from (same order per activity). */
function mapTemplateCopies(day: ObservedDay, copiesOf: Map<string, TemplateItemInput[]>): Map<ObservedDayItem, string> {
  const out = new Map<ObservedDayItem, string>();
  for (const [conceptId, copies] of copiesOf) {
    day.items
      .filter((i) => i.conceptId === conceptId && i.source === "template")
      .sort((a, b) => a.position - b.position)
      .forEach((row, k) => {
        if (copies[k]) out.set(row, copies[k].id);
      });
  }
  return out;
}

export function detectTemplateDrift(input: {
  items: TemplateItemInput[];
  days: ObservedDay[];
  mode: AutoUpdateMode;
  rejectedConceptIds?: ReadonlySet<string>;
  /** Tide step per concept id (energy_step_v2). */
  energyByConcept?: ReadonlyMap<string, TideStep | string | null>;
}): TemplateDrift | null {
  if (input.mode === "off") return null;
  const th = AUTO_UPDATE_THRESHOLDS[input.mode];
  const days = input.days;
  const daysSeen = days.length;
  if (daysSeen < th.minDays) return null;
  const rejected = input.rejectedConceptIds ?? new Set<string>();
  const needed = Math.max(th.minDays, Math.ceil(daysSeen * th.minShare - 1e-9));

  const tpl = new Map<string, { label: string; itemIds: string[]; position: number }>();
  for (const b of [...input.items].sort((a, b) => a.position - b.position)) {
    if (!b.conceptId) continue;
    const e = tpl.get(b.conceptId) ?? { label: b.label, itemIds: [], position: b.position };
    e.itemIds.push(b.id);
    tpl.set(b.conceptId, e);
  }

  const removed: DriftRemoval[] = [];
  for (const [conceptId, t] of tpl) {
    if (rejected.has(conceptId)) continue;
    // Per template copy: a repeated step may lose one copy and keep the others.
    const counts = t.itemIds.map(() => 0);
    for (const day of days) {
      templateOccurrenceOutcomes(day, conceptId, t.itemIds.length).forEach((outcome, k) => {
        if (outcome === "removed") counts[k] += 1;
      });
    }
    const itemIds = t.itemIds.filter((_, k) => counts[k] >= needed);
    if (itemIds.length) removed.push({ conceptId, label: t.label, itemIds, days: Math.min(...counts.filter((c) => c >= needed)), daysSeen });
  }
  const leavingCopies = new Set(removed.flatMap((r) => r.itemIds));
  const copiesOf = templateCopies(input.items);
  const copyById = new Map(input.items.map((i) => [i.id, i]));

  // Additions: the anchor is the template COPY right before them (a repeated
  // neighbour such as a second "iPad" is its own place in the waterfall).
  type Stat = { label: string; days: number; anchors: Map<string, number>; chain: number[] };
  const stats = new Map<string, Stat>();
  for (const day of days) {
    const copyOfRow = mapTemplateCopies(day, copiesOf);
    const live = day.items.filter((i) => !i.isDeleted && i.conceptId).sort((a, b) => a.position - b.position);
    const seen = new Set<string>();
    let anchor = START;
    let chain = 0;
    for (const i of live) {
      const cid = i.conceptId as string;
      const copy = copyOfRow.get(i);
      if (copy && !leavingCopies.has(copy)) {
        anchor = copy;
        chain = 0;
        continue;
      }
      if (i.source === "template" || tpl.has(cid) || rejected.has(cid) || seen.has(cid)) continue;
      seen.add(cid);
      const s: Stat = stats.get(cid) ?? { label: i.label, days: 0, anchors: new Map<string, number>(), chain: [] };
      s.days += 1;
      s.anchors.set(anchor, (s.anchors.get(anchor) ?? 0) + 1);
      s.chain.push(chain);
      chain += 1;
      stats.set(cid, s);
    }
  }

  const added: DriftAddition[] = [];
  for (const [conceptId, s] of stats) {
    if (s.days < needed) continue;
    let best = START;
    let bestVotes = -1;
    for (const [a, v] of s.anchors) {
      // Ties go to the earlier neighbour so the waterfall stays stable.
      const earlier = (copyById.get(a)?.position ?? -1) < (copyById.get(best)?.position ?? -1);
      if (v > bestVotes || (v === bestVotes && earlier)) {
        best = a;
        bestVotes = v;
      }
    }
    // No stable place in the real days (e.g. it happens all over the day) = no evidence for one slot.
    if (bestVotes < needed) continue;
    const chainSorted: number[] = [...s.chain].sort((a, b) => a - b);
    const afterItemId = best === START ? null : best;
    const afterConceptId = afterItemId ? (copyById.get(afterItemId)?.conceptId ?? null) : null;
    const energy = input.energyByConcept;
    const step = (energy?.get(conceptId) ?? null) as string | null;
    const afterStep = afterConceptId ? ((energy?.get(afterConceptId) ?? null) as string | null) : null;
    added.push({
      conceptId,
      label: s.label,
      afterConceptId,
      afterItemId,
      afterLabel: afterItemId ? (copyById.get(afterItemId)?.label ?? null) : null,
      anchorShare: bestVotes / s.days,
      chainOrder: chainSorted[Math.floor((chainSorted.length - 1) / 2)] ?? 0,
      days: s.days,
      daysSeen,
      bridge: Boolean(afterConceptId && isDrain(afterStep) && isRecovery(step)),
      step,
      afterStep,
    });
  }
  const pos = (id: string | null | undefined) => (id ? (copyById.get(id)?.position ?? -1) : -1);
  added.sort((a, b) => pos(a.afterItemId) - pos(b.afterItemId) || a.chainOrder - b.chainOrder || a.label.localeCompare(b.label));

  const moved = detectMoves(input.items, days, needed, removed, rejected, input.energyByConcept);

  if (!removed.length && !added.length && !moved.length) return null;
  return { daysSeen, removed, added, moved };
}

/**
 * Moves: a template copy deleted at its slot while the same activity is added
 * again elsewhere on the same day. Its new neighbour is the template copy
 * right before the re-added row — order, never a clock time.
 */
function detectMoves(
  items: TemplateItemInput[],
  days: ObservedDay[],
  needed: number,
  removed: DriftRemoval[],
  rejected: ReadonlySet<string>,
  energy: ReadonlyMap<string, TideStep | string | null> | undefined,
): DriftMove[] {
  const ordered = items.filter((i) => i.conceptId).sort((a, b) => a.position - b.position);
  const removedItems = new Set(removed.flatMap((r) => r.itemIds));
  const copiesOf = templateCopies(items);
  const byId = new Map(ordered.map((i) => [i.id, i]));

  type Vote = { days: number; anchors: Map<string, number> };
  const votes = new Map<string, Vote>();
  for (const day of days) {
    const copyOfRow = mapTemplateCopies(day, copiesOf);
    const live = day.items.filter((i) => !i.isDeleted && i.conceptId).sort((a, b) => a.position - b.position);
    for (const [conceptId, copies] of copiesOf) {
      if (rejected.has(conceptId)) continue;
      const outcomes = templateOccurrenceOutcomes(day, conceptId, copies.length);
      const movedCopies = copies.filter((_, k) => outcomes[k] === "moved");
      if (!movedCopies.length) continue;
      // The re-added rows (not from the template), in order; pair them with the moved copies.
      const readded = live.filter((i) => i.conceptId === conceptId && i.source !== "template");
      movedCopies.forEach((copy, idx) => {
        const row = readded[idx];
        if (!row) return;
        let anchor = START;
        for (const prev of live) {
          if (prev === row) break;
          const id = copyOfRow.get(prev);
          if (id && id !== copy.id) anchor = id;
        }
        const v = votes.get(copy.id) ?? { days: 0, anchors: new Map<string, number>() };
        v.days += 1;
        v.anchors.set(anchor, (v.anchors.get(anchor) ?? 0) + 1);
        votes.set(copy.id, v);
      });
    }
  }

  const movingIds = new Set([...votes].filter(([, v]) => v.days >= needed).map(([id]) => id));
  const out: DriftMove[] = [];
  for (const [itemId, v] of votes) {
    if (!movingIds.has(itemId) || removedItems.has(itemId)) continue;
    let best = START;
    let bestVotes = -1;
    for (const [a, n] of v.anchors) if (n > bestVotes) [best, bestVotes] = [a, n];
    // The new neighbour must stay in the template and not move itself (no cycles).
    if (bestVotes < needed || (best !== START && (removedItems.has(best) || movingIds.has(best)))) continue;
    const item = byId.get(itemId)!;
    const index = ordered.indexOf(item);
    const previous = ordered.slice(0, index).reverse().find((i) => !removedItems.has(i.id)) ?? null;
    const afterItemId = best === START ? null : best;
    if ((previous?.id ?? null) === afterItemId) continue;
    const after = afterItemId ? byId.get(afterItemId) ?? null : null;
    const step = (energy?.get(item.conceptId as string) ?? null) as string | null;
    const afterStep = after?.conceptId ? ((energy?.get(after.conceptId) ?? null) as string | null) : null;
    out.push({
      conceptId: item.conceptId as string,
      itemId,
      label: item.label,
      fromAfterItemId: previous?.id ?? null,
      fromAfterLabel: previous?.label ?? null,
      afterItemId,
      afterConceptId: after?.conceptId ?? null,
      afterLabel: after?.label ?? null,
      anchorShare: bestVotes / v.days,
      days: v.days,
      daysSeen: days.length,
      bridge: Boolean(after && isDrain(afterStep) && isRecovery(step)),
      step,
      afterStep,
    });
  }
  return out.sort((a, b) => (byId.get(a.itemId)?.position ?? 0) - (byId.get(b.itemId)?.position ?? 0));
}

/**
 * New top-level order of a template after a drift: removed steps drop out,
 * moved copies slot in right after their new neighbour, additions right after
 * theirs (chains keep their order). Returns ids; new rows are `new:<conceptId>`.
 */
export function planTemplateOrder(
  items: Array<{ id: string; conceptId: string | null }>,
  drift: Pick<TemplateDrift, "removed" | "added"> & { moved?: Array<Pick<DriftMove, "itemId" | "afterItemId">> },
): string[] {
  const removedIds = new Set(drift.removed.flatMap((r) => r.itemIds));
  const moves = drift.moved ?? [];
  const movingIds = new Set(moves.map((m) => m.itemId));
  const conceptOf = new Map(items.map((i) => [i.id, i.conceptId]));

  // 1. Existing rows in their new order.
  const seq: string[] = [];
  const pushWithMoves = (id: string) => {
    seq.push(id);
    for (const m of moves) if (m.afterItemId === id && !seq.includes(m.itemId)) pushWithMoves(m.itemId);
  };
  for (const m of moves) if (m.afterItemId === null && !seq.includes(m.itemId)) pushWithMoves(m.itemId);
  for (const i of items) if (!removedIds.has(i.id) && !movingIds.has(i.id)) pushWithMoves(i.id);
  // A move whose neighbour vanished stays where it was.
  for (const i of items) if (movingIds.has(i.id) && !removedIds.has(i.id) && !seq.includes(i.id)) seq.splice(items.indexOf(i), 0, i.id);

  // 2. Additions after their exact neighbour copy (older entries: the neighbour's last copy).
  const atStart = (a: (typeof drift.added)[number]) => !a.afterConceptId && !a.afterItemId;
  const out: string[] = drift.added.filter(atStart).map((a) => `new:${a.conceptId}`);
  const placed = new Set<string>(drift.added.filter(atStart).map((a) => a.conceptId));
  const lastIdx = new Map<string, number>();
  seq.forEach((id, idx) => {
    const c = conceptOf.get(id);
    if (c) lastIdx.set(c, idx);
  });
  seq.forEach((id, idx) => {
    out.push(id);
    const c = conceptOf.get(id);
    for (const a of drift.added) {
      if (placed.has(a.conceptId)) continue;
      const here = a.afterItemId ? a.afterItemId === id : Boolean(c) && a.afterConceptId === c && lastIdx.get(c as string) === idx;
      if (!here) continue;
      out.push(`new:${a.conceptId}`);
      placed.add(a.conceptId);
    }
  });
  for (const a of drift.added) if (!placed.has(a.conceptId)) out.push(`new:${a.conceptId}`);
  return out;
}

/**
 * Undo of moves on the current order: each moved row goes back right after
 * the row it followed before (null = start). A vanished neighbour leaves it
 * where it is, so an undo never loses a row.
 */
export function revertMovedOrder(order: string[], moved: Array<{ itemId: string; fromAfterItemId: string | null }>): string[] {
  let out = [...order];
  for (const m of [...moved].reverse()) {
    if (!out.includes(m.itemId)) continue;
    if (m.fromAfterItemId !== null && !out.includes(m.fromAfterItemId)) continue;
    out = out.filter((id) => id !== m.itemId);
    out.splice(m.fromAfterItemId === null ? 0 : out.indexOf(m.fromAfterItemId) + 1, 0, m.itemId);
  }
  return out;
}

/** Parent removals only — completions, rollover and child vetoes are not a signal. */
export function isParentRemoval(deletionReason: string | null | undefined): boolean {
  const r = (deletionReason ?? "").toLowerCase();
  if (!r) return true;
  return !/(rollover|retire|complete|veto|replace|template_apply|clear|wipe|flatten|system)/.test(r);
}

/** A snapshot is due on the first run of a new Berlin month. */
export function monthlySnapshotDue(lastMonthlyIso: string | null, todayIso: string): boolean {
  return !lastMonthlyIso || lastMonthlyIso.slice(0, 7) !== todayIso.slice(0, 7);
}

/* ---------- Sequence insights (read-only) ---------- */

/** Friction needs fewer days than a change: it is a hint, never applied. */
export const FRICTION_THRESHOLDS: Record<AutoUpdateMode, { minDays: number; minShare: number }> = {
  off: { minDays: 2, minShare: 0.5 },
  relaxed: { minDays: 3, minShare: 0.6 },
  standard: { minDays: 2, minShare: 0.5 },
  max: { minDays: 2, minShare: 0.4 },
};

export type SequenceInsightStep = { conceptId: string; label: string; step: string | null };
export type SequenceFriction = {
  /** The template copy it is about (repeated steps are judged copy by copy). */
  itemId: string;
  step: SequenceInsightStep;
  /** Days the child refused it. */
  vetoDays: number;
  /** Days a parent deleted it without adding it back elsewhere. */
  removedDays: number;
  /** Days with either signal. */
  days: number;
  /** Days the step was planned from the template at all. */
  presentDays: number;
  /** Template step right before it (null = start of the day). */
  before: SequenceInsightStep | null;
  /** The step before drains — a bridge in between is the obvious experiment. */
  afterDrain: boolean;
};
export type TemplateSequenceInsights = {
  daysSeen: number;
  bridges: Array<{ after: SequenceInsightStep; bridge: SequenceInsightStep }>;
  stacks: Array<{ first: SequenceInsightStep; second: SequenceInsightStep }>;
  frictions: SequenceFriction[];
};

export function detectSequenceInsights(input: {
  items: TemplateItemInput[];
  days: ObservedDay[];
  mode: AutoUpdateMode;
  rejectedConceptIds?: ReadonlySet<string>;
  energyByConcept?: ReadonlyMap<string, TideStep | string | null>;
}): TemplateSequenceInsights {
  const energy = input.energyByConcept;
  // Copies the auto-update is about to take out are a change, not a hint.
  const drift = detectTemplateDrift({ items: input.items, days: input.days, mode: input.mode, rejectedConceptIds: input.rejectedConceptIds });
  const leaving = new Set((drift?.removed ?? []).flatMap((r) => r.itemIds));
  const ordered = [...input.items].filter((i) => i.conceptId).sort((a, b) => a.position - b.position);
  const stepOf = (item: TemplateItemInput): SequenceInsightStep => ({
    conceptId: item.conceptId as string,
    label: item.label,
    step: ((item.conceptId && energy?.get(item.conceptId)) ?? null) as string | null,
  });
  const byId = new Map(ordered.map((i) => [i.id, i]));
  // Pinch points and buffers on the template as it is about to be lived (leaving copies drop out).
  const staying = ordered.filter((i) => !leaving.has(i.id));
  const patterns = findSequencePatterns(staying.map((i) => ({ id: i.id, step: stepOf(i).step })));
  const bridges = patterns.bridges.map((b) => ({ after: stepOf(byId.get(b.afterId)!), bridge: stepOf(byId.get(b.bridgeId)!) }));
  // Going to bed after a load is not a pinch point: the night itself is the recovery.
  const stacks = patterns.stacks
    .filter((s) => !isBedtimeActivity({ label: byId.get(s.secondId)?.label }))
    .map((s) => ({ first: stepOf(byId.get(s.firstId)!), second: stepOf(byId.get(s.secondId)!) }));

  const th = FRICTION_THRESHOLDS[input.mode];
  const frictions: SequenceFriction[] = [];
  const copies = new Map<string, number>();
  for (const item of ordered) copies.set(item.conceptId as string, (copies.get(item.conceptId as string) ?? 0) + 1);
  const ordinal = new Map<string, number>();
  ordered.forEach((item, index) => {
    const conceptId = item.conceptId as string;
    const k = ordinal.get(conceptId) ?? 0;
    ordinal.set(conceptId, k + 1);
    if (leaving.has(item.id)) return;
    let presentDays = 0;
    let vetoDays = 0;
    let removedDays = 0;
    for (const day of input.days) {
      const outcome = templateOccurrenceOutcomes(day, conceptId, copies.get(conceptId) ?? 1)[k];
      if (outcome === "absent") continue;
      presentDays += 1;
      if (outcome === "vetoed") vetoDays += 1;
      if (outcome === "removed") removedDays += 1;
    }
    const days = vetoDays + removedDays;
    if (presentDays === 0 || days < th.minDays || days < Math.ceil(presentDays * th.minShare - 1e-9)) return;
    const previous = index > 0 ? ordered[index - 1] : null;
    const before = previous ? stepOf(previous) : null;
    frictions.push({ itemId: item.id, step: stepOf(item), vetoDays, removedDays, days, presentDays, before, afterDrain: sequenceKind(before?.step) === "drain" });
  });
  frictions.sort((a, b) => b.days / b.presentDays - a.days / a.presentDays || b.days - a.days);

  return { daysSeen: input.days.length, bridges, stacks, frictions };
}

/**
 * How a detected change reaches the template — independent of the sensitivity
 * mode (relaxed/standard/max only decide WHEN a pattern counts):
 * - "auto": the bear changes the template right away (snapshot + 1-tap undo).
 * - "proposal": the bear only suggests; nothing changes until a parent accepts.
 * Unknown values fall back to "proposal" — the cautious path never edits silently.
 */
export type AutoUpdateApproval = "auto" | "proposal";
export const AUTO_UPDATE_APPROVALS: readonly AutoUpdateApproval[] = ["auto", "proposal"];

export function normalizeAutoUpdateApproval(value: unknown): AutoUpdateApproval {
  return value === "auto" ? "auto" : "proposal";
}

/** Whether a detected drift may write the template now. */
export function shouldApplyDriftNow(approval: AutoUpdateApproval): boolean {
  return approval === "auto";
}

/**
 * A stored proposal accepted later: drop rows that no longer exist in the
 * template (the parent may have edited it meanwhile), so accepting never
 * touches a row it did not see.
 */
export function pruneDriftToTemplate(drift: TemplateDrift, existingItemIds: ReadonlySet<string>): TemplateDrift | null {
  const removed = drift.removed
    .map((r) => ({ ...r, itemIds: r.itemIds.filter((id) => existingItemIds.has(id)) }))
    .filter((r) => r.itemIds.length);
  const moved = drift.moved.filter(
    (m) => existingItemIds.has(m.itemId) && (m.afterItemId === null || existingItemIds.has(m.afterItemId)),
  );
  const added = drift.added.map((a) =>
    a.afterItemId && !existingItemIds.has(a.afterItemId) ? { ...a, afterItemId: null } : a,
  );
  if (!removed.length && !added.length && !moved.length) return null;
  return { ...drift, removed, added, moved };
}
