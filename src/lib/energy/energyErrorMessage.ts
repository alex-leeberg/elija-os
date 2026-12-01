/**
 * energyErrorMessage — turns a failed energy write into a sentence a parent can
 * act on.
 *
 * The account drawer used to print the raw thrown message ("energy-start-no-
 * session"), which reads like a crash. Known causes get a real sentence; unknown
 * ones keep their original text as a second line so nothing is hidden.
 */
export type EnergyErrorReason =
  | "noSession"
  | "noDay"
  | "demoLocked"
  | "offline"
  | "unknown";

export function energyErrorReason(error: unknown): EnergyErrorReason {
  const raw = (error instanceof Error ? error.message : String(error ?? "")).toLowerCase();
  if (!raw) return "unknown";
  if (raw.includes("no-session") || raw.includes("unauthorized") || raw.includes("401")) {
    return "noSession";
  }
  if (raw.includes("no-day") || raw.includes("not found") || raw.includes("no planned day")) {
    return "noDay";
  }
  if (raw.includes("sandbox") || raw.includes("demo")) return "demoLocked";
  if (raw.includes("failed to fetch") || raw.includes("network") || raw.includes("offline")) {
    return "offline";
  }
  return "unknown";
}

/** Raw detail worth showing under the sentence (only when it adds anything). */
export function energyErrorDetail(error: unknown): string | null {
  if (energyErrorReason(error) !== "unknown") return null;
  const raw = error instanceof Error ? error.message : String(error ?? "");
  return raw.trim() ? raw.trim() : null;
}
