/**
 * childChoice — the pure rules behind "Veto & Mitbestimmung durch dein Kind".
 *
 * First principles (grounded in the studies in our own Science Hub):
 *   - Monotropism + executive dysfunction: a task switch is expensive, so the
 *     child's screen must present the *fewest* meaningful options, never a
 *     complete catalogue. Hence hard caps.
 *   - Intense World / reduced GABA: symbol-first, no badges, no counters in
 *     the child's face. Stats only ever influence ORDER, never visibility.
 *   - Demand avoidance: nothing is hidden as a punishment. A vetoed activity
 *     stays selectable; it just sinks in the ranking.
 *
 * React-free and DB-free; tested in childChoice.test.ts.
 */

import {
  cleanChildChoiceMode,
  resolveChildChoiceMode,
  type ChildChoiceMode,
} from "./childChoiceMode";
import {
  buildCategoryCover,
  normalizeCoverMode,
  type CategoryCover,
} from "./categoryCollage";

/** Max tiles the child ever sees on one screen. */
export const KID_CHOICE_MAX_CATEGORIES = 8;
export const KID_CHOICE_MAX_ACTIVITIES = 8;

/** Tags that can never be a child-choice substitute (logistics / outings). */
export const CHILD_CHOICE_BLOCKED_TAGS = [
  "ausflug",
  "reise",
  "schule",
  "therapie",
  "familien-mahlzeit",
  "grundroutine",
  "abendroutine",
  "bad",
] as const;

/** Tags released by default in the shared library (home-doable). */
export const CHILD_CHOICE_DEFAULT_TAGS = [
  "regulation & safe spaces",
  "freizeit",
  "spezialinteresse",
  "sensory",
] as const;

export type ChildChoiceStat = {
  activityConceptId: string;
  chosenCount: number;
  vetoCount: number;
  lastChosenAt?: string | null;
  lastVetoAt?: string | null;
};

export type ChildChoiceConcept = {
  id: string;
  conceptKey?: string | null;
  label: string;
  tags: string[];
  /** Activity class: free swap, flexible help/delay, or fixed anchor. */
  childChoiceMode?: ChildChoiceMode | string | null;
  /** Shared-library activity class default. */
  registryDefaultMode?: ChildChoiceMode | string | null;
  /** Legacy `null` ⇒ inherit the shared-library default. */
  childChoiceReleased: boolean | null;
  /** Explicit family approval for the narrower Flow regulation chooser. */
  flowChoiceReleased?: boolean | null;
  /** Curated shared default for Flow when the family has not decided. */
  registryFlowDefault?: boolean | null;
  /** Legacy shared-library default for this concept key. */
  registryDefault?: boolean | null;
  imageUrl?: string | null;
  energyDelta?: number | null;
};

/**
 * The single source of truth for "may the child pick this?".
 * Explicit family value wins; otherwise the shared-library default; otherwise
 * flexible (silence keeps communication open without granting a swap).
 */
export function resolveChildChoiceRelease(concept: {
  childChoiceMode?: ChildChoiceMode | string | null;
  registryDefaultMode?: ChildChoiceMode | string | null;
  childChoiceReleased: boolean | null | undefined;
  registryDefault?: boolean | null;
}): boolean {
  return resolveChildChoiceMode(concept) === "free_choice";
}

export { cleanChildChoiceMode, resolveChildChoiceMode, type ChildChoiceMode };

/** A tag that may never be offered, regardless of the release flag. */
export function isBlockedChoiceTag(tag: string): boolean {
  return (CHILD_CHOICE_BLOCKED_TAGS as readonly string[]).includes(tag.trim().toLowerCase());
}

/** Concepts the child is actually allowed to choose from. */
export function selectableChoiceConcepts(concepts: ChildChoiceConcept[]): ChildChoiceConcept[] {
  return concepts.filter((concept) => {
    if (resolveChildChoiceMode(concept) !== "free_choice") return false;
    return !concept.tags.some((tag) => isBlockedChoiceTag(tag));
  });
}

/** Flow is narrower than veto: only home-doable regulation/leisure choices. */
export function selectableFlowConcepts(concepts: ChildChoiceConcept[]): ChildChoiceConcept[] {
  /* The parent's Flow mark alone decides — the category never filters an
     activity out again (it silently hid Baden, Schwimmbad, … before). Only
     an explicit family mark also beats the logistics blocklist (Baden,
     Schwimmbad were marked and still hidden); only a shared-library default
     still respects it. */
  return concepts.filter((concept) => {
    if (concept.flowChoiceReleased === true) return true;
    if (concept.flowChoiceReleased === false) return false;
    if (concept.registryFlowDefault !== true) return false;
    return !concept.tags.some((tag) => isBlockedChoiceTag(tag));
  });
}

