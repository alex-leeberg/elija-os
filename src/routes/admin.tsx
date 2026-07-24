import { useEffect, useRef } from "react";
import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Brain, Settings as SettingsIcon } from "lucide-react";

import { AdminAuthGate } from "@/components/auth/AdminAuthGate";
import { BearSaysListener } from "@/components/admin/BearSaysListener";
import { BiologicalSexNudgeBanner } from "@/components/admin/BiologicalSexNudgeBanner";
import { ChatDrawer } from "@/components/chat/ChatDrawer";
import { ChatFab } from "@/components/chat/ChatFab";
import { MedicalDocumentDrawerProvider } from "@/components/admin/medical/MedicalDocumentDrawerProvider";
import { FishBalanceBadge } from "@/components/wallet/FishBalanceBadge";
import { HibernationDrawerProvider } from "@/components/wallet/HibernationDrawerProvider";

import { useBrandLogo } from "@/lib/branding/useBrandLogo";
import { useChatDrawer } from "@/lib/chat/useChatDrawer";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "ElijaOS Admin" },
      {
        name: "description",
        content: "Parent control center for ElijaOS routines, symbols, logs, and safety settings.",
      },
      { property: "og:title", content: "ElijaOS Admin" },
      {
        property: "og:description",
        content: "Parent control center for ElijaOS routines, symbols, logs, and safety settings.",
      },
    ],
    links: [
      // Override the root manifest so iOS Safari (which reads the manifest
      // from the SSR HTML and ignores client-side DOM mutations) picks up
      // the admin start_url when the user adds the dashboard to the Home
      // Screen from any /admin route.
      { rel: "manifest", href: "/manifest-admin.json" },
    ],
  }),
  component: AdminShell,
});

/**
 * Phase 6.1 — primary nav consolidated to 4 pillars (Live, Plan, History,
 * Settings). The `Plan` pillar groups the Queue, Symbols, and Templates
 * editors under a contextual sub-nav that only renders when the user is
 * inside any of those routes.
 */
const primaryPillars = [
  { to: "/admin/live", labelKey: "live", icon: null, match: ["/admin/live"] },
  {
    to: "/admin/queue",
    labelKey: "plan",
    icon: null,
    match: ["/admin/queue", "/admin/symbols", "/admin/templates"],
  },
  {
    to: "/admin/timeline",
    labelKey: "brain",
    icon: Brain,
    iconOnly: true,
    match: ["/admin/timeline", "/admin/history"],
  },
  {
    to: "/admin/settings",
    labelKey: "settings",
    icon: SettingsIcon,
    iconOnly: true,
    match: ["/admin/settings", "/admin/logbook", "/admin/nutrition", "/admin/documents"],
  },
] as const;

const planSubNav = [
  { to: "/admin/queue", labelKey: "queue" },
  { to: "/admin/symbols", labelKey: "symbols" },
  { to: "/admin/templates", labelKey: "templates" },
] as const;

