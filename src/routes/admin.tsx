import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import { AdminAuthGate } from "@/components/auth/AdminAuthGate";
import { AdminNavigationIsland } from "@/components/shell/AdminNavigationIsland";
import { DemoShellOverlay } from "@/components/demo/DemoShellOverlay";
import { resolvePlanIntent } from "@elija-os/core/billing/plans";
import { PricingDrawer } from "@/components/billing/PricingDrawer";
import { OffboardingPill } from "@/components/billing/OffboardingPill";
import { useDemoMode } from "@/lib/demo/demoMode";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { BearSaysListener } from "@/components/admin/BearSaysListener";
import { TranslationSweep } from "@/components/i18n/TranslationSweep";
import { BiologicalSexNudgeBanner } from "@/components/admin/BiologicalSexNudgeBanner";
import { ChildProfileDrawerHost } from "@/components/admin/ChildProfileDrawerHost";

import { setStudyOverlaySurface } from "@/lib/science/studyOverlayStore";
import { ChatDrawer } from "@/components/chat/ChatDrawer";
import { ChatFab } from "@/components/chat/ChatFab";
import { MedicalDocumentDrawerProvider } from "@/components/admin/medical/MedicalDocumentDrawerProvider";
import { HibernationDrawerProvider } from "@/components/wallet/HibernationDrawerProvider";

import { useChatDrawer } from "@/lib/chat/useChatDrawer";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { AdminRouteSkeleton } from "@/components/shell/AdminRouteSkeleton";
import {
  resolveAdminPrimarySection,
  type AdminPrimarySection,
} from "@/lib/navigation/adminNavigationTransition";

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
      { name: "robots", content: "noindex, nofollow" },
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
 * Phase 6.1 — primary nav consolidated to 4 pillars (Live, Plan, Brain,
 * Settings). Epic 10 — the Plan pillar now points at the Plan Hub
 * (/admin/plan); the old nested sub-nav row is gone, the Hub's banners are the
 * navigation.
 */
function pathMatchesAny(pathname: string, prefixes: readonly string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * The public sandbox looks exactly like the paid app — deliberately. This marker
 * is the one piece of honest chrome that says so, and doubles as the shortest
 * route into the founder's guidance drawer.
 *
 * Typography, never a pill: a background here would read as a primary nav item
 * and compete with Live/Plan. The 44px hit area comes from transparent padding.
 */
function AdminShell() {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const isLive = pathname.startsWith("/admin/live");
  const isBrainMemory = pathMatchesAny(pathname, ["/admin/brain", "/admin/timeline", "/admin/somatogram", "/admin/history"]);
  const isBrainDashboard = pathname.startsWith("/admin/brain");
  // Space rule: the language hint pill and the DEMO marker never share the
  // left header slot — on 393px there is only room for one of them.
  const setUnread = useChatDrawer((s) => s.setUnread);
  const chatOpen = useChatDrawer((s) => s.open);
  const currentSection = resolveAdminPrimarySection(pathname);
  const [transitionTarget, setTransitionTarget] = useState<AdminPrimarySection | null>(null);
  const transitionId = useRef(0);
  const transitionTargetRef = useRef<AdminPrimarySection | null>(null);
  const previousSectionRef = useRef<AdminPrimarySection | null>(currentSection);

  const beginPrimaryTransition = useCallback((target: AdminPrimarySection) => {
    if (!currentSection || target === currentSection || transitionTargetRef.current === target) return;
    transitionId.current += 1;
    transitionTargetRef.current = target;
    setTransitionTarget(target);
  }, [currentSection]);

  // Browser back/forward and imperative navigation have no pointer intent.
  // Fold them into the same destination-shaped transition without touching
  // the route or remounting the persistent header/live state.
  useEffect(() => {
    const previous = previousSectionRef.current;
    previousSectionRef.current = currentSection;
    if (!previous || !currentSection || previous === currentSection) return;
    if (transitionTargetRef.current) return;
    transitionId.current += 1;
    transitionTargetRef.current = currentSection;
    setTransitionTarget(currentSection);
  }, [currentSection]);

  useEffect(() => {
    if (!transitionTarget || currentSection !== transitionTarget) return;
    const id = transitionId.current;
    const timer = window.setTimeout(() => {
      if (transitionId.current === id) {
        transitionTargetRef.current = null;
        setTransitionTarget(null);
      }
    }, reduceMotion ? 0 : 160);
    return () => window.clearTimeout(timer);
  }, [currentSection, reduceMotion, transitionTarget]);

  useEffect(() => {
    if (!transitionTarget) return;
    const id = transitionId.current;
    const safety = window.setTimeout(() => {
      if (transitionId.current === id) {
        transitionTargetRef.current = null;
        setTransitionTarget(null);
      }
    }, 5000);
    return () => window.clearTimeout(safety);
  }, [transitionTarget]);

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
    let frame = 0;
    let lastHeight = 0;
    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const nextHeight = Math.round(el.getBoundingClientRect().height);
        if (nextHeight === lastHeight) return;
        lastHeight = nextHeight;
        document.documentElement.style.setProperty("--admin-header-h", `${nextHeight}px`);
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [pathname]);

  // Public read-only demo (elija.life) renders this exact shell.
  const isDemo = useDemoMode();

  // The study reader is hosted once in the root shell (so public pages such as
  // /about can open it too). This shell only announces which audience it is
  // serving, which decides where the reader's closing CTAs point.
  useEffect(() => {
    setStudyOverlaySurface(isDemo ? "public" : "app");
  }, [isDemo]);

  // Conversion hand-off: the public demo CTA sends the visitor here with
  // ?next=pricing. Once they are inside their OWN tenant (never the sandbox),
  // re-open the pricing drawer in admin mode so checkout can actually start.
  const [pricingOpen, setPricingOpen] = useState(false);
  // True only when the drawer was opened by the demo "Buy" intent — that click
  // already counts as the commitment, so checkout starts on its own.
  const [pricingAutoStart, setPricingAutoStart] = useState(false);
  const [pricingPlan, setPricingPlan] = useState<"monthly" | "lifetime">("monthly");
  const { state: familyState, isFounder } = useAdminFamilyId();
  const intentConsumed = useRef(false);
  useEffect(() => {
    // Wait for a real session: this effect also runs while the auth gate is
    // showing sign-in, and stripping the params there would drop the intent
    // before it can ride along in the OAuth redirect_uri.
    if (intentConsumed.current) return;
    if (isDemo || familyState !== "ready") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("next") !== "pricing") return;
    // Only strip the params once the drawer is actually open, and never twice.
    intentConsumed.current = true;
    setPricingOpen(true);
    setPricingPlan(resolvePlanIntent(params.get("plan")));
    setPricingAutoStart(true);
    params.delete("next");
    params.delete("plan");
    params.delete("intent");
    const qs = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, [isDemo, familyState]);

  return (
    <AdminAuthGate>
      {/* The wallet drawer provider wraps the whole shell (header included)
          so the header Fisch pill can open the Reward Center directly. */}
      <HibernationDrawerProvider isFounder={isFounder}>
        <main
          className={cn(
            "admin-shell w-full max-w-[100vw] overflow-x-clip text-foreground touch-auto min-h-dvh",
             isLive ? "theme-blue bg-background" : isBrainDashboard ? "theme-brain-memory bg-background font-feature-body" : isBrainMemory ? "theme-brain-memory bg-brain-memory font-feature-body" : "bg-background",
          )}
          style={
            {
              "--planner-sticky-top": "calc(var(--admin-header-h, 76px) + 4px)",
            } as CSSProperties
          }
        >
          <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col px-3 sm:px-6 min-h-dvh pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <header
              ref={headerRef}
              className={cn(
                "admin-nav-header sticky top-0 z-50 -mx-3 flex justify-center px-3 sm:-mx-6 sm:px-6 mb-4 py-2",
                isBrainDashboard && "brain-adaptive-header",
              )}
            >
              <AdminNavigationIsland pathname={pathname} onNavigateIntent={beginPrimaryTransition} />

            </header>

            <MedicalDocumentDrawerProvider>
              <ChildProfileDrawerHost>
                <BiologicalSexNudgeBanner />
                <div className="admin-route-stage">
                  <AnimatePresence initial={false} mode="wait">
                    {transitionTarget ? (
                      <motion.div
                        key={`pending-${transitionTarget}-${transitionId.current}`}
                        className="admin-route-frame"
                        initial={reduceMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.14 }}
                      >
                        <AdminRouteSkeleton section={transitionTarget} />
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`route-${currentSection ?? "admin"}`}
                        className="admin-route-frame"
                        initial={reduceMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.16 }}
                      >
                        <Outlet />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </ChildProfileDrawerHost>
            </MedicalDocumentDrawerProvider>

            <BearSaysListener />
            <TranslationSweep />
          </div>
          {/* Demo chat is a dummy and sits under the Founder's pill anyway. */}
          {isDemo ? null : <ChatFab />}
          <ChatDrawer />
          {isDemo ? <DemoShellOverlay /> : <OffboardingPill />}
          {isDemo ? null : (
            <PricingDrawer
              open={pricingOpen}
              onOpenChange={(v) => {
                setPricingOpen(v);
                if (!v) setPricingAutoStart(false);
              }}
              mode="admin"
              autoStartCheckout={pricingAutoStart}
              initialPlan={pricingPlan}
            />
          )}
        </main>
      </HibernationDrawerProvider>
    </AdminAuthGate>
  );
}
