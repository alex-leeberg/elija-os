/**
 * scrollPrediction — which plan row currently drives the Energy prediction.
 *
 * Contract (do not weaken without an explicit product request):
 *  - The driving row is the LAST row whose top edge has already reached the
 *    bottom edge of the sticky toolbox. That way the bar reacts exactly when a
 *    card touches the toolbox, not after it has scrolled out of sight.
 *  - Completed rows drive the prediction as well: in the Live tab the top of
 *    the list is done work, and the account must still follow the scroll.
 *
 * Keep this file React-free and dependency-free.
 */

export type PredictionPhase = "earlier" | "now" | "forecast";
export type PredictionRow = { id: string; top: number; phase?: PredictionPhase };
export type PredictionItem = { id: string; charge: number; label?: string | null };

/** Picks the row driving the prediction, or null when none reached the line. */
export function pickPredictionRowId(
  rows: ReadonlyArray<PredictionRow>,
  boundaryY: number,
): string | null {
  let candidate: string | null = null;
  for (const row of rows) {
    if (row.top <= boundaryY) candidate = row.id;
    else break;
  }
  return candidate;
}

/** Phase carried by the same row that drives the scroll prediction. */
export function predictionPhaseForRows(
  rows: ReadonlyArray<PredictionRow>,
  boundaryY: number,
): PredictionPhase {
  const rowId = pickPredictionRowId(rows, boundaryY);
  return rows.find((row) => row.id === rowId)?.phase ?? "now";
}

/** Projected charge for the driving row, falling back to the end of day. */
export function forecastForRow(
  items: ReadonlyArray<PredictionItem>,
  rowId: string | null,
  endCharge: number,
): number {
  if (!rowId) return endCharge;
  const item = items.find((entry) => entry.id === rowId);
  return item ? item.charge : endCharge;
}

export function labelForRow(
  items: ReadonlyArray<PredictionItem>,
  rowId: string | null,
): string | null {
  if (!rowId) return null;
  return items.find((entry) => entry.id === rowId)?.label ?? null;
}

/**
 * Docked Now: when the Live toolbox sits flush on the Now box, the bar must
 * read "Now" for the Now row — the row above (history) may still technically
 * touch the line, but the parent is looking at Now.
 */
export function resolveDockedPrediction(
  base: { rowId: string | null; phase: PredictionPhase },
  dockedNowRowId: string | null,
): { rowId: string | null; phase: PredictionPhase } {
  return dockedNowRowId ? { rowId: dockedNowRowId, phase: "now" } : base;
}