function pathMatchesAny(pathname: string, prefixes: readonly string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function AdminShell() {
  const { pathname } = useLocation();
  const { t } = useTranslation(["nav"]);
  const isLive = pathname.startsWith("/admin/live");
  const showPlanSubNav = pathMatchesAny(pathname, planSubNav.map((l) => l.to));
  const logoUrl = useBrandLogo();
  const setUnread = useChatDrawer((s) => s.setUnread);
  const chatOpen = useChatDrawer((s) => s.open);

  // Mirror server-side `bear_unread_at` into the FAB unread badge.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        const uid = sess.session?.user?.id;
        if (!uid) return;
        const { data: link } = await supabase
          .from("user_roles")
          .select("family_id")
          .eq("user_id", uid)
          .limit(1)
          .maybeSingle();
        const familyId = (link as { family_id?: string } | null)?.family_id;
        if (!familyId) return;
        const { data } = await supabase
          .from("family_settings")
          .select("bear_unread_at")
          .eq("family_id", familyId)
          .maybeSingle();
        if (active) {
          setUnread(!!(data as { bear_unread_at?: string | null } | null)?.bear_unread_at);
        }
      } catch {
        /* noop */
      }
    })();
    return () => {
      active = false;
    };
  }, [pathname, setUnread]);

  // Clear server-side unread flag when user opens the chat drawer.
  useEffect(() => {
    if (!chatOpen) return;
    (async () => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        const uid = sess.session?.user?.id;
        if (!uid) return;
        const { data: link } = await supabase
          .from("user_roles")
          .select("family_id")
          .eq("user_id", uid)
          .limit(1)
          .maybeSingle();
        const familyId = (link as { family_id?: string } | null)?.family_id;
        if (!familyId) return;
        await supabase
          .from("family_settings")
          .update({ bear_unread_at: null })
          .eq("family_id", familyId);
      } catch {
        /* noop */
      }
    })();
  }, [chatOpen]);

  const headerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const update = () => {
      document.documentElement.style.setProperty(
        "--admin-header-h",
        `${el.offsetHeight}px`,
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showPlanSubNav]);

  return (
    <AdminAuthGate>
      <main
        className={cn(
          "admin-shell w-full max-w-[100vw] overflow-x-clip text-foreground touch-auto min-h-screen",
          isLive ? "theme-blue bg-background" : "bg-background",
        )}
      >
        <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col px-3 sm:px-6 min-h-screen pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <header
            ref={headerRef}
            className="sticky top-0 z-50 -mx-3 flex flex-col gap-2 border-b border-border/60 bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:-mx-6 sm:px-6 mb-4 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <Link
                to="/admin/live"
                className="flex shrink-0 items-center gap-2"
                aria-label={t("nav:home")}
              >
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt=""
                    className="h-7 w-7 rounded-lg border border-border bg-white object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-white text-xs font-semibold text-foreground">
                    E
                  </span>
                )}
                <span className="text-sm font-semibold tracking-tight text-foreground">
                  Elija OS
                </span>
              </Link>
              <nav
                className="flex max-w-full gap-1.5 overflow-x-auto"
                aria-label={t("nav:adminSections")}
              >
                {primaryPillars.map((pillar) => {
                  const active = pathMatchesAny(pathname, pillar.match);
                  const Icon = pillar.icon;
                  const iconOnly = "iconOnly" in pillar && pillar.iconOnly;
                  const label = t(`nav:${pillar.labelKey}`);
                  return (
                    <Link
                      key={pillar.to}
                      to={pillar.to}
                      className={cn(
                        "relative shrink-0 rounded-full border text-xs font-medium transition-colors flex items-center justify-center",
                        iconOnly ? "h-8 w-8" : "px-3 py-1.5",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:bg-muted/40",
                      )}
                      aria-current={active ? "page" : undefined}
                      aria-label={iconOnly ? label : undefined}
                      title={iconOnly ? label : undefined}
                    >
                      {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : label}
                    </Link>
                  );
                })}
              </nav>
              <FishBalanceBadge className="ml-auto" />
            </div>

            {showPlanSubNav && (
              <nav
                className="flex gap-2 overflow-x-auto pl-1"
                aria-label={t("nav:planSections")}
              >
                {planSubNav.map((item) => {
                  const active = pathMatchesAny(pathname, [item.to]);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={cn(
                        "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                        active
                          ? "bg-foreground/90 text-background"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      {t(`nav:${item.labelKey}`)}
                    </Link>
                  );
                })}
              </nav>
            )}
          </header>

          <HibernationDrawerProvider isSuperAdmin={false}>
            <MedicalDocumentDrawerProvider>
              <BiologicalSexNudgeBanner />
              <Outlet />
            </MedicalDocumentDrawerProvider>
            <BearSaysListener />
          </HibernationDrawerProvider>

        </div>
        <ChatFab />
        <ChatDrawer />
      </main>
    </AdminAuthGate>
  );
}
