/**
 * Pure type shapes + non-IDB constants extracted from the (deleted)
 * IndexedDB engine.
 *
 * Wave 2 (Sync Sunset finalize): every surviving caller imports its
 * planner / symbol / night-mode shapes from here. There is no runtime
 * IDB or `window` dependency anywhere in this file — it is safe to
 * import from server code, route loaders, components, and tests alike.
 */
import type { DaySegment } from "@/lib/planner/daySegments";
import type { ChildChoiceMode } from "@elija-os/core/kid/childChoiceMode";
import type { RoutineOrigin } from "@elija-os/core/planner/routineOrigin";

export type PlannerQueueItem = {
  id: string;
  conceptId: string;
  label: string;
  symbol: string;
  status: "active" | "next" | "later" | "completed";
  position: number;
  daySegment?: DaySegment;
  startTime?: string;
  endTime?: string;
  minDurationSeconds?: number;
  updatedAt: string;
  /** History row captured an older activity version than exists now. */
  isOlderVersion?: boolean;
  /** AI Routing Brain rationale (set only on AI-generated draft items). */
  aiRationale?: string;
  /**
   * Live plan = protocol. When the child refused this card, the row survives
   * read-only with the veto timestamp; it books ZERO energy and consumes no
   * time in the waterfall.
   */
  vetoedAt?: string | null;
  /** ISO time the card was ticked off (protocol view uses it for ordering). */
  completedAt?: string | null;
  /** Phase 5.3 — parent lock; when true the kid UI must NOT allow completion. */
  isLocked?: boolean;
  /** Provenance of this item: AI fillers wear the Elija logo; touching one flips to manual+lock. */
  source?: "ai" | "template" | "manual" | "calendar";
  /** Stable id of the underlying planned_day_items row (when present). */
  plannedDayItemId?: string;
  /** Phase 2 — Estimated minutes used by the time-waterfall engine. */
  estimatedDurationMinutes?: number;
  /** Phase 2 — When true, startTime acts as a hard anchor (rendered bold/black). */
  startTimeIsFixed?: boolean;
  /** Phase 3 — Parent routine row id (when this item is a child of a routine). */
  parentItemId?: string | null;
  /** Phase 3 — True when this row is a routine container (groups children). */
  isRoutine?: boolean;
  /** Saved master backing this routine instance; enables the shared full editor. */
  savedRoutineId?: string | null;
  /** Phase 3 — Pastel color key: blue | pink | mint | peach | lavender. */
  routineColor?: string | null;
  /** A source mark only: independent activity, never grouped by this value. */
  routineOrigin?: RoutineOrigin | null;
  /** Phase 7.3 — When set, this item was injected as a Special-Interest bridge before the referenced planned_day_items.id. */
  interestBridgeFor?: string | null;
  /** Phase 7.3 — The interest tag that triggered the bridge (e.g. "trains"). */
  interestTag?: string | null;
  /** Bedtime card carried into the morning: the evening it belongs to. */
  noteDayKey?: string | null;
  /** Phase 1 (routine card) — populated client-side by shapeQueueForKidView
   * when family setting kid_view_routine_display='card'. Up to 6 children. */
  routineChildren?: Array<{ conceptId: string; label: string; symbol: string }>;
  /**
   * Epic 2 — Per-concept pastel color (admin/parent UI ONLY). Stripped
   * by `shapeQueueForKidView` so the Kid View never sees it.
   */
  conceptColor?: string | null;
  /** How the permanent Pause control may change this activity. */
  childChoiceMode?: ChildChoiceMode;
};

export type ActiveSymbol = {
  id: string;
  conceptId: string;
  label: string;
  glyph: string;
  imagePath?: string;
  /**
   * Wave 2 — these two fields used to be hydrated by the IDB blob cache.
   * The cache is gone; the fields remain optional purely so legacy code
   * paths (and server-side fixtures) keep compiling. New code MUST
   * resolve concept images via `useLiveState().liveMatrixAssets` →
   * `asset.signedUrl`, NOT via `imageBlob` / `imageDataUrl`.
   */
  imageBlob?: Blob;
  imageDataUrl?: string;
  storagePath?: string;
  assetUpdatedAt?: string;
  assetCacheVersion?: string;
  assetMimeType?: string;
  audioPath?: string;
  /**
   * Same-origin proxy URL (e.g. `/api/symbol-asset/<storagePath>`). Used as
   * the primary <img src> fallback when no signed URL is available.
   * See `src/routes/api/symbol-asset.$.ts`.
   */
  proxyUrl?: string;
  updatedAt: string;
};

