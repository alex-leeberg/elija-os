/**
 * imageResolution.ts — founder-only "this artwork is too small" signal.
 *
 * Uploads used to be squashed to 800 px; the new budget is 1600 px. The
 * founder needs to see, per image, whether it still carries the old ceiling so
 * the library can be re-shot piece by piece. Once re-uploaded at the new size
 * the badge disappears on its own — the rule reads the stored dimensions, it
 * never keeps a separate list.
 */

export const SYMBOL_TARGET_DIMENSION = 1600;

export type ResolutionVerdict =
  | { state: "ok"; width: number; height: number }
  | { state: "legacy"; width: number; height: number }
  | { state: "unknown" };

export type AssetDimensionMetadata = Record<string, unknown> | null | undefined;

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** Reads whatever dimensions an asset's metadata carries (upload or backfill). */
export function readAssetDimensions(
  metadata: AssetDimensionMetadata,
): { width: number; height: number } | null {
  if (!metadata) return null;
  const width =
    numeric(metadata["optimized_width"]) ??
    numeric(metadata["width"]) ??
    numeric(metadata["source_width"]);
  const height =
    numeric(metadata["optimized_height"]) ??
    numeric(metadata["height"]) ??
    numeric(metadata["source_height"]);
  if (!width || !height) return null;
  return { width, height };
}

/**
 * `legacy` when the longest edge is below the current target, `unknown` when no
 * dimensions were ever recorded (older AI artwork) — both deserve a badge, but
 * they read differently to the founder.
 */
export function classifyAssetResolution(
  metadata: AssetDimensionMetadata,
  target = SYMBOL_TARGET_DIMENSION,
): ResolutionVerdict {
  const dims = readAssetDimensions(metadata);
  if (!dims) return { state: "unknown" };
  const longest = Math.max(dims.width, dims.height);
  return longest < target
    ? { state: "legacy", ...dims }
    : { state: "ok", ...dims };
}

/** Short badge text, e.g. `800 px` or `? px`. */
export function resolutionBadgeText(verdict: ResolutionVerdict): string | null {
  if (verdict.state === "ok") return null;
  if (verdict.state === "unknown") return "? px";
  return `${Math.max(verdict.width, verdict.height)} px`;
}
