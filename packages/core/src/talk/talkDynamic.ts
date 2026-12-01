/**
 * talkDynamic — the three areas whose tiles come from the family's own world:
 * food (nutrition tags), people (caregivers) and topic (special interests).
 *
 * The AAC rule still holds: a place never moves. So the order is DERIVED, never
 * shuffled — same input, same order, forever — and it is capped at eight tiles,
 * exactly like every other level. What the child sees today is in the same spot
 * tomorrow unless a parent changes the underlying list.
 */
/** No cap: every shown tile appears; the child scrolls. */
export const TALK_DYNAMIC_MAX = Number.POSITIVE_INFINITY;

export type TalkDynamicTile = {
  /** Stable key, used for the curated picture and for logging. */
  key: string;
  label: string;
};

export type NutritionTagRow = {
  tag_key: string;
  label: string | null;
  category: string | null;
  is_active?: boolean | null;
  is_deleted?: boolean | null;
};

export type CaregiverRow = {
  user_id?: string | null;
  display_name: string | null;
  relationship_to_child?: string | null;
  escalation_priority?: number | null;
  is_active?: boolean | null;
  is_deleted?: boolean | null;
};

export type SpecialInterestRow = {
  tag: string | null;
  /** Stable short name of this theme; survives a rename of `tag`. */
  slug?: string | null;
  intensity?: number | null;
  started_at?: string | null;
  faded_at?: string | null;
  is_deleted?: boolean | null;
};

function clean(value: string | null | undefined): string {
  return (value ?? "").trim();
}

/**
 * A place key must be machine-safe forever: lowercase letters, digits, dash.
 * A theme called "Physics & Gravity (falling objects)" or a person called
 * "Tante Anna" would otherwise produce a key the board rejects, and with it
 * every picture, sentence, voice, energy and order setting for that tile.
 */
export function talkSlugify(value: string | null | undefined): string {
  const folded = clean(value)
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "s")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return folded
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}


function cap(tiles: TalkDynamicTile[], limit: number): TalkDynamicTile[] {
  const seen = new Set<string>();
  const out: TalkDynamicTile[] = [];
  for (const tile of tiles) {
    if (!tile.key || !tile.label || seen.has(tile.key)) continue;
    seen.add(tile.key);
    out.push(tile);
    if (out.length === limit) break;
  }
  return out;
}

/**
 * Food: grouped by category, alphabetical inside it — a stable shelf.
 * `limit` is only raised when the family's own hide/order preferences are
 * applied afterwards; the child still never sees more than eight tiles.
 */
export function selectFoodTiles(
  rows: readonly NutritionTagRow[],
  limit: number = TALK_DYNAMIC_MAX,
): TalkDynamicTile[] {
  const usable = rows
    .filter((row) => row.is_deleted !== true && row.is_active !== false)
    .map((row) => ({
      key: clean(row.tag_key),
      label: clean(row.label) || clean(row.tag_key),
      category: clean(row.category),
    }))
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category)
        || a.label.localeCompare(b.label)
        || a.key.localeCompare(b.key),
    );
  return cap(usable.map(({ key, label }) => ({ key, label })), limit);
}

/** People: the closest adults first (lowest escalation priority wins). */
export function selectPeopleTiles(
  rows: readonly CaregiverRow[],
  limit: number = TALK_DYNAMIC_MAX,
): TalkDynamicTile[] {
  const usable = rows
    .filter((row) => row.is_deleted !== true && row.is_active !== false && clean(row.display_name))
    .map((row) => ({
      key: clean(row.user_id) || talkSlugify(row.display_name),
      label: clean(row.display_name),
      priority: typeof row.escalation_priority === "number" ? row.escalation_priority : 100,
    }))
    .sort((a, b) => a.priority - b.priority || a.label.localeCompare(b.label));
  return cap(usable.map(({ key, label }) => ({ key, label })), limit);
}

/**
 * Topic: only interests that are still burning, strongest first.
 *
 * The key is the stored slug — the theme may be renamed without losing its
 * picture, sentence, voice, energy setting or position. Strength only decides
 * the STARTING order; the family's own arrows win over it later.
 */
export function selectTopicTiles(
  rows: readonly SpecialInterestRow[],
  limit: number = TALK_DYNAMIC_MAX,
): TalkDynamicTile[] {
  const usable = rows
    .filter((row) => row.is_deleted !== true && !row.faded_at && clean(row.tag))
    .map((row) => ({
      key: clean(row.slug) || talkSlugify(row.tag),
      label: clean(row.tag),
      intensity: typeof row.intensity === "number" ? row.intensity : 0,
      startedAt: clean(row.started_at),
    }))
    .sort(
      (a, b) =>
        b.intensity - a.intensity
        || a.startedAt.localeCompare(b.startedAt)
        || a.label.localeCompare(b.label),
    );
  return cap(usable.map(({ key, label }) => ({ key, label })), limit);
}

/**
 * The sentence a family-fed tile says out of the box.
 *
 * A theme is something the child wants to TALK ABOUT, not something it wants to
 * have — "Ich möchte über Murmelbahnen sprechen." Food and people keep the
 * plain wish. Every family may overwrite the sentence per tile.
 */
export function talkDynamicSentence(
  area: "food" | "people" | "topic",
  label: string | null | undefined,
  locale: "de" | "en",
): string {
  const name = clean(label).replace(/[.!?]+$/g, "").trim();
  if (!name) return "";
  if (area === "topic") {
    return locale === "en" ? `I want to talk about ${name}.` : `Ich möchte über ${name} sprechen.`;
  }
  return locale === "en" ? `I want ${name}.` : `Ich möchte ${name}.`;
}



/** Stable picture/slot key for a dynamic tile, e.g. `talk.food.apple`. */
export function talkDynamicSlotKey(area: "food" | "people" | "topic", key: string): string {
  return `talk.${area}.${key}`;
}

/** The area and key behind such a place key, or `null` when it is none. */
export function parseTalkDynamicSlotKey(
  slotKey: string,
): { area: "food" | "people" | "topic"; key: string } | null {
  const match = /^talk\.(food|people|topic)\.(.+)$/.exec(slotKey);
  if (!match) return null;
  return { area: match[1] as "food" | "people" | "topic", key: match[2] as string };
}


/**
 * The sentence a family-fed place really says — used by the talker AND by the
 * recording/voice-status list, so a recording can never carry a different
 * sentence than the child speaks.
 */
export function resolveTalkDynamicSentence(
  wordings: ReadonlyMap<string, string>,
  slotKey: string,
  label: string | null | undefined,
  locale: "de" | "en",
): string {
  const own = clean(wordings.get(slotKey) ?? "");
  if (own) return own;
  const parsed = parseTalkDynamicSlotKey(slotKey);
  if (!parsed) return "";
  return talkDynamicSentence(parsed.area, label, locale);
}
