import { UnreadDot } from "@/components/support/UnreadDot";
import { useSupportUnread } from "@/lib/support/useSupportUnread";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Bell,
  Check,
  Copy,
  BarChart3,
  CreditCard,
  FolderInput,
  Globe,
  HeartPulse,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Eye,
  RefreshCw,
  PackagePlus,
  Share2,
  ShieldCheck,
  Users,
  FileText,
  LayoutGrid,
  Mail,
  NotebookPen,
  HandHeart,
  User,
  Info,
  Sparkle,
  Waves,
  Tag,
  HelpCircle,
  MessageCircle,
} from "lucide-react";
import { useFooterDoors } from "@/lib/navigation/footerDoors";

import { supabase } from "@/integrations/supabase/client";
import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { ServiceInboxDrawer } from "@/components/support/ServiceInboxDrawer";
import { TranslationStatusSection } from "@/components/i18n/TranslationStatusSection";
import { Switch } from "@/components/ui/switch";

import { AiCoreSection } from "@/components/admin/AiCoreSection";
import { BetaBadge } from "@/components/ui/beta-badge";
import { NightModePreview } from "@/components/admin/settings/NightModePreview";
import { AppleHealthIngestSection } from "@/components/admin/AppleHealthIngestSection";
import { BrandingSection } from "@/components/admin/BrandingSection";
import { ChildProfilePanel } from "@/components/admin/ChildProfilePanel";
import { DailyReminderSettingsSection } from "@/components/admin/DailyReminderSettingsSection";
import { AutoLogSettingsSection } from "@/components/admin/AutoLogSettingsSection";
import { DriveInboxSection } from "@/components/admin/DriveInboxSection";
import { FamilyMembersList } from "@/components/admin/FamilyMembersList";
import { LocaleFlag, LOCALE_NATIVE_NAME } from "@/components/i18n/LocaleFlag";
import { normalizeLocale } from "@/lib/i18n/localeHint";
import { LocaleToggleSection } from "@/components/admin/LocaleToggleSection";
import { TenantSwitcherSection } from "@/components/admin/TenantSwitcherSection";
import { NightlyHrWatchdogToggle } from "@/components/admin/NightlyHrWatchdogToggle";

import { SettingsGroup } from "@/components/admin/settings/SettingsGroup";
import { PricingDrawer } from "@/components/billing/PricingDrawer";
import { getBillingStateFn } from "@/server/billing.functions";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";
import { LegalFooterLinks } from "@/components/legal/LegalFooterLinks";
import { GuaranteeDrawer } from "@/components/billing/GuaranteeDrawer";
import { SettingsRow } from "@/components/admin/settings/SettingsRow";
import { KidAvatarChip, KidViewControlDrawer, useKidControlStatus } from "@/components/admin/kidControl/KidViewControlDrawer";
import { Baby } from "lucide-react";
import { PrivacyShieldPanel } from "@/components/privacy/PrivacyShield";
import { BrainBoardLauncherCard } from "@/components/admin/settings/BrainBoardLauncherCard";
import { BrainBoardModal } from "@/components/admin/settings/BrainBoardModal";
import { LivePulsePanel } from "@/components/admin/settings/LivePulsePanel";
import { CmsAdminSection } from "@/components/admin/CmsAdminSection";
import { FeatureCatalogSection } from "@/components/admin/FeatureCatalogSection";
import { PublishDemoSnapshotSection } from "@/components/admin/PublishDemoSnapshotSection";
import { StandardActivityRolloutSection } from "@/components/admin/StandardActivityRolloutSection";
import { StripeGoLivePanel } from "@/components/admin/settings/StripeGoLivePanel";
import { OnboardingFunnelBoard } from "@/components/admin/settings/OnboardingFunnelBoard";
import { AnalyticsBoard } from "@/components/admin/settings/AnalyticsBoard";
import { DataPrivacySection } from "@/components/admin/DataPrivacySection";
import { SecurityTrustContent } from "@/components/security/SecurityTrustContent";

