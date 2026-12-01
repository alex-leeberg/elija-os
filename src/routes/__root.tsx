import type { ErrorComponentProps } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, createRootRoute, HeadContent, Scripts, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { I18nextProvider } from "react-i18next";

import { LoginOverlay } from "@/components/auth/LoginOverlay";
import { NotFoundView } from "@/components/shell/NotFoundView";
import { BrandHeadInjector } from "@/components/branding/BrandHeadInjector";
import { Toaster } from "@/components/ui/sonner";
import { rememberAdminRoute } from "@/lib/shell/lastAdminRoute";
import { ChildNameBridge } from "@/lib/child/useChildName";
import { LocaleBridge } from "@/components/i18n/LocaleBridge";
import { LiveStateProvider, useLiveState } from "@/lib/live/LiveStateProvider";
import { AdminSymbolMatrixContext } from "@/lib/symbols/useConceptImageMap";
import i18n, { DEFAULT_LOCALE } from "@/i18n";
import appCss from "../styles.css?url";

function RootErrorComponent({ error: rawError, reset }: ErrorComponentProps) {
  const error = rawError as Error;
  const router = useRouter();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-foreground">Etwas ist schiefgelaufen</h1>
        <p className="mt-2 text-sm text-muted-foreground break-words">
          {String(error?.message ?? error)}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
            Erneut versuchen
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-border px-3 py-1.5 text-sm font-medium"
          >
            Neu laden
          </button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, interactive-widget=resizes-content",
      },
      { title: "Elija OS – Visueller Tagesplaner & Talker" },
      {
        name: "description",
        content: "Elija OS (Open Source / AGPL-3.0) – Visueller Tagesplaner und Bildkarten-Talker.",
      },
      { name: "theme-color", content: "#0A192F" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/elija-logo.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/elija-logo.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  errorComponent: RootErrorComponent,
  notFoundComponent: () => <NotFoundView />,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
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

function useDocumentLanguage() {
  useEffect(() => {
    const apply = () => {
      document.documentElement.lang = i18n.resolvedLanguage ?? DEFAULT_LOCALE;
    };
    apply();
    i18n.on("languageChanged", apply);
    return () => i18n.off("languageChanged", apply);
  }, []);
}

function useRememberAdminRoute() {
  const router = useRouter();
  useEffect(() => {
    function record() {
      const { pathname, searchStr } = router.state.location;
      rememberAdminRoute(`${pathname}${searchStr ?? ""}`);
    }
    record();
    return router.subscribe("onResolved", record);
  }, [router]);
}

function SharedAdminMatrixBridge({ children }: { children: React.ReactNode }) {
  const { liveMatrixAssets } = useLiveState();
  return (
    <AdminSymbolMatrixContext.Provider value={liveMatrixAssets}>
      {children}
    </AdminSymbolMatrixContext.Provider>
  );
}

function RootComponent() {
  const [queryClient] = useState(() => new QueryClient());
  useDocumentLanguage();
  useRememberAdminRoute();

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LiveStateProvider>
          <SharedAdminMatrixBridge>
            <ChildNameBridge>
              <BrandHeadInjector />
              <LocaleBridge />
              <div data-parent-shell className="contents">
                <Outlet />
              </div>
              <LoginOverlay />
              <Toaster />
            </ChildNameBridge>
          </SharedAdminMatrixBridge>
        </LiveStateProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
