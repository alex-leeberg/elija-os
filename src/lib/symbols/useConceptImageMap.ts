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
 *
 * When the theme has no picture, `fallbackSignedUrl` (another theme, same
 * ranking as Kid View: own private → Klar)
 * is shown instead — display only, the theme matrix still reports the gap.
 */
export type AdminMatrixAssetForIcon = {
  conceptId?: string;
  conceptKey?: string;
  asset?: { signedUrl?: string | null; storagePath?: string | null } | null;
  fallbackSignedUrl?: string | null;
  fallbackStoragePath?: string | null;
};

export const AdminSymbolMatrixContext = createContext<AdminMatrixAssetForIcon[] | null>(null);

export function useConceptImageMap(): Map<string, string> {
  const adminMatrix = useContext(AdminSymbolMatrixContext);

  return useMemo(() => {
    const result = new Map<string, string>();
    if (!adminMatrix) return result;
    for (const m of adminMatrix) {
      const signed = m.asset?.signedUrl ?? m.fallbackSignedUrl;
      if (!signed) continue;
      if (m.conceptId) result.set(m.conceptId, signed);
      if (m.conceptKey) result.set(m.conceptKey, signed);
    }
    return result;
  }, [adminMatrix]);
}

/**
 * `conceptId → storage path`. Same source, but the raw object key instead of
 * the 256 px thumbnail URL — surfaces that paint an image large (the kid view's
 * active card, the lightbox) use it to mint a sharp copy on demand via
 * `useSymbolImageVariant`.
 */
export function useConceptStoragePathMap(): Map<string, string> {
  const adminMatrix = useContext(AdminSymbolMatrixContext);

  return useMemo(() => {
    const result = new Map<string, string>();
    if (!adminMatrix) return result;
    for (const m of adminMatrix) {
      const path = m.asset?.storagePath ?? m.fallbackStoragePath;
      if (!path) continue;
      if (m.conceptId) result.set(m.conceptId, path);
      if (m.conceptKey) result.set(m.conceptKey, path);
    }
    return result;
  }, [adminMatrix]);
}
