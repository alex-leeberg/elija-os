/**
 * Storage-path safety for the public CMS image passthrough.
 *
 * The passthrough route streams objects out of the PRIVATE `cms` bucket to
 * anonymous crawlers, so the splat it receives must be treated as hostile
 * input: no traversal, no absolute URLs, no reaching into another bucket, no
 * signed-URL query strings.
 */

/** Object-key prefixes the public passthrough is allowed to serve. */
export const PUBLIC_CMS_PREFIXES = [
  "hero/",
  "block/",
  "og/",
  "founder/",
  "gallery/",
  // Feature-card photos: `feature/<feature-slug>/<timestamp>.<ext>`. Kept in
  // their own folder so a feature's earlier pictures stay listable for reuse.
  "feature/",
] as const;

export type CmsMediaPathResult = { ok: true; path: string } | { ok: false; reason: string };

/**
 * Normalize + validate a bucket-relative CMS object key.
 * Returns the cleaned key, or a machine-readable rejection reason.
 */
export function safeCmsMediaPath(input: string | null | undefined): CmsMediaPathResult {
  if (!input) return { ok: false, reason: "empty" };

  let raw: string;
  try {
    raw = decodeURIComponent(input);
  } catch {
    return { ok: false, reason: "encoding" };
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.startsWith("//")) {
    return { ok: false, reason: "absolute" };
  }
  if (raw.includes("\0") || raw.includes("\\")) return { ok: false, reason: "illegal" };
  if (raw.includes("?") || raw.includes("#")) return { ok: false, reason: "illegal" };

  const path = raw.replace(/^\/+/, "");
  if (!path) return { ok: false, reason: "empty" };
  if (path.length > 300) return { ok: false, reason: "length" };

  const segments = path.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return { ok: false, reason: "traversal" };
  }
  if (!/^[A-Za-z0-9/._-]+$/.test(path)) return { ok: false, reason: "charset" };
  if (!PUBLIC_CMS_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return { ok: false, reason: "prefix" };
  }

  return { ok: true, path };
}

/**
 * Stable, non-expiring public URL for a CMS object.
 * Signed URLs expire (7 days), and social crawlers cache the URL they saw —
 * so anything a crawler reads (og:image) must go through the passthrough.
 */
export function cmsMediaPassthroughPath(objectPath: string): string {
  return `/api/public/cms-image/${objectPath.replace(/^\/+/, "")}`;
}

/**
 * Absolute, non-expiring URL for a stored media reference.
 *
 * Pure counterpart of `stableCmsMediaUrl` — kept here (no Supabase imports) so
 * the "never emit a relative og:image" rule is unit-testable. Crawlers ignore
 * relative `og:image` values and there is no request origin during prerender,
 * so an unusable origin falls back to the canonical one.
 */
export function stableMediaUrl(
  ref: string | null | undefined,
  origin: string | null | undefined,
  fallbackOrigin: string,
  isOriginAllowed: (origin: string | null | undefined) => boolean,
): string | null {
  if (!ref) return null;
  if (isAbsoluteMediaRef(ref)) return ref;
  const guard = safeCmsMediaPath(ref);
  if (!guard.ok) return null;
  const base = (isOriginAllowed(origin) ? origin! : fallbackOrigin).replace(/\/+$/, "");
  return `${base}${cmsMediaPassthroughPath(guard.path)}`;
}


/** True when a stored media reference is an external absolute URL. */
export function isAbsoluteMediaRef(ref: string | null | undefined): boolean {
  if (!ref) return false;
  return /^https?:\/\//i.test(ref) || ref.startsWith("data:");
}

/**
 * Recover the bucket-relative object key from a legacy absolute Storage URL.
 *
 * Rows written before a bucket was flipped to private still hold
 * `…/storage/v1/object/public/<bucket>/<key>` URLs. Those 400 once the bucket
 * is private, so reads must re-sign them instead of passing them through.
 * Returns null for anything that is not one of our own Storage object URLs
 * (e.g. a Google profile photo), which stays a legitimate passthrough.
 */
export function storageObjectKeyFromUrl(
  ref: string | null | undefined,
  bucket: string,
): string | null {
  if (!ref || !/^https?:\/\//i.test(ref)) return null;
  let pathname: string;
  try {
    pathname = new URL(ref).pathname;
  } catch {
    return null;
  }
  const match = pathname.match(
    new RegExp(`/storage/v1/object/(?:public|sign|authenticated)/${bucket}/(.+)$`),
  );
  if (!match) return null;
  let key: string;
  try {
    key = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  key = key.replace(/^\/+/, "");
  if (!key || key.split("/").some((s) => s === "" || s === "." || s === "..")) return null;
  return key;
}

/** Object-key prefixes the public SCIENCE image passthrough may serve. */
export const PUBLIC_SCIENCE_PREFIXES = ["cover/", "card/", "derivation/"] as const;

/**
 * Normalize + validate a bucket-relative `science-media` object key.
 *
 * Same hostile-input hardening as `safeCmsMediaPath` (no traversal, no
 * absolute refs, no query strings, strict charset) but scoped to the study
 * artwork prefixes — the bucket holds no family or medical data.
 */
export function safeScienceMediaPath(input: string | null | undefined): CmsMediaPathResult {
  if (!input) return { ok: false, reason: "empty" };

  let raw: string;
  try {
    raw = decodeURIComponent(input);
  } catch {
    return { ok: false, reason: "encoding" };
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.startsWith("//")) {
    return { ok: false, reason: "absolute" };
  }
  if (raw.includes("\0") || raw.includes("\\")) return { ok: false, reason: "illegal" };
  if (raw.includes("?") || raw.includes("#")) return { ok: false, reason: "illegal" };

  const path = raw.replace(/^\/+/, "");
  if (!path) return { ok: false, reason: "empty" };
  if (path.length > 300) return { ok: false, reason: "length" };

  const segments = path.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return { ok: false, reason: "traversal" };
  }
  if (!/^[A-Za-z0-9/._-]+$/.test(path)) return { ok: false, reason: "charset" };
  if (!PUBLIC_SCIENCE_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return { ok: false, reason: "prefix" };
  }

  return { ok: true, path };
}

/** Stable, non-expiring public path for a science-media object. */
export function scienceMediaPassthroughPath(objectPath: string): string {
  return `/api/public/science-image/${objectPath.replace(/^\/+/, "")}`;
}

/**
 * Absolute, crawler-safe URL for a study cover.
 *
 * Signed URLs expire after 7 days and crawlers cache what they saw, so every
 * `og:image` must point at the passthrough on an absolute origin.
 */
export function scienceCoverShareUrl(
  coverImagePath: string | null | undefined,
  origin: string,
): string | null {
  const guard = safeScienceMediaPath(coverImagePath);
  if (!guard.ok) return null;
  return `${origin.replace(/\/+$/, "")}${scienceMediaPassthroughPath(guard.path)}`;
}
