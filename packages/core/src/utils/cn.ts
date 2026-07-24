/**
 * Portable `cn` helper for the `@elija-os/core` kernel.
 * Identical semantics to the app-side `src/lib/utils.ts` version so UI
 * primitives extracted here render byte-for-byte the same in the host app.
 */
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