import { DEFAULT_NIGHT_MODE_SETTINGS, type NightModeSettings } from "@/types/elija";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { getAdminSettings } from "@/server/adminSettings.functions";
import { fetchCurrentAppVersion } from "@/server/features.functions";
import { saveNightModeSettings } from "@/server/familySettings.functions";
import { forceResyncDeviceSymbols } from "@/server/adminMaintenance.functions";
import { SignInMethodsSection } from "@/components/admin/SignInMethodsSection";
import { SettingsRouteSkeleton } from "@/components/shell/AdminRouteSkeleton";

export const Route = createFileRoute("/admin/settings")({
  // `?section=locale` lets the header language pill deep-link straight into the
  // language drawer instead of dropping the parent on the settings index.
  // Optional return type keeps `search` optional on every <Link to="/admin/settings">.
  validateSearch: (search: Record<string, unknown>): { section?: string } =>
    typeof search.section === "string" ? { section: search.section } : {},
  component: AdminSettings,
});

type TeamRole = "admin" | "caregiver";
type SettingsState = {
  currentUser: {
    id: string;
    email: string;
    displayName: string;
    role: TeamRole;
    /** Tenant-level: owns this family (billing, members, refund). */
    isSuperAdmin: boolean;
    /** System-level: the developer. Dev bypass / CMS / demo publishing. */
    isFounder: boolean;
  };
  family: { id: string; name: string };
  aiName: string;
  device: { id: string; deviceName: string; pinLastUpdatedAt: string } | null;
};

type DrawerKey =
  | null
  | "child"
  | "family"
  | "signInMethods"
  | "appleHealth"
  | "drive"
  | "privacyShield"
  | "reminders"
  | "nightlyHr"
  | "autoLog"
  | "nightMode"
  | "aiCore"
  | "locale"
  | "branding"
  | "resync"
  | "livePulse"
  | "publicDemo"
  | "standardRollout"
  | "cms"
  | "featureCatalog"
  | "serviceInbox"
  | "stripeLive"
  | "onboardingFunnel"
  | "translationStatus"
  | "analytics"
  | "privacy"
  | "pricing"
  | "guarantee"
  | "security";