export type SafeSpaceFallback = {
  id: "safe-space";
  label: string;
  glyph: string;
  updatedAt: string;
};

export type RoutineTemplate = {
  id: string;
  label: string;
  items: Array<{
    conceptId: string;
    label: string;
    symbol: string;
    daySegment?: DaySegment;
    startTime?: string;
    endTime?: string;
    minDurationSeconds?: number;
  }>;
  updatedAt: string;
};

export type NightModeSettings = {
  id: "night-mode";
  enabled: boolean;
  enabledType: "amber-lava" | "sand-pendulum";
  wakeUpTime: string;
  updatedAt: string;
};

export type KidViewRoutineDisplay = "unpack" | "card";

export type ElijaOfflineSnapshot = {
  plannerQueueToday: PlannerQueueItem[];
  activeSymbols: ActiveSymbol[];
  routineTemplates: RoutineTemplate[];
  nightModeSettings: NightModeSettings;
  safeSpaceFallback: SafeSpaceFallback;
};

/* -------------------------------------------------------------------- */
/* Constants                                                            */
/* -------------------------------------------------------------------- */

export const SYMBOL_ASSET_CACHE_VERSION = "symbol-512-v1";

export const DEFAULT_SAFE_SPACE_FALLBACK: SafeSpaceFallback = {
  id: "safe-space",
  label: "Pause",
  glyph: "⌂",
  updatedAt: "1970-01-01T00:00:00.000Z",
};

export const DEFAULT_NIGHT_MODE_SETTINGS: NightModeSettings = {
  id: "night-mode",
  enabled: false,
  enabledType: "amber-lava",
  wakeUpTime: "06:30",
  updatedAt: "1970-01-01T00:00:00.000Z",
};

/**
 * Glyph-only metadata kept for legacy concept_keys so the server can pick a
 * sensible Unicode fallback when a concept has no asset in the active symbol
 * set yet.
 */
export const LEGACY_CONCEPT_GLYPHS: ActiveSymbol[] = [
  {
    id: "symbol-garden",
    conceptId: "garden",
    label: "Garten",
    glyph: "✿",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-bouncy-castle",
    conceptId: "bouncy-castle",
    label: "Hüpfburg",
    glyph: "▵",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-marble-run",
    conceptId: "marble-run",
    label: "Kugelbahn",
    glyph: "●",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-wash-hands",
    conceptId: "wash-hands",
    label: "Hände waschen",
    glyph: "◌",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-bathroom",
    conceptId: "bathroom",
    label: "Badezimmer",
    glyph: "□",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-sleep",
    conceptId: "sleep",
    label: "Bett / Schlafen",
    glyph: "☾",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-car-ride",
    conceptId: "car-ride",
    label: "Auto fahren",
    glyph: "▱",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-food",
    conceptId: "food",
    label: "Essen",
    glyph: "◍",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-drink",
    conceptId: "drink",
    label: "Trinken",
    glyph: "▽",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-brush-teeth",
    conceptId: "brush-teeth",
    label: "Zähne putzen",
    glyph: "∥",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
  {
    id: "symbol-rest",
    conceptId: "safe-space",
    label: "Pause",
    glyph: "⌂",
    updatedAt: "1970-01-01T00:00:00.000Z",
  },
];

/**
 * Default offline snapshot. Cloud-first: contains NO planner queue items,
 * NO routine templates, and NO active symbols — those come from the cloud.
 * Only true device config (night-mode + safe-space fallback) is seeded.
 */
export const DEFAULT_OFFLINE_SNAPSHOT: ElijaOfflineSnapshot = {
  plannerQueueToday: [],
  activeSymbols: [],
  routineTemplates: [],
  nightModeSettings: DEFAULT_NIGHT_MODE_SETTINGS,
  safeSpaceFallback: DEFAULT_SAFE_SPACE_FALLBACK,
};
