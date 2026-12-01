/**
 * messageAttach — pin what the child said to the row it belongs to.
 *
 * The live plan is the parent's protocol of the day, so a sentence like
 * "Ich möchte nicht anziehen" belongs AT the "Anziehen" card, not in a
 * floating pill above the toolbox that pushes the whole day down.
 *
 * Matching order:
 *   1. `plannedDayItemId` — the canonical anchor written by the day-flow
 *      command; an id can never be ambiguous, a label can,
 *   2. exact label match (older rows recorded only the activity label),
 *   3. otherwise the last row that had already started when the child spoke,
 *   4. otherwise the first row — never drop a message on the floor.
 *
 * Placement (so an episode always reads the same way):
 *   [Mittagessen — struck through, Veto]
 *     "Ich möchte nicht Mittagessen."   ← refusal, AFTER the vetoed row
 *     "Ich möchte Fangen spielen."      ← wish, BEFORE the replacement row
 *   [Fangen spielen]
 *
 * Pure + React-free; tested in messageAttach.test.ts.
 */
import { topAnchor } from "../dayFeed/logChip";

export type AttachableMessage = {
  id: string;
  label: string | null;
  createdAt: string;
  /** "refuse" stays with the vetoed card; "want" moves to the replacement. */
  kind?: string | null;
  /** Canonical anchor written by the day-flow command. */
  plannedDayItemId?: string | null;
  /**
   * True when the child spoke this sentence WHILE the anchored card was open
   * (talker taps). Such a sentence reads below the card; a veto/wish episode
   * keeps its own placement.
   */
  duringActivity?: boolean | null;
};

export type AttachableRow = {
  id: string;
  label: string | null;
  /** "HH:MM" — real anchor or the waterfall estimate. */
  startTime?: string | null;
  /** Veto tombstone: its wish sentence moves onto the replacement row. */
  vetoedAt?: string | null;
  /** ISO time this card was ticked off — a sentence after it belongs later. */
  completedAt?: string | null;
  /** Routine step: its sentences show at the routine card (steps are not top-level rows). */
  parentItemId?: string | null;
};

/** Bubbles rendered above (`before`) resp. below (`after`) each row. */
export type AttachedKidMessages<M> = {
  before: Map<string, M[]>;
  after: Map<string, M[]>;
};

const normalize = (value: string | null | undefined) =>
  (value ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** Minutes since midnight for "HH:MM", or null. */
function minutesOfDay(time: string | null | undefined): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function localMinutes(iso: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.getHours() * 60 + date.getMinutes();
}

function sortByTime<M extends AttachableMessage>(list: M[]): M[] {
  return list.slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

export function attachKidMessages<M extends AttachableMessage>(
  allRows: readonly AttachableRow[],
  messages: readonly M[],
): AttachedKidMessages<M> {
  const before = new Map<string, M[]>();
  const after = new Map<string, M[]>();
  let rows = allRows;
  if (rows.length === 0) return { before, after };

  const byRow = new Map<string, M[]>();
  const push = (rowId: string, message: M) => {
    const list = byRow.get(rowId) ?? [];
    list.push(message);
    byRow.set(rowId, list);
  };
  /**
   * Sentences that carry the card which was OPEN while the child spoke. The
   * card started first, the sentence happened afterwards — so the protocol
   * renders them BELOW that card.
   */
  const spokenDuringRow = new Set<string>();

  const byLabel = new Map<string, string>();
  for (const row of rows) {
    if (row.parentItemId) continue;
    const key = normalize(row.label);
    if (key && !byLabel.has(key)) byLabel.set(key, row.id);
  }

  const rowIds = new Set(allRows.map((row) => row.id));
  const parentOf = new Map(
    rows.filter((row) => row.parentItemId).map((row) => [row.id, row.parentItemId as string] as const),
  );
  const topLevel = rows.filter((row) => !row.parentItemId);
  rows = topLevel.length ? topLevel : rows;
  const topIds = new Set(rows.map((row) => row.id));

  for (const message of messages) {
    let anchor = message.plannedDayItemId;
    if (anchor && !topIds.has(anchor)) anchor = topAnchor(anchor, parentOf);
    if (anchor && !topIds.has(anchor)) anchor = rowIds.has(anchor) ? null : anchor;
    if (anchor && topIds.has(anchor)) {
      push(anchor, message);
      if (message.duringActivity) spokenDuringRow.add(message.id);
      continue;
    }
    const labelMatch = byLabel.get(normalize(message.label));
    if (labelMatch) {
      push(labelMatch, message);
      continue;
    }
    /*
     * No anchor and no label: fall back to the card the day was ON. A card that
     * had already been ticked off before the child spoke is not that card, so
     * prefer the latest started card that was still open — and only then the
     * latest started one at all.
     */
    const spokenAt = localMinutes(message.createdAt);
    let fallback = rows[0]!.id;
    if (spokenAt != null) {
      let started: string | null = null;
      let stillOpen: string | null = null;
      for (const row of rows) {
        const start = minutesOfDay(row.startTime);
        if (start == null || start > spokenAt) continue;
        started = row.id;
        const done = row.completedAt ? localMinutes(row.completedAt) : null;
        if (done == null || done >= spokenAt) stillOpen = row.id;
      }
      fallback = stillOpen ?? started ?? fallback;
    }
    push(fallback, message);
  }

  const rowById = new Map(rows.map((row) => [row.id, row] as const));
  const addTo = (target: Map<string, M[]>, rowId: string, list: M[]) => {
    if (!list.length) return;
    target.set(rowId, sortByTime([...(target.get(rowId) ?? []), ...list]));
  };

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    const list = byRow.get(row.id);
    if (!list?.length) continue;

    if (!row.vetoedAt) {
      // Spoken WHILE this card was open ⇒ below it: the card began, then the
      // sentence happened. Everything else (label match, time fallback) keeps
      // reading as a note about the activity that follows.
      addTo(
        after,
        row.id,
        list.filter((m) => spokenDuringRow.has(m.id)),
      );
      addTo(
        before,
        row.id,
        list.filter((m) => !spokenDuringRow.has(m.id)),
      );
      continue;
    }

    // Vetoed row: the refusal stays with the struck-through card, the wish
    // moves down to the activity the child actually chose.
    const replacement = rows.slice(i + 1).find((candidate) => !candidate.vetoedAt);
    const stays = replacement ? list.filter((m) => m.kind !== "want") : list;
    const moves = replacement ? list.filter((m) => m.kind === "want") : [];
    addTo(after, row.id, stays);
    if (replacement) addTo(before, replacement.id, moves);
  }

  // Keep the caller's map free of rows we never touched.
  for (const [rowId] of before) if (!rowById.has(rowId)) before.delete(rowId);
  return { before, after };
}
