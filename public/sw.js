// ElijaOS service worker — Phase 5 (Sync Sunset) minimal worker.
//
// All app-shell + planner caching has been deleted. The PWA used to ship a
// stale-while-revalidate cache for the root document, manifest, and icons
// (CACHE_NAME = "elijaos-shell-v5") plus a cache-first path for those shell
// assets. That cache was the root cause of the "had to delete the app and
// reinstall to see today's plan" class of bugs: stale UI chunks were served
// from CacheStorage long after a deploy. With the Universal Kid Mode pivot
// the kid view ALWAYS streams live data from Supabase via LiveStateProvider
// — there is no offline planner queue to rehydrate any more, so an offline
// shell cache only serves stale code.
//
// What this SW does now:
//   - install / activate: nuke EVERY legacy CacheStorage entry left by older
//     SW versions, then claim clients so the purge takes effect immediately.
//   - fetch: NO listener. Every request flows straight to the network exactly
//     as it would without a service worker.
//   - push / notificationclick: kept verbatim. Web Push (Tagesimpuls + SRE
//     nudges) is the only behavior we still need a SW for; iOS will not
//     deliver pushes to a PWA without an installed service worker.
//
// Cache name bumped to v6 to force every previously-installed v5-or-older
// client to reactivate this version and run the purge on next visit.
const CACHE_NAME = "elijaos-shell-v6-network-only";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop every CacheStorage entry — including this one. We do NOT cache
      // anything any more; the entry exists purely as a version marker so
      // the activate handler is guaranteed to run on devices stuck on the
      // old shell.
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        /* best effort */
      }
      await self.clients.claim();
    })(),
  );
});

// NOTE: No `fetch` handler. Without one the browser passes every request
// straight to the network — exactly what we want now that planner data is
// streamed live from Supabase. Re-adding a fetch handler here will resurrect
// the stale-cache class of bugs the Phase 5 purge exists to kill.

// ---------------------------------------------------------------------------
// Web Push — Tagesimpuls / SRE alerts.
//
// We intentionally send *payload-less* pushes (see src/server/webPush.server.ts
// for the rationale around iOS + AES128GCM). The event therefore arrives with
// `event.data === null` and we render a fixed, friendly notification that
// always taps back into the chat. The body string is duplicated here (not
// imported) because service workers don't share modules with the React app.
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let title = null;
  let body = null;
  let url = "/admin";
  if (event.data) {
    try {
      const payload = event.data.json();
      if (typeof payload?.title === "string") title = payload.title;
      if (typeof payload?.body === "string") body = payload.body;
      if (typeof payload?.url === "string") url = payload.url;
    } catch {
      // payload-less or non-JSON → keep defaults
    }
  }
  // Language = the app's chosen language (written by the page into the
  // "elija-prefs" cache); German when unknown — never the browser language.
  const show = async () => {
    let lang = "de";
    try {
      const res = await (await caches.open("elija-prefs")).match("/__elija-locale");
      if (res) lang = (await res.text()).slice(0, 2) === "en" ? "en" : "de";
    } catch {
      /* keep German */
    }
    const t = lang === "en"
      ? { title: "Elija OS", body: "Daily check-in: how was today?" }
      : { title: "Elija OS", body: "Tagesimpuls: Wie war der Tag heute?" };
    return self.registration.showNotification(title ?? t.title, {
      body: body ?? t.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "elija-daily-reminder",
      renotify: true,
      data: { url },
    });
  };
  event.waitUntil(show());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/admin";
  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of allClients) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) {
            try { await client.navigate(url); } catch { /* cross-origin etc. */ }
          }
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(url);
    })(),
  );
});

// Touch the marker so dev tools show the right version label.
void CACHE_NAME;
