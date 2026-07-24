/**
 * Dev/preview-only environment guard.
 *
 * Returns true when running in:
 *   - Vite dev mode (`import.meta.env.DEV === true`)
 *   - Lovable preview hosts: `*.lovableproject.com` and `id-preview--*`
 *   - localhost / 127.0.0.1
 *
 * The Lovable preview iframe is served as a production-style build, so
 * `import.meta.env.DEV` is false there. We additionally allow well-known
 * preview hosts so QA/E2E helpers (time-warp, PIN bypass) work in the
 * sandbox. Real production hosts (elija.life, elija.lovable.app) are
 * NOT matched, so end users never see dev affordances.
 */
export function isDevOrPreviewEnv(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h.endsWith(".lovableproject.com") ||
    h.includes("id-preview--")
  );
}
