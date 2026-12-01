/**
 * Host → surface classification for Elija OS multi-surface routing.
 *
 * One deployment serves three surfaces (Option C, single instance):
 *   - `public` — zero-friction marketing + public demo (elija.life, www)
 *   - `app`    — the real private app (app.elija.life)
 *   - `medo`   — reserved future clinician surface (medo.elija.life)
 *
 * Pure and dependency-free so it can run identically during SSR (from the
 * request `Host` header) and in the browser (`window.location`).
 */

export type Surface = "public" | "app" | "medo";

export const SURFACES: readonly Surface[] = ["public", "app", "medo"] as const;

/** Narrow an arbitrary string to a `Surface`, or `null`. */
export function parseSurface(value: string | null | undefined): Surface | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  return (SURFACES as readonly string[]).includes(v) ? (v as Surface) : null;
}

/** Strip port and lowercase; returns "" for unusable input. */
function normalizeHost(host: string | null | undefined): string {
  if (!host) return "";
  return host.trim().toLowerCase().split(":")[0] ?? "";
}

/**
 * True for hosts where the surface cannot be derived from DNS
 * (local dev, Lovable preview/sandbox URLs). Those honour `?surface=`.
 */
export function isOverridableHost(host: string | null | undefined): boolean {
  const h = normalizeHost(host);
  if (!h) return true;
  if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "[::1]") return true;
  if (h.endsWith(".localhost")) return true;
  if (h.endsWith(".lovable.app") || h.endsWith(".lovableproject.com")) return true;
  return false;
}

/**
 * Classify a host into a surface.
 *
 * Unknown / custom hosts fall back to `app` so the private app never
 * silently degrades into the public demo on a misconfigured domain.
 */
export function surfaceFromHost(host: string | null | undefined): Surface {
  const h = normalizeHost(host);
  if (!h) return "app";

  const first = h.split(".")[0] ?? "";
  if (first === "app") return "app";
  if (first === "medo") return "medo";

  // Apex + www of the marketing domains are public.
  if (h === "elija.life" || h === "www.elija.life") return "public";
  if (h === "elija.lifestyyle.com" || h === "www.elija.lifestyyle.com") return "public";

  return "app";
}

/**
 * Resolve the surface for a request.
 *
 * On overridable hosts (localhost, preview) an explicit `?surface=` wins,
 * which is how we pin a specific surface without DNS. On real hosts the
 * query string is ignored — a query param must never unlock or downgrade
 * a production surface.
 *
 * The default on overridable hosts is `public`: the preview must mirror
 * `elija.life`, so `/` boots the demo instead of the private sign-in mask.
 * `?surface=app` is the explicit escape hatch into the private shell.
 */
export function resolveSurface(input: {
  host: string | null | undefined;
  search?: string | null | undefined;
  searchParam?: string | null | undefined;
}): Surface {
  const { host } = input;
  if (isOverridableHost(host)) {
    const explicit =
      parseSurface(input.searchParam) ?? parseSurface(readSurfaceParam(input.search));
    if (explicit) return explicit;
    return "public";
  }
  return surfaceFromHost(host);
}

/** Extract `surface` from a raw query string (`?surface=public` or `surface=public`). */
export function readSurfaceParam(search: string | null | undefined): string | null {
  if (!search) return null;
  const raw = search.startsWith("?") ? search.slice(1) : search;
  for (const pair of raw.split("&")) {
    const [key, value] = pair.split("=");
    if (key === "surface") return decodeURIComponent(value ?? "");
  }
  return null;
}

/** `medo` is reserved; until it ships it renders the app shell. */
export function effectiveShell(surface: Surface): "public" | "app" {
  return surface === "public" ? "public" : "app";
}
