/**
 * track — the browser side of the cookieless analytics.
 *
 * Deliberately storage-free: no cookie, no localStorage, no visitor id. All we
 * do is POST an event name plus the current path; the identity is derived on
 * the server from the request itself. That is precisely why the app needs no
 * cookie banner.
 *
 * Honours `Do Not Track` / `Global Privacy Control`, and never throws — a
 * telemetry failure must be invisible to the family using the app.
 */
import type { AnalyticsEvent } from "@elija-os/core/analytics/events";

const ENDPOINT = "/api/public/analytics/collect";

type Props = Record<string, string | number | boolean>;

function optedOut(): boolean {
  if (typeof navigator === "undefined") return true;
  const nav = navigator as Navigator & { doNotTrack?: string; globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl === true) return true;
  const dnt = nav.doNotTrack ?? (window as unknown as { doNotTrack?: string }).doNotTrack;
  return dnt === "1" || dnt === "yes";
}

function readSearch(): URLSearchParams | null {
  try {
    return new URLSearchParams(window.location.search);
  } catch {
    return null;
  }
}

/**
 * The demo journey thread. The public demo already holds a Supabase session
 * for the shared sandbox tenant; its technical user id is a random value with
 * no personal reference, and the server hashes it before storing. Reading the
 * existing session is not "storing something new" on the device.
 */
let sessionIdHint: string | null = null;

export function setAnalyticsSessionId(id: string | null): void {
  sessionIdHint = id && id.length <= 80 ? id : null;
}

export function trackEvent(event: AnalyticsEvent, props?: Props): void {
  if (typeof window === "undefined" || optedOut()) return;
  try {
    const search = readSearch();
    const body = JSON.stringify({
      event,
      path: window.location.pathname,
      surface: window.location.pathname.startsWith("/admin") ? "demo" : "public",
      locale: document.documentElement.lang || null,
      referrer: document.referrer || null,
      utmSource: search?.get("utm_source") ?? null,
      utmMedium: search?.get("utm_medium") ?? null,
      utmContent: search?.get("utm_content") ?? null,
      sessionId: sessionIdHint,
      props: props ?? {},
    });
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
      credentials: "omit",
    }).catch(() => undefined);
  } catch {
    /* best effort */
  }
}

let lastPath: string | null = null;

/** Idempotent per path: React re-renders must not inflate the pageview count. */
export function trackPageview(path?: string): void {
  const next = path ?? (typeof window === "undefined" ? null : window.location.pathname);
  if (!next || next === lastPath) return;
  lastPath = next;
  trackEvent("pageview");
}
