import { isExperienceEmbed } from "@/lib/demo/experienceEmbed";
import { requestJumpToNow } from "@/lib/live/useParentTalkDrawer";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { Brain, Check, LogOut, Pause, RadioTower, Settings as SettingsIcon, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { UniversalIcon, universalSourceFromPlannerItem } from "@/components/admin/UniversalIcon";
import { BearBrandMark } from "@/components/branding/BearBrandMark";
import { LocaleHintPill } from "@/components/i18n/LocaleHintPill";
import { FishBalanceBadge } from "@/components/wallet/FishBalanceBadge";
import { useDemoMode } from "@/lib/demo/demoMode";
import { useExitDemo } from "@/lib/demo/exitDemo";
import { cameFromLanding } from "@/lib/marketing/landingLetterStore";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { resolveLiveNavigationItem, type LiveNavigationAction } from "@/lib/live/liveNavigationState";
import { cn } from "@/lib/utils";
import { useFounderFlag } from "@/lib/founder/useFounderFlag";
import { useSupportUnread } from "@/lib/support/useSupportUnread";
import { UnreadDot } from "@/components/support/UnreadDot";
import { useHeaderChildProfile } from "./KidViewAvatarButton";
import type { AdminPrimarySection } from "@/lib/navigation/adminNavigationTransition";

const iconPillars = [
  { to: "/admin/brain", labelKey: "brain", Icon: Brain, match: ["/admin/brain", "/admin/bear", "/admin/timeline", "/admin/history"] },
  { to: "/admin/settings", labelKey: "settings", Icon: SettingsIcon, match: ["/admin/settings", "/admin/logbook", "/admin/nutrition", "/admin/documents"] },
] as const;

function matches(pathname: string, prefixes: readonly string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function LivePicture({ action }: { action: LiveNavigationAction | null }) {
  const reduceMotion = useReducedMotion();
  const { livePlannerQueueToday, activeSymbolSetId } = useLiveState();
  const profile = useHeaderChildProfile();
  const active = resolveLiveNavigationItem(livePlannerQueueToday);
  const visualKey = active ? `${active.id}:${activeSymbolSetId ?? "default"}` : `empty:${profile.photoUrl ?? "icon"}`;
  const [failedProfileUrl, setFailedProfileUrl] = useState<string | null>(null);
  const profilePhoto = profile.photoUrl && profile.photoUrl !== failedProfileUrl ? profile.photoUrl : null;
  const fallback = profilePhoto ? (
    <img
      src={profilePhoto}
      alt=""
      className="admin-nav-live-photo h-full w-full object-cover"
      onError={() => setFailedProfileUrl(profilePhoto)}
    />
  ) : (
    <RadioTower className="h-5 w-5" />
  );

  return (
    <span className="admin-nav-live-picture" aria-hidden="true">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={visualKey}
          className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-full"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "70%" }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "-70%" }}
          transition={{ duration: reduceMotion ? 0.12 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {active ? (
            <UniversalIcon
              source={universalSourceFromPlannerItem(active)}
              size="sm"
              fallback={fallback}
              className="admin-nav-live-art h-full w-full rounded-full"
            />
          ) : (
            fallback
          )}
        </motion.span>
      </AnimatePresence>
      <AnimatePresence>
        {action === "paused" ? (
          <motion.span key="paused" className="admin-nav-live-signal bg-app-control text-foreground" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Pause className="h-4 w-4 fill-current" />
          </motion.span>
        ) : action === "completed" ? (
          <motion.span key="completed" className="admin-nav-live-signal bg-nav-success text-nav-success-foreground" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <Check className="h-4 w-4" strokeWidth={3} />
          </motion.span>
        ) : action === "removed" ? (
          <motion.span key="removed" className="admin-nav-live-signal bg-destructive text-destructive-foreground" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Trash2 className="h-3.5 w-3.5" />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}

function ActiveGlassMarker() {
  const reduceMotion = useReducedMotion();
  return (
    <motion.span
      layoutId="admin-primary-active-glass"
      className="admin-nav-active-glass"
      transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 460, damping: 38, mass: 0.72 }}
      aria-hidden="true"
    />
  );
}

export function AdminNavigationIsland({
  pathname,
  onNavigateIntent,
}: {
  pathname: string;
  onNavigateIntent?: (section: AdminPrimarySection) => void;
}) {
  const { t } = useTranslation(["nav", "demo"]);
  const { latestNavigationAction } = useLiveState();
  const isFounder = useFounderFlag();
  const supportUnread = useSupportUnread(isFounder);
  const isDemo = useDemoMode();
  const exitDemo = useExitDemo();
  const [fromSite, setFromSite] = useState(false);
  useEffect(() => { setFromSite(cameFromLanding()); }, []);
  const [langVisible, setLangVisible] = useState(false);
  const [transientAction, setTransientAction] = useState<LiveNavigationAction | null>(null);
  const [optimisticPath, setOptimisticPath] = useState<string | null>(null);
  const actionTimer = useRef<number | null>(null);
  const navigationTimer = useRef<number | null>(null);

  const selectPath = useCallback((path: string, section: AdminPrimarySection) => {
    setOptimisticPath(path);
    onNavigateIntent?.(section);
    if (navigationTimer.current) window.clearTimeout(navigationTimer.current);
    navigationTimer.current = window.setTimeout(() => setOptimisticPath(null), 5000);
  }, [onNavigateIntent]);

  useEffect(() => {
    if (!optimisticPath) return;
    if (pathname === optimisticPath || pathname.startsWith(`${optimisticPath}/`)) {
      setOptimisticPath(null);
      if (navigationTimer.current) window.clearTimeout(navigationTimer.current);
    }
  }, [optimisticPath, pathname]);

  useEffect(() => () => {
    if (navigationTimer.current) window.clearTimeout(navigationTimer.current);
  }, []);

  useEffect(() => {
    const action = latestNavigationAction?.action ?? null;
    if (!action) return;
    if (actionTimer.current) window.clearTimeout(actionTimer.current);
    setTransientAction(action);
    if (action !== "paused") {
      actionTimer.current = window.setTimeout(() => setTransientAction(null), 850);
    }
    return () => {
      if (actionTimer.current) window.clearTimeout(actionTimer.current);
    };
  }, [latestNavigationAction]);

  const activePathname = optimisticPath ?? pathname;
  const liveActive = matches(activePathname, ["/admin/live"]);
  const planActive = matches(activePathname, ["/admin/plan", "/admin/queue", "/admin/symbols", "/admin/templates"]);

  return (
    <nav className="admin-nav-island" aria-label={t("nav:adminSections")}>
      <LayoutGroup id="admin-primary-navigation">
        {isDemo && !isExperienceEmbed() ? (
          <Link to="/" onClick={exitDemo} className="admin-nav-logo" aria-label={t("demo:hub.exitAria")} title={t("demo:hub.exitAria")}>
            <BearBrandMark size={32} shape="circle" className="h-full w-full" />
          </Link>
        ) : (
          <Link to="/admin/live" className="admin-nav-logo" aria-label={t("nav:home")} onPointerDown={() => selectPath("/admin/live", "live")} onClick={() => selectPath("/admin/live", "live")}>
            <BearBrandMark size={32} shape="circle" className="h-full w-full" />
          </Link>
        )}

        <Link to="/admin/live" className={cn("admin-nav-live", liveActive && "is-active")} aria-current={liveActive ? "page" : undefined} onPointerDown={() => selectPath("/admin/live", "live")} onClick={() => { if (liveActive) requestJumpToNow(); selectPath("/admin/live", "live"); }}>
          {liveActive ? <ActiveGlassMarker /> : null}
          <LivePicture action={transientAction} />
          <span>{t("nav:live")}</span>
        </Link>

        <Link to="/admin/plan" className={cn("admin-nav-plan", planActive && "is-active")} aria-current={planActive ? "page" : undefined} onPointerDown={() => selectPath("/admin/plan", "plan")} onClick={() => selectPath("/admin/plan", "plan")}>
          {planActive ? <ActiveGlassMarker /> : null}
          <span>{t("nav:plan")}</span>
        </Link>

        {iconPillars.map(({ to, labelKey, Icon, match }) => {
          const active = matches(activePathname, match);
          const label = t(`nav:${labelKey}`);
          const section: AdminPrimarySection = labelKey === "brain" ? "brain" : "settings";
          const showUnread = labelKey === "settings" && supportUnread > 0;
          return (
            <Link
              key={to}
              to={to}
              className={cn("admin-nav-icon", labelKey === "settings" && "is-secondary", active && "is-active")}
              onPointerDown={() => selectPath(to, section)}
              onClick={() => selectPath(to, section)}
              aria-current={active ? "page" : undefined}
              aria-label={showUnread ? `${label}, ${t("support:inbox.unreadLabel", { count: supportUnread })}` : label}
              title={label}
            >
              {active ? <ActiveGlassMarker /> : null}
              {showUnread ? (
                <UnreadDot count={supportUnread} className="pointer-events-none relative h-7 min-w-7 px-1.5 text-base ring-0" />
              ) : (
                <Icon aria-hidden="true" />
              )}
            </Link>
          );
        })}
      </LayoutGroup>

      <span className="admin-nav-status-slot">
        {/* Visitors from the website already chose their language there. */}
        {isDemo && fromSite ? null : <LocaleHintPill variant="navigation" compact className="admin-nav-language" onVisibleChange={setLangVisible} />}
        {isDemo && !isExperienceEmbed() && (fromSite || !langVisible) ? (
          <Link to="/" onClick={exitDemo} className="admin-nav-demo" aria-label={t("demo:hub.exitAria")} title={t("demo:hub.exitAria")}>
            <span className="admin-nav-demo-label">{t("demo:hub.exitShort")}</span>
            <LogOut aria-hidden="true" strokeWidth={2} />
          </Link>
        ) : null}
        {!isDemo && !langVisible ? <FishBalanceBadge className="admin-nav-fish" /> : null}
      </span>
    </nav>
  );
}