/** Flow screen: one flat, uncapped list — most chosen by the child first, then A–Z. */
export function rankFlowActivities(
  concepts: ChildChoiceConcept[],
  stats: ChildChoiceStat[],
): ChildChoiceConcept[] {
  return rankChoiceActivities(selectableFlowConcepts(concepts), stats, Number.POSITIVE_INFINITY);
}

function statFor(stats: ChildChoiceStat[], id: string): ChildChoiceStat | undefined {
  return stats.find((s) => s.activityConceptId === id);
}

/**
 * Ranking score. Chosen counts lift, vetoes sink — but a veto never removes
 * an option, and the gap is deliberately small so the list stays stable and
 * predictable for the child (no shuffling surprises).
 */
export function choiceScore(stat: ChildChoiceStat | undefined): number {
  if (!stat) return 0;
  return stat.chosenCount * 2 - stat.vetoCount;
}

export function rankChoiceActivities(
  concepts: ChildChoiceConcept[],
  stats: ChildChoiceStat[],
  limit = KID_CHOICE_MAX_ACTIVITIES,
): ChildChoiceConcept[] {
  return [...concepts]
    .sort((a, b) => {
      const diff = choiceScore(statFor(stats, b.id)) - choiceScore(statFor(stats, a.id));
      if (diff !== 0) return diff;
      return a.label.localeCompare(b.label);
    })
    .slice(0, Math.max(0, limit));
}

export type ChildChoiceCategory = {
  tag: string;
  /** Child-facing name; `null` ⇒ derive it from the tag. */
  label?: string | null;
  /** Concepts inside the category, already ranked and capped. */
  activities: ChildChoiceConcept[];
  /** Legacy single-picture field — kept so older callers keep compiling. */
  coverImageUrl: string | null;
  /** What the tile paints: one picture, or a collage of up to four. */
  cover: CategoryCover;
  /** Sum of the category's choice scores — used only for ordering. */
  score: number;
};


/**
 * Child-facing category label.
 *
 * Tags are stored technical and lowercase ("regulation & safe spaces"). A child
 * with high support needs needs a SHORT, capitalised word instead: no ampersand
 * constructs, no more than `maxWords` words, never an empty string.
 */
