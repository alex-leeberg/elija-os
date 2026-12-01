/**
 * Which bear sentence is audibly playing right now, and which card it talks
 * about (CSS selector). Every bear speech path (planner lines, promise lines)
 * publishes here so the Kid View spotlight shows the bear for all of them.
 * Presentation only.
 */
import { useSyncExternalStore } from "react";

export type BearSpotlightLine = { text: string; target: string | null; id: number };
let current: BearSpotlightLine | null = null;
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function startBearLine(text: string, target: string | null = null): number {
  seq += 1;
  current = { text, target, id: seq };
  emit();
  return seq;
}
export function endBearLine(id: number) {
  if (current?.id !== id) return;
  current = null;
  emit();
}
export function useBearSpotlightLine(): BearSpotlightLine | null {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => current,
    () => null,
  );
}
