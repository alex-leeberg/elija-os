import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRoute, HeadContent, Scripts, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";

import { BrandHeadInjector } from "@/components/branding/BrandHeadInjector";
import { LiveStateProvider, useLiveState } from "@/lib/live/LiveStateProvider";
import { AdminSymbolMatrixContext } from "@/lib/symbols/useConceptImageMap";
import i18n from "@/i18n";
import appCss from "../styles.css?url";


function RootErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    // Stale-bundle hydration mismatches surface as React dispatcher errors
    // (`resolveDispatcher().use` is null). Re-fetch the latest bundle once
    // before showing the fallback so the user gets a self-heal on first try.
    const msg = String(error?.message ?? error);
    if (
      typeof window !== "undefined" &&
      (msg.includes("resolveDispatcher") || msg.includes("dispatcher.use") || msg.includes("Failed to fetch dynamically imported module"))
    ) {
      const key = "__elija_dispatcher_reload";
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    }
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-foreground">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground break-words">{String(error?.message ?? error)}</p>
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted"
          >
            Reload
          </button>
        </div>
      </div>
    </div>
  );
}

function NotFoundComponent() {
  const { t } = useTranslation(["nav", "common"]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("nav:notFoundTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("nav:notFoundBody")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("nav:goHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Elija OS" },
      { name: "description", content: "A calm, offline-first external brain for Elija." },
      { name: "author", content: "Elija OS" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Elija OS" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "theme-color", content: "#0d254d" },
      { property: "og:title", content: "Elija OS" },
      { property: "og:description", content: "A calm, offline-first external brain for Elija." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "Elija OS" },
      { name: "twitter:description", content: "A calm, offline-first external brain for Elija." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/Ta0sCbwasAf7GSBbVfKm17rjwOn1/social-images/social-1777556367197-elijaOS_favicon_02.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/Ta0sCbwasAf7GSBbVfKm17rjwOn1/social-images/social-1777556367197-elijaOS_favicon_02.webp" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      // NOTE: rel="manifest" is intentionally NOT set at the root route.
      // iOS Safari reads the first <link rel="manifest"> from the SSR HTML
      // and ignores client-side DOM mutations, so each top-level route
      // owns its own manifest link (see src/routes/index.tsx for the
      // public manifest and src/routes/admin.tsx for the admin manifest).
      { rel: "icon", href: "/elija-logo.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/elija-logo.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  errorComponent: RootErrorComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const [queryClient] = useState(() => new QueryClient());
  usePreviewSafeServiceWorker();
  useViteStalePreloadGuard();
  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LiveStateProvider>
          <SharedAdminMatrixBridge>
            <BrandHeadInjector />
            <Outlet />
          </SharedAdminMatrixBridge>
        </LiveStateProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}


function useViteStalePreloadGuard() {
  useEffect(() => {
    // After a new deploy, the old bundle may try to fetch chunks that no
    // longer exist (vite emits `vite:preloadError`). One silent reload picks
    // up the fresh manifest and prevents the dispatcher.use null crash.
    function onPreloadError() {
      const key = "__elija_preload_reload";
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);
}

function usePreviewSafeServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const hostname = window.location.hostname;
    const isPreviewHost =
      hostname.includes("id-preview--") ||
      hostname.includes("lovableproject.com") ||
      hostname.includes("localhost") ||
      hostname.includes("127.0.0.1");
    const isInIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    if (isPreviewHost || isInIframe) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((registration) => registration.unregister()))
        .catch(() => undefined);
      // Belt-and-braces: nuke any CacheStorage left behind by a stale SW
      // (iOS webview hangs on to these even after unregister).
      if (typeof caches !== "undefined") {
        void caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => undefined);
      }
      return;
    }

    // Production (elija.lovable.app + custom domains): keep the SW registered
    // for Web Push, but trigger a one-shot CacheStorage purge after the
    // modern-main resync so devices on the old v4 shell drop their stale UI
    // chunks on next load. Guard with localStorage so this only runs once.
    if (typeof window !== "undefined" && typeof caches !== "undefined") {
      const PURGE_KEY = "__elija_cache_purge_v5";
      if (!localStorage.getItem(PURGE_KEY)) {
        void caches
          .keys()
          .then((keys) => Promise.all(keys.filter((k) => k !== "elijaos-shell-v5").map((k) => caches.delete(k))))
          .then(() => localStorage.setItem(PURGE_KEY, String(Date.now())))
          .catch(() => undefined);
      }
    }
    void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
}

/** Bridge: pipes LiveStateProvider's liveMatrixAssets into the global
 *  AdminSymbolMatrixContext so every concept image (admin AND kid face)
 *  resolves from the same fresh signed URLs. Inert when no admin session. */
function SharedAdminMatrixBridge({ children }: { children: React.ReactNode }) {
  const { liveMatrixAssets } = useLiveState();
  return (
    <AdminSymbolMatrixContext.Provider value={liveMatrixAssets}>
      {children}
    </AdminSymbolMatrixContext.Provider>
  );
}
