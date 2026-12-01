/** Provenance is a snapshot, never an execution relationship or update link. */
export type RoutineOrigin = { name: string; symbol: string; color: string; instanceId: string };
export function readRoutineOrigin(metadata: Record<string, unknown> | null | undefined): RoutineOrigin | null {
  const value = metadata?.routine_origin;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.name !== "string" || typeof row.instance_id !== "string") return null;
  return { name: row.name, instanceId: row.instance_id, symbol: typeof row.symbol === "string" ? row.symbol : "Layers", color: typeof row.color === "string" ? row.color : "blue" };
}