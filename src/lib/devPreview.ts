/**
 * Lovable Editor Preview detection.
 *
 * Returns true ONLY when the app is running inside the Lovable in-editor
 * preview iframe (id-preview--*.lovableproject.com or similar). It is gated
 * behind `import.meta.env.DEV` so that production builds (elija.life,
 * elija.lovable.app, etc.) ALWAYS return false — Vite eliminates the entire
 * branch as dead code.
 *
 * Used by the planner home to auto-seed a demo snapshot so visual
 * development inside the Lovable editor isn't stuck on the gray fallback
 * glyphs (no IndexedDB / no device token in the sandboxed iframe).
 */
export function isLovableEditorPreview(): boolean {
  // Hard guard: stripped from production bundle entirely.
  if (!import.meta.env.DEV) return false;
  if (typeof window === "undefined") return false;

  const hostname = window.location.hostname;
  const isPreviewHost =
    hostname.includes("id-preview--") ||
    hostname.includes("lovableproject.com") ||
    hostname === "localhost" ||
    hostname === "127.0.0.1";

  let isInIframe = false;
  try {
    isInIframe = window.self !== window.top;
  } catch {
    isInIframe = true;
  }

  // Editor preview = preview-style host AND inside an iframe.
  // Plain localhost dev (no iframe) also qualifies so local `bun dev` shows
  // real images too.
  return isPreviewHost && (isInIframe || hostname === "localhost" || hostname === "127.0.0.1");
}