export function choiceCategoryLabel(
  tag: string,
  options: { andWord?: string; maxWords?: number } = {},
): string {
  const andWord = options.andWord ?? "und";
  const maxWords = Math.max(1, options.maxWords ?? 2);
  const words = tag
    .replace(/[_/]+/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean)
    .map((word) => (word === "&" || word.toLowerCase() === "and" || word.toLowerCase() === "und" ? andWord : word));
  if (words.length === 0) return tag.trim();
  // Drop the connector when it would eat one of the few visible words.
  const meaningful = words.length > maxWords ? words.filter((word) => word !== andWord) : words;
  const kept = (meaningful.length > 0 ? meaningful : words).slice(0, maxWords);
  return kept
    .map((word) => (word === andWord ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}


/**
 * Build the two-level choice tree: categories (level 1) → activities (level 2).
 * A concept lands in its first non-blocked tag so the child never meets the
 * same picture twice.
 */
export function buildChoiceCategories(
  concepts: ChildChoiceConcept[],
  stats: ChildChoiceStat[],
  options: {
    /** `tag → the ONE picture the parent picked (or uploaded)` */
    coverByTag?: Record<string, string | null>;
    /** `tag → 'collage' | 'image'`; missing ⇒ the collage standard. */
    coverModeByTag?: Record<string, string | null>;
    /** `tag → extra pictures for the collage` (server-signed, optional). */
    collageByTag?: Record<string, string[]>;
    /** `tag → child-facing name` (parent-curated, else derived). */
    labelByTag?: Record<string, string>;
    /** Categories the parent switched off for the child's screen. */
    hiddenTags?: readonly string[];
    /** Caller already applied a narrower eligibility rule (for example Flow). */
    preselected?: boolean;
    /** Pro mode: an activity appears in EVERY (non-blocked) tag, not only its first. */
    allTags?: boolean;
    /** Pro mode: every activity and every category, ignoring child-choice release and blocked tags. */
    includeBlocked?: boolean;
    maxCategories?: number;
    maxActivities?: number;
  } = {},
): ChildChoiceCategory[] {
  const selectable = options.preselected || options.includeBlocked ? concepts : selectableChoiceConcepts(concepts);
  const hidden = new Set((options.hiddenTags ?? []).map((tag) => tag.trim().toLowerCase()));
  const buckets = new Map<string, ChildChoiceConcept[]>();

  for (const concept of selectable) {
    const eligible = [
      ...new Set(
        concept.tags
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t && (options.includeBlocked || !isBlockedChoiceTag(t)) && !hidden.has(t)),
      ),
    ];
    const tags = options.allTags ? eligible : eligible.slice(0, 1);
    for (const tag of tags) {
      const list = buckets.get(tag) ?? [];
      list.push(concept);
      buckets.set(tag, list);
    }
  }

  const categories: ChildChoiceCategory[] = [];
  for (const [tag, list] of buckets) {
    const activities = rankChoiceActivities(list, stats, options.maxActivities ?? KID_CHOICE_MAX_ACTIVITIES);
    const parentCover = options.coverByTag?.[tag] ?? null;
    const collageSources =
      options.collageByTag?.[tag] ?? activities.map((activity) => activity.imageUrl ?? null);
    const cover = buildCategoryCover(collageSources, {
      mode: normalizeCoverMode(options.coverModeByTag?.[tag]),
      coverUrl: parentCover,
    });
    categories.push({
      tag,
      label: options.labelByTag?.[tag] ?? null,
      activities,
      coverImageUrl: cover.urls[0] ?? null,
      cover,
      score: list.reduce((sum, c) => sum + choiceScore(statFor(stats, c.id)), 0),
    });
  }


  return categories
    .sort((a, b) => (b.score - a.score) || a.tag.localeCompare(b.tag))
    .slice(0, Math.max(0, options.maxCategories ?? KID_CHOICE_MAX_CATEGORIES));
}

/**
 * "X von Y Aktivitäten erreichen dein Kind" — the honest number the parent sees
 * next to a category. `reach` counts what the child can actually tap today
 * (released, not blocked, category visible, inside the cap); `total` counts
 * every activity carrying the tag.
 */
export function countChoiceReach(
  concepts: ChildChoiceConcept[],
  stats: ChildChoiceStat[],
  options: {
    hiddenTags?: readonly string[];
    maxCategories?: number;
    maxActivities?: number;
  } = {},
): Record<string, { reach: number; total: number }> {
  const out: Record<string, { reach: number; total: number }> = {};
  for (const concept of concepts) {
    for (const raw of concept.tags) {
      const tag = raw.trim().toLowerCase();
      if (!tag) continue;
      const entry = out[tag] ?? (out[tag] = { reach: 0, total: 0 });
      entry.total += 1;
    }
  }
  for (const category of buildChoiceCategories(concepts, stats, options)) {
    const entry = out[category.tag] ?? (out[category.tag] = { reach: 0, total: 0 });
    entry.reach = category.activities.length;
  }
  return out;
}


/** Ranking for the PARENT's activity list ("am häufigsten vom Kind gewählt"). */
export function rankByChildChoice<T extends { id: string }>(
  items: T[],
  stats: ChildChoiceStat[],
): Array<T & { childChoiceRank: number | null; chosenCount: number; vetoCount: number }> {
  return items
    .map((item) => {
      const stat = statFor(stats, item.id);
      return {
        ...item,
        chosenCount: stat?.chosenCount ?? 0,
        vetoCount: stat?.vetoCount ?? 0,
        childChoiceRank: null as number | null,
      };
    })
    .sort((a, b) => b.chosenCount - a.chosenCount || a.vetoCount - b.vetoCount)
    .map((item, index) => ({
      ...item,
      childChoiceRank: item.chosenCount > 0 ? index + 1 : null,
    }));
}

/* ------------------------------------------------------------------------ */
/* Veto splice safety — the past is never rewritten.                        */
/* ------------------------------------------------------------------------ */

export type VetoScheduleItem = {
  id: string;
  position: number;
  startTime?: string | null;
  endTime?: string | null;
  estimatedDurationMinutes?: number | null;
};

/**
 * Decide whether the child may veto `itemId` and where the substitute goes.
 *
 * Rules (mirrors `splitDayAtNow`): an item whose end lies at or before "now"
 * belongs to the past and is locked — a veto of it is refused. Otherwise the
 * substitute takes exactly the vetoed item's slot, so every following item
 * simply shifts back by one and nothing before "now" moves.
 */
export function resolveVetoSplice(
  items: VetoScheduleItem[],
  nowMinutes: number,
  itemId: string,
): { allowed: boolean; insertPosition: number } {
  const target = items.find((item) => item.id === itemId);
  if (!target) return { allowed: false, insertPosition: 0 };

  const toMin = (hhmm: string | null | undefined): number | null => {
    if (!hhmm) return null;
    const m = hhmm.slice(0, 5).match(/^(\d{2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const start = toMin(target.startTime);
  const end =
    toMin(target.endTime) ??
    (start != null && typeof target.estimatedDurationMinutes === "number"
      ? start + target.estimatedDurationMinutes
      : null);
  if (end != null && end <= nowMinutes) return { allowed: false, insertPosition: 0 };

  return {
    allowed: true,
    insertPosition: Number.isFinite(target.position) ? Math.max(0, target.position) : 0,
  };
}