function CopyProfileButton({ onCopy, label }: { onCopy: () => void; label: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );
  return (
    <button
      type="button"
      onClick={() => {
        onCopy();
        setCopied(true);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setCopied(false), 2000);
      }}
      aria-label={label}
      className="rounded-full border border-border bg-background p-2 text-muted-foreground hover:bg-accent"
    >
      {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

function AdminSettings() {
  const { t, i18n } = useTranslation(["settings", "common", "billing", "demo", "planner"]);
  const doors = useFooterDoors();
  const [nightPreview, setNightPreview] = useState<"amber-lava" | "sand-pendulum" | null>(null);
  const activeLocale = normalizeLocale(i18n.language) ?? "de";
  const getSettings = useServerFn(getAdminSettings);
  const resyncSymbols = useServerFn(forceResyncDeviceSymbols);
  const pushNightMode = useServerFn(saveNightModeSettings);

  const { liveKidViewSettings } = useLiveState();
  const liveNightMode = useMemo<NightModeSettings>(
    () => ({
      id: "night-mode" as const,
      enabled:
        liveKidViewSettings?.nightModeSettings.enabled ?? DEFAULT_NIGHT_MODE_SETTINGS.enabled,
      enabledType:
        liveKidViewSettings?.nightModeSettings.enabledType ??
        DEFAULT_NIGHT_MODE_SETTINGS.enabledType,
      wakeUpTime:
        liveKidViewSettings?.nightModeSettings.wakeUpTime ?? DEFAULT_NIGHT_MODE_SETTINGS.wakeUpTime,
      updatedAt: DEFAULT_NIGHT_MODE_SETTINGS.updatedAt,
    }),
    [liveKidViewSettings],
  );

  const [state, setState] = useState<SettingsState | null>(null);
  const [settings, setSettings] = useState<NightModeSettings>(liveNightMode);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("");
  const [boardOpen, setBoardOpen] = useState(false);
  const [kidControlOpen, setKidControlOpen] = useState(false);
  const kidControlStatus = useKidControlStatus();
  // Once access is paid the sales door is noise — hide it. The public
  // demo always keeps it, that is the whole point of the demo.
  const [setupPaid, setSetupPaid] = useState(false);
  const { section } = Route.useSearch();
  const [drawer, setDrawer] = useState<DrawerKey>(section === "locale" ? "locale" : null);
  // Version = newest changelog release; the build version is only a fallback.
  const loadAppVersion = useServerFn(fetchCurrentAppVersion);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    loadAppVersion()
      .then((res) => {
        if (active) setAppVersion(res.version);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loadAppVersion]);
  const copyChildProfileRef = useRef<() => void>(() => {});

  useEffect(() => setSettings(liveNightMode), [liveNightMode]);

  // Paid families do not need the sales door in their settings any more.
  const billingStateFn = useServerFn(getBillingStateFn);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) return;
        const billing = await billingStateFn({ data: { accessToken } });
        if (!cancelled) setSetupPaid(Boolean(billing.setupPaidAt));
      } catch {
        /* Advisory only — on failure the pricing row simply stays visible. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [billingStateFn]);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const accessToken = await getAccessToken();
        const result = await getSettings({ data: { accessToken } });
        if (!mounted) return;
        setState(result as SettingsState);
        setStatus("idle");
      } catch {
        if (mounted) setStatus("error");
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [getSettings]);

  async function getAccessToken() {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error("admin-auth-required");
    return accessToken;
  }

  async function logout() {
    await supabase.auth.signOut();
    window.location.assign("/admin");
  }

  function updateNightModeSettings(next: NightModeSettings) {
    setSettings(next);
    void (async () => {
      try {
        const accessToken = await getAccessToken();
        await pushNightMode({
          data: {
            accessToken,
            enabled: next.enabled,
            enabledType: next.enabledType,
            wakeUpTime: next.wakeUpTime,
          },
        });
      } catch {
        /* non-fatal */
      }
    })();
  }

  async function resyncDeviceSymbols() {
    setStatus("saving");
    setMessage(t("settings:resync.running"));
    try {
      const result = await resyncSymbols({ data: { accessToken: await getAccessToken() } });
      const count = result.deviceSymbols?.activeSymbols?.length ?? 0;
      setMessage(t("settings:resync.done", { count }));
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1500);
    } catch {
      setMessage(t("settings:resync.failed"));
      setStatus("error");
    }
  }

  const isAdmin = state?.currentUser.role === "admin";
  const isSuperAdmin = state?.currentUser.isSuperAdmin === true;
  // Founder tools (public demo, CMS, dev bypass) are system-level and must
  // never follow from paying for a tenant.
  const isFounder = state?.currentUser.isFounder === true;
  const supportUnread = useSupportUnread(isFounder);
  const isSandboxFamily = isDemoSandboxFamily(state?.family.id ?? null);
  const close = () => setDrawer(null);

  if (status === "loading" && state === null) return <SettingsRouteSkeleton />;

  return (
    <section className="space-y-6 pb-6">
      {/* H1 */}
      <header className="px-1">
        <h2 className="text-3xl font-bold tracking-tight">{t("settings:header.title")}</h2>
        {status !== "idle" ? (
          <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
            {status === "loading"
              ? t("common:loading")
              : status === "saving"
                ? t("common:saving")
                : status === "saved"
                  ? message || t("common:saved")
                  : status === "error"
                    ? message || t("settings:status.couldNotSync")
                    : ""}
          </p>
        ) : null}
      </header>

      {/* ============ TOP: everything AI (Kinderprofil goes to the AI too) ============ */}
      <BrainBoardLauncherCard
        onOpenBoard={() => setBoardOpen(true)}
        onOpenAiCore={() => setDrawer("aiCore")}
        onOpenChildProfile={() => setDrawer("child")}
        onOpenLivePulse={() => setDrawer("livePulse")}
        onOpenPrivacyShield={() => setDrawer("privacyShield")}
      />

      <KidViewControlDrawer open={kidControlOpen} onOpenChange={setKidControlOpen} />

      {/* ============ Tenant switcher (multi-tenant users only) ============ */}
      {isFounder ? <TenantSwitcherSection /> : null}

      {/* ============ GROUP: Familie & Geräte ============ */}
      <SettingsGroup title={t("settings:apple.groups.familyDevices")}>
        <SettingsRow
          icon={Baby}
          hue="blue"
          avatar={<KidAvatarChip size="md" />}
          title={t("planner:kidControl.title")}
          subtitle={kidControlStatus}
          onClick={() => setKidControlOpen(true)}
        />
        <SettingsRow
          icon={Users}
          hue="violet"
          title={t("settings:apple.rows.familyMembers")}
          onClick={() => setDrawer("family")}
        />
        <SettingsRow
          icon={KeyRound}
          hue="slate"
          title={t("settings:apple.rows.signInMethods")}
          onClick={() => setDrawer("signInMethods")}
        />
      </SettingsGroup>

      <SettingsGroup title={t("settings:apple.groups.dataSources")}>
        <SettingsRow icon={HeartPulse} hue="rose" title={t("settings:apple.rows.appleHealth")} badge={<BetaBadge nested={false} />} onClick={() => setDrawer("appleHealth")} />
        <SettingsRow icon={FolderInput} hue="blue" title={t("settings:apple.rows.drive")} onClick={() => setDrawer("drive")} />
        <SettingsRow icon={Bell} hue="amber" title={t("settings:apple.rows.reminders")} onClick={() => setDrawer("reminders")} />
        <SettingsRow icon={Activity} hue="violet" title={t("settings:apple.rows.nightlyHr")} onClick={() => setDrawer("nightlyHr")} />
        <SettingsRow icon={NotebookPen} hue="teal" title={t("settings:apple.rows.autoLog")} onClick={() => setDrawer("autoLog")} />
        <SettingsRow icon={Moon} hue="violet" title={t("settings:apple.rows.nightMode")} onClick={() => setDrawer("nightMode")} />
      </SettingsGroup>

      {/* ============ GROUP: Erscheinungsbild ============ */}
      <SettingsGroup title={t("settings:apple.groups.appearance")}>
        <SettingsRow
          icon={Globe}
          hue="teal"
          title={t("settings:apple.rows.locale")}
          trailing={
            <span className="flex items-center gap-2 text-sm text-slate-600">
              {LOCALE_NATIVE_NAME[activeLocale]}
              <LocaleFlag locale={activeLocale} className="h-5 w-5" />
            </span>
          }
          onClick={() => setDrawer("locale")}
        />
        <SettingsRow icon={ImageIcon} hue="rose" title={t("settings:apple.rows.branding")} onClick={() => setDrawer("branding")} />
        {isAdmin ? (
          <SettingsRow icon={RefreshCw} hue="blue" title={t("settings:apple.rows.resync")} onClick={() => setDrawer("resync")} />
        ) : null}
      </SettingsGroup>

      {isFounder ? (
        <SettingsGroup title={t("settings:publicDemo.groupTitle")}>
          <SettingsRow icon={Mail} hue="blue" title={t("support:inbox.settingsRow")} subtitle={t("support:inbox.settingsHint")} badge={<UnreadDot count={supportUnread} />} onClick={() => setDrawer("serviceInbox")} />
          <SettingsRow icon={BarChart3} hue="violet" title={t("settings:analytics.rowTitle")} subtitle={t("settings:analytics.rowSubtitle")} onClick={() => setDrawer("analytics")} />
          <SettingsRow icon={Share2} hue="teal" title={t("settings:publicDemo.rowTitle")} subtitle={t("settings:publicDemo.rowSubtitle")} onClick={() => setDrawer("publicDemo")} />
          <SettingsRow icon={PackagePlus} hue="green" title={t("settings:standardRollout.rowTitle")} subtitle={t("settings:standardRollout.rowSubtitle")} onClick={() => setDrawer("standardRollout")} />
          <SettingsRow icon={FileText} hue="amber" title={t("settings:cms.rowTitle")} subtitle={t("settings:cms.rowSubtitle")} onClick={() => setDrawer("cms")} />
          <SettingsRow icon={LayoutGrid} hue="rose" title={t("settings:featureCatalog.rowTitle")} subtitle={t("settings:featureCatalog.rowSubtitle")} onClick={() => setDrawer("featureCatalog")} />
          <SettingsRow icon={CreditCard} hue="violet" title={t("settings:stripeLive.rowTitle")} subtitle={t("settings:stripeLive.rowSubtitle")} onClick={() => setDrawer("stripeLive")} />
          <SettingsRow icon={Share2} hue="blue" title={t("settings:onboardingFunnel.rowTitle")} subtitle={t("settings:onboardingFunnel.rowSubtitle")} onClick={() => setDrawer("onboardingFunnel")} />
          <SettingsRow icon={Globe} hue="teal" title={t("settings:translationStatus.rowTitle")} subtitle={t("settings:translationStatus.rowSubtitle")} onClick={() => setDrawer("translationStatus")} />
        </SettingsGroup>
      ) : null}

      {/* Billing is TENANT-level: only the account owner sees pricing and the
          30-day money-back guarantee (visible after payment for self-refunds). */}
      {isSuperAdmin ? (
        <SettingsGroup title={t("settings:billing.groupTitle")}>
          {!setupPaid || isSandboxFamily ? (
            <SettingsRow icon={CreditCard} hue="amber" title={t("settings:billing.pricingRowTitle")} subtitle={t("settings:billing.pricingRowSubtitle")} onClick={() => setDrawer("pricing")} />
          ) : null}
          <SettingsRow icon={ShieldCheck} hue="green" title={t("billing:guarantee.rowTitle")} subtitle={t("billing:guarantee.rowSubtitle")} onClick={() => setDrawer("guarantee")} />
        </SettingsGroup>
      ) : null}

      {/* ============ GROUP: Daten & Datenschutz ============ */}
      <SettingsGroup title={t("settings:privacy.groupTitle")}>
        <SettingsRow icon={ShieldCheck} hue="green" title={t("settings:privacy.rowTitle")} subtitle={t("settings:privacy.rowSubtitle")} onClick={() => setDrawer("privacy")} />
        <SettingsRow icon={Lock} hue="green" title={t("settings:about.securityRowTitle")} subtitle={t("settings:about.securityRowSubtitle")} onClick={() => setDrawer("security")} />
      </SettingsGroup>

      {/* ============ GROUP: Über Elija OS — the same doors as the footer ============ */}
      <SettingsGroup title={t("settings:about.groupTitle")}>
        <SettingsRow icon={Info} hue="blue" title={t("demo:hub.legal.about")} onClick={() => doors.openPage("about")} />
        <SettingsRow icon={Sparkle} hue="blue" title={t("demo:hub.legal.features")} onClick={doors.openFeatures} />
        <SettingsRow icon={Waves} hue="teal" title={t("demo:hub.legal.tideModel")} onClick={doors.openTide} />
        {isSandboxFamily ? (
          <SettingsRow icon={Tag} hue="amber" title={t("demo:hub.legal.pricing")} onClick={() => setDrawer("pricing")} />
        ) : null}
        <SettingsRow icon={HelpCircle} hue="slate" title={t("demo:hub.legal.faq")} onClick={() => doors.openPage("faq")} />
        <SettingsRow icon={MessageCircle} hue="slate" title={t("demo:hub.legal.kontakt")} onClick={() => doors.openPage("kontakt")} />
      </SettingsGroup>

      {/* ============ IDENTITY FOOTER (bottom of page) ============ */}
      <footer className="space-y-3 pt-4">
        <div className="rounded-2xl border border-border glass-slate px-4 py-4">
          {/* The public sandbox shares one technical test account — showing its
              address to a visitor is noise, not information. */}
          <p className="text-sm font-semibold text-foreground">
            {isSandboxFamily
              ? t("settings:header.demoIdentity")
              : (state?.currentUser.displayName ?? t("settings:header.fallbackParent"))}
          </p>
          {isSandboxFamily ? null : (
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {state?.currentUser.email ?? ""}
              {" · "}
              {isFounder
                ? t("settings:header.roleFounder")
                : isSuperAdmin
                  ? t("settings:header.roleSuperAdmin")
                  : isAdmin
                    ? t("settings:header.roleAdmin")
                    : t("settings:header.roleCaregiver")}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-border glass-slate px-4 py-3 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/5"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          {t("settings:apple.identity.logout")}
        </button>
        {/* Brand + build hint. The header carries the bear logo alone now, so
            the product name lives here as a quiet footer. */}
        <p className="pt-1 text-center text-sm text-muted-foreground">
          Elija OS · v{appVersion ?? import.meta.env.VITE_APP_VERSION ?? "0.0.0"}
        </p>
        {/* Same quiet legal footer as the Founder's Hub — small links, not
            settings rows, in demo and real accounts alike. */}
        <LegalFooterLinks bleed className="mt-6" />
      </footer>



      {/* ============ Brain Board drawer (root). Nested detail/pause drawers stack inside. ============ */}
      <BrainBoardModal open={boardOpen} onOpenChange={setBoardOpen} />

      {/* ============ Per-row drawers ============ */}
      <AdminConfigDrawer
        open={drawer === "child"}
        hue="violet"
        icon={User}
        onOpenChange={(o) => (o ? setDrawer("child") : close())}
        title={t("settings:drawers.childTitle")}
        headerAction={
          <CopyProfileButton
            onCopy={() => copyChildProfileRef.current?.()}
            label={t("settings:child.copy")}
          />
        }
      >
        <ChildProfilePanel
          getAccessToken={getAccessToken}
          registerCopy={(fn) => {
            copyChildProfileRef.current = fn;
          }}
        />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "family"}
        hue="violet"
        icon={Users}
        onOpenChange={(o) => (o ? setDrawer("family") : close())}
        title={t("settings:apple.rows.familyMembers")}
      >
        <FamilyMembersList
          getAccessToken={getAccessToken}
          isSuperAdmin={isSuperAdmin}
          currentUserId={state?.currentUser.id ?? null}
        />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "signInMethods"}
        hue="slate"
        icon={KeyRound}
        onOpenChange={(o) => (o ? setDrawer("signInMethods") : close())}
        title={t("settings:signInMethods.title")}
        description={t("settings:signInMethods.description")}
      >
        <SignInMethodsSection />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "appleHealth"}
        hue="rose"
        icon={HeartPulse}
        onOpenChange={(o) => (o ? setDrawer("appleHealth") : close())}
        title={t("settings:apple.rows.appleHealth")}
        headerAction={<BetaBadge />}
        bare
      >
        <AppleHealthIngestSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "privacyShield"}
        hue="green"
        icon={ShieldCheck}
        onOpenChange={(o) => (o ? setDrawer("privacyShield") : close())}
        title={t("settings:apple.rows.privacyShield")}
      >
        <PrivacyShieldPanel />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "drive"}
        hue="blue"
        icon={FolderInput}
        onOpenChange={(o) => (o ? setDrawer("drive") : close())}
        title={t("settings:apple.rows.drive")}
      >
        <DriveInboxSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "reminders"}
        hue="amber"
        icon={Bell}
        onOpenChange={(o) => (o ? setDrawer("reminders") : close())}
        title={t("settings:apple.rows.reminders")}
      >
        <DailyReminderSettingsSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "nightlyHr"}
        hue="violet"
        icon={Activity}
        onOpenChange={(o) => (o ? setDrawer("nightlyHr") : close())}
        title={t("settings:apple.rows.nightlyHr")}
      >
        <NightlyHrWatchdogToggle getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "autoLog"}
        hue="teal"
        icon={NotebookPen}
        onOpenChange={(o) => (o ? setDrawer("autoLog") : close())}
        title={t("settings:apple.rows.autoLog")}
      >
        <AutoLogSettingsSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "nightMode"}
        hue="violet"
        icon={Moon}
        onOpenChange={(o) => (o ? setDrawer("nightMode") : close())}
        title={t("settings:nightMode.title")}
        description={t("settings:nightMode.description")}
      >
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-semibold">{t("settings:nightMode.toggleLabel")}</span>
          <Switch
            checked={settings.enabled}
            onCheckedChange={(enabled) =>
              updateNightModeSettings({
                ...settings,
                enabled,
                updatedAt: new Date().toISOString(),
              })
            }
            aria-label={t("settings:nightMode.toggleLabel")}
          />
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {(["amber-lava", "sand-pendulum"] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() =>
                updateNightModeSettings({
                  ...settings,
                  enabledType: type,
                  updatedAt: new Date().toISOString(),
                })
              }
              className={`rounded-2xl border p-4 text-left transition-colors ${
                settings.enabledType === type
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground"
              }`}
            >
              <span className="block text-base font-semibold tracking-normal">
                {type === "amber-lava"
                  ? t("settings:nightMode.amberLava")
                  : t("settings:nightMode.sandPendulum")}
              </span>
              <span className="mt-1 block text-sm opacity-75">
                {type === "amber-lava"
                  ? t("settings:nightMode.amberLavaSub")
                  : t("settings:nightMode.sandPendulumSub")}
              </span>
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  setNightPreview(type);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    setNightPreview(type);
                  }
                }}
                className="focus-ring mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-current/30 px-4 text-sm font-semibold"
              >
                <Eye className="h-4 w-4" aria-hidden />
                {t("settings:nightMode.preview")}
              </span>
            </button>
          ))}
        </div>
        {nightPreview ? (
          <NightModePreview type={nightPreview} onClose={() => setNightPreview(null)} />
        ) : null}
        <div className="mt-5 space-y-3 rounded-2xl border border-border bg-background p-4">
          {(["start", "quiet", "card", "talker", "morning"] as const).map((k) => (
            <div key={k}>
              <p className="text-base font-semibold text-slate-800">
                {t(`settings:nightMode.explain.${k}Title`)}
              </p>
              <p className="mt-1 text-base leading-relaxed text-slate-700">
                {t(`settings:nightMode.explain.${k}`)}
              </p>
            </div>
          ))}
        </div>
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "aiCore"}
        hue="amber"
        icon={HandHeart}
        bare
        onOpenChange={(o) => (o ? setDrawer("aiCore") : close())}
        title={t("settings:apple.rows.aiCore")}
      >
        <AiCoreSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "locale"}
        hue="teal"
        icon={Globe}
        onOpenChange={(o) => (o ? setDrawer("locale") : close())}
        title={t("settings:apple.rows.locale")}
        description={t("common:languageDrawerHint")}
      >
        <LocaleToggleSection />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "branding"}
        hue="rose"
        icon={ImageIcon}
        onOpenChange={(o) => (o ? setDrawer("branding") : close())}
        title={t("settings:branding.title")}
        description={t("settings:branding.description")}
      >
        <BrandingSection
          getAccessToken={getAccessToken}
          isAdmin={isAdmin}
          familyId={state?.family.id ?? null}
        />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "resync"}
        hue="blue"
        icon={RefreshCw}
        onOpenChange={(o) => (o ? setDrawer("resync") : close())}
        title={t("settings:resync.title")}
        description={t("settings:resync.description")}
      >
        <button
          type="button"
          onClick={resyncDeviceSymbols}
          disabled={status === "saving"}
          className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          <CreditCard className="mr-2 h-4 w-4" aria-hidden />
          {t("settings:resync.button")}
        </button>
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "livePulse"}
        hue="rose"
        icon={Activity}
        onOpenChange={(o) => (o ? setDrawer("livePulse") : close())}
        title={t("settings:apple.rows.livePulse")}
      >
        <LivePulsePanel isSuperAdmin={isSuperAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "publicDemo"}
        hue="slate"
        icon={Share2}
        onOpenChange={(o) => (o ? setDrawer("publicDemo") : close())}
        title={t("settings:publicDemo.drawerTitle")}
        description={t("settings:publicDemo.description")}
      >
        <PublishDemoSnapshotSection getAccessToken={getAccessToken} isSuperAdmin={isFounder} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "standardRollout"}
        hue="slate"
        icon={PackagePlus}
        onOpenChange={(o) => (o ? setDrawer("standardRollout") : close())}
        title={t("settings:standardRollout.drawerTitle")}
        description={t("settings:standardRollout.description")}
      >
        <StandardActivityRolloutSection getAccessToken={getAccessToken} isFounder={isFounder} />
      </AdminConfigDrawer>

      {isFounder ? (
        <AdminConfigDrawer
          open={drawer === "translationStatus"}
          hue="teal"
          icon={Globe}
          onOpenChange={(o) => (o ? setDrawer("translationStatus") : close())}
          title={t("settings:translationStatus.drawerTitle")}
          description={t("settings:translationStatus.description")}
        >
          {drawer === "translationStatus" ? <TranslationStatusSection /> : null}
        </AdminConfigDrawer>
      ) : null}

      <AdminConfigDrawer
        open={drawer === "cms"}
        hue="slate"
        icon={FileText}
        onOpenChange={(o) => (o ? setDrawer("cms") : close())}
        title={t("settings:cms.drawerTitle")}
        description={t("settings:cms.description")}
      >
        <CmsAdminSection getAccessToken={getAccessToken} isSuperAdmin={isFounder} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "featureCatalog"}
        hue="slate"
        icon={LayoutGrid}
        onOpenChange={(o) => (o ? setDrawer("featureCatalog") : close())}
        title={t("settings:featureCatalog.drawerTitle")}
        description={t("settings:featureCatalog.description")}
      >
        <FeatureCatalogSection getAccessToken={getAccessToken} />
      </AdminConfigDrawer>

      {isFounder ? (
        <ServiceInboxDrawer
          open={drawer === "serviceInbox"}
          onOpenChange={(o) => (o ? setDrawer("serviceInbox") : close())}
        />
      ) : null}

      {isFounder ? (
        <AdminConfigDrawer
          open={drawer === "stripeLive"}
          hue="slate"
          icon={CreditCard}
          onOpenChange={(o) => (o ? setDrawer("stripeLive") : close())}
          title={t("settings:stripeLive.drawerTitle")}
          description={t("settings:stripeLive.description")}
        >
          <StripeGoLivePanel getAccessToken={getAccessToken} />
        </AdminConfigDrawer>
      ) : null}

      {isFounder ? (
        <AdminConfigDrawer
          open={drawer === "onboardingFunnel"}
          hue="slate"
          icon={Share2}
          onOpenChange={(o) => (o ? setDrawer("onboardingFunnel") : close())}
          title={t("settings:onboardingFunnel.drawerTitle")}
          description={t("settings:onboardingFunnel.description")}
        >
          <OnboardingFunnelBoard getAccessToken={getAccessToken} />
        </AdminConfigDrawer>
      ) : null}

      {isFounder ? (
        <AdminConfigDrawer
          open={drawer === "analytics"}
          hue="slate"
          icon={BarChart3}
          onOpenChange={(o) => (o ? setDrawer("analytics") : close())}
          title={t("settings:analytics.drawerTitle")}
          description={t("settings:analytics.description")}
        >
          <AnalyticsBoard getAccessToken={getAccessToken} />
        </AdminConfigDrawer>
      ) : null}

      <AdminConfigDrawer
        open={drawer === "privacy"}
        hue="green"
        icon={ShieldCheck}
        onOpenChange={(o) => (o ? setDrawer("privacy") : close())}
        title={t("settings:privacy.drawerTitle")}
        description={t("settings:privacy.drawerDescription")}
      >
        <DataPrivacySection
          getAccessToken={getAccessToken}
          isSuperAdmin={isSuperAdmin}
          isSandbox={isSandboxFamily}
        />
      </AdminConfigDrawer>
      <AdminConfigDrawer
        open={drawer === "security"}
        hue="green"
        icon={Lock}
        onOpenChange={(o) => (o ? setDrawer("security") : close())}
        title={t("settings:about.securityRowTitle")}
      >
        <SecurityTrustContent variant="drawer" />
      </AdminConfigDrawer>

      <PricingDrawer
        mode="admin"
        open={drawer === "pricing"}
        onOpenChange={(o) => (o ? setDrawer("pricing") : close())}
      />
      <GuaranteeDrawer
        open={drawer === "guarantee"}
        onOpenChange={(o) => (o ? setDrawer("guarantee") : close())}
      />
    </section>
  );
}
