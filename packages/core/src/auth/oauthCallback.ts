export type OAuthCallbackErrorKind = "exchange" | "denied" | "provider";

export type OAuthCallbackError = {
  kind: OAuthCallbackErrorKind;
  code: string;
};

const OAUTH_ERROR_KEYS = ["error", "error_code", "error_description", "state"] as const;

function callbackParams(url: URL): URLSearchParams {
  const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
  const hashParams = new URLSearchParams(hash);
  return hashParams.has("error") || hashParams.has("error_description")
    ? hashParams
    : url.searchParams;
}

/** Parse a provider callback without exposing its raw description to the UI. */
export function readOAuthCallbackError(href: string | null | undefined): OAuthCallbackError | null {
  if (!href) return null;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  const params = callbackParams(url);
  const error = params.get("error")?.trim() ?? "";
  const description = params.get("error_description")?.trim().toLowerCase() ?? "";
  if (!error && !description) return null;

  if (description.includes("failed to exchange authorization code")) {
    return { kind: "exchange", code: error || "server_error" };
  }
  if (error === "access_denied" || description.includes("access denied")) {
    return { kind: "denied", code: error || "access_denied" };
  }
  return { kind: "provider", code: error || "oauth_error" };
}

/**
 * Remove one-shot OAuth failure details while retaining the intended internal
 * destination and unrelated route state. This prevents reload from replaying
 * a stale error and keeps provider internals out of the visible address bar.
 */
export function cleanOAuthErrorUrl(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (!readOAuthCallbackError(href)) return `${url.pathname}${url.search}${url.hash}`;

  for (const key of OAUTH_ERROR_KEYS) url.searchParams.delete(key);
  const hashParams = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : url.hash);
  for (const key of OAUTH_ERROR_KEYS) hashParams.delete(key);
  const hash = hashParams.toString();
  return `${url.pathname}${url.search}${hash ? `#${hash}` : ""}`;
}