import { createContext, useContext, useMemo } from "react";

/**
 * Wave 2 — single source of truth for `conceptId → image URL`:
 * the live admin symbol matrix (signed URLs straight from Postgres).
 *
 * `<SharedAdminMatrixBridge>` in `src/routes/__root.tsx` populates this
 * context globally from `useLiveState().liveMatrixAssets`, so every
 * surface — admin AND kid — resolves images from the same fresh URLs.
 * Routes that briefly need a different active set (e.g. /admin/symbols
 * preview) can still wrap their subtree with a local provider override.
 */
export type AdminMatrixAssetForIcon = {
  conceptId?: string;
  conceptKey?: string;
  asset?: { signedUrl?: string | null } | null;
};

export const AdminSymbolMatrixContext = createContext<AdminMatrixAssetForIcon[] | null>(null);

/**
 * Resolve `conceptId → image URL` for the whole admin surface. Reads
 * from `AdminSymbolMatrixContext` only — there is no IDB fallback any
 * more (the offline snapshot was retired in Wave 2 / Sync Sunset).
 */
export function useConceptImageMap(): Map<string, string> {
  const adminMatrix = useContext(AdminSymbolMatrixContext);

  return useMemo(() => {
    const result = new Map<string, string>();
    if (!adminMatrix) return result;
    for (const m of adminMatrix) {
      const signed = m.asset?.signedUrl;
      if (!signed) continue;
      if (m.conceptId) result.set(m.conceptId, signed);
      if (m.conceptKey) result.set(m.conceptKey, signed);
    }
    return result;
  }, [adminMatrix]);
}
