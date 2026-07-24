import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Bell,
  Check,
  Copy,
  CreditCard,
  FolderInput,
  Globe,
  HeartPulse,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Moon,
  RefreshCw,
  Share2,
  ShieldAlert,
  Users,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { Switch } from "@/components/ui/switch";

import { AiCoreSection } from "@/components/admin/AiCoreSection";
import { AppleHealthIngestSection } from "@/components/admin/AppleHealthIngestSection";
import { BrandingSection } from "@/components/admin/BrandingSection";
import { ChildProfilePanel } from "@/components/admin/ChildProfilePanel";
import { DailyReminderSettingsSection } from "@/components/admin/DailyReminderSettingsSection";
import { DriveInboxSection } from "@/components/admin/DriveInboxSection";
import { FamilyMembersList } from "@/components/admin/FamilyMembersList";
import { LocaleToggleSection } from "@/components/admin/LocaleToggleSection";
import { NightlyHrWatchdogToggle } from "@/components/admin/NightlyHrWatchdogToggle";

import { SettingsGroup } from "@/components/admin/settings/SettingsGroup";
import { SettingsRow } from "@/components/admin/settings/SettingsRow";
import { BrainBoardLauncherCard } from "@/components/admin/settings/BrainBoardLauncherCard";
import { BrainBoardDrawer } from "@/components/admin/settings/BrainBoardDrawer";
import { LivePulsePanel } from "@/components/admin/settings/LivePulsePanel";
import { PublishDemoSnapshotSection } from "@/components/admin/PublishDemoSnapshotSection";

import { DEFAULT_NIGHT_MODE_SETTINGS, type NightModeSettings } from "@/types/elija";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { getAdminSettings, saveElijaDevicePin } from "@/server/adminSettings.functions";
import { saveNightModeSettings } from "@/server/familySettings.functions";
import { forceResyncDeviceSymbols } from "@/server/adminMaintenance.functions";
import { getMasterPinStatusFn, updateMasterPinFn } from "@/server/adminPinAuth.functions";

export const Route = createFileRoute("/admin/settings")({ component: AdminSettings });

type TeamRole = "admin" | "caregiver";
type SettingsState = {
  currentUser: {
    id: string;
    email: string;
    displayName: string;
    role: TeamRole;
    isSuperAdmin: boolean;
  };
  family: { id: string; name: string };
  aiName: string;
  device: { id: string; deviceName: string; pinLastUpdatedAt: string } | null;
};

type DrawerKey =
  | null
  | "child"
  | "family"
  | "devicePin"
  | "masterPin"
  | "appleHealth"
  | "drive"
  | "reminders"
  | "nightlyHr"
  | "nightMode"
  | "aiCore"
  | "locale"
  | "branding"
  | "resync"
  | "livePulse"
  | "publicDemo";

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
  const { t } = useTranslation(["settings", "common"]);
  const getSettings = useServerFn(getAdminSettings);
  const savePin = useServerFn(saveElijaDevicePin);
  const getMasterPinStatus = useServerFn(getMasterPinStatusFn);
  const updateMasterPin = useServerFn(updateMasterPinFn);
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
        liveKidViewSettings?.nightModeSettings.wakeUpTime ??
        DEFAULT_NIGHT_MODE_SETTINGS.wakeUpTime,
      updatedAt: DEFAULT_NIGHT_MODE_SETTINGS.updatedAt,
    }),
    [liveKidViewSettings],
  );

  const [state, setState] = useState<SettingsState | null>(null);
  const [settings, setSettings] = useState<NightModeSettings>(liveNightMode);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [newMasterPin, setNewMasterPin] = useState("");
  const [confirmMasterPin, setConfirmMasterPin] = useState("");
  const [masterPinStatus, setMasterPinStatus] = useState<{
    configured: boolean;
    source: "db" | "bootstrap" | "none";
    email: string | null;
    updatedAt: string | null;
  } | null>(null);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("");
  const [masterPinMessage, setMasterPinMessage] = useState("");
  const [boardOpen, setBoardOpen] = useState(false);
  const [drawer, setDrawer] = useState<DrawerKey>(null);
  const copyChildProfileRef = useRef<() => void>(() => {});

  useEffect(() => setSettings(liveNightMode), [liveNightMode]);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const accessToken = await getAccessToken();
        const [result, masterPin] = await Promise.all([
          getSettings({ data: { accessToken } }),
          getMasterPinStatus({ data: { accessToken } }).catch(() => null),
        ]);
        if (!mounted) return;
        setState(result as SettingsState);
        if (masterPin) setMasterPinStatus(masterPin);
        setStatus("idle");
      } catch {
        if (mounted) setStatus("error");
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [getSettings, getMasterPinStatus]);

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

  async function updatePin() {
    if (!/^\d{4}$/.test(pin) || pin !== confirmPin) {
      setMessage(t("settings:devicePin.mismatch"));
      setStatus("error");
      return;
    }
    setStatus("saving");
    try {
      const result = await savePin({ data: { accessToken: await getAccessToken(), pin } });
      setState(result as SettingsState);
      setPin("");
      setConfirmPin("");
      setMessage(t("settings:devicePin.updated"));
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1000);
    } catch {
      setMessage(t("settings:devicePin.updateFailed"));
      setStatus("error");
    }
  }

  async function rotateMasterPin() {
    if (!/^\d{6}$/.test(newMasterPin) || newMasterPin !== confirmMasterPin) {
      setMasterPinMessage(t("settings:masterPin.mismatch"));
      return;
    }
    setStatus("saving");
    setMasterPinMessage("");
    try {
      const accessToken = await getAccessToken();
      await updateMasterPin({ data: { accessToken, newPin: newMasterPin } });
      const refreshed = await getMasterPinStatus({ data: { accessToken } });
      setMasterPinStatus(refreshed);
      setNewMasterPin("");
      setConfirmMasterPin("");
      setMasterPinMessage(t("settings:masterPin.updated"));
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1000);
    } catch (rotateError) {
      const msg = rotateError instanceof Error ? rotateError.message : String(rotateError);
      setMasterPinMessage(
        msg.includes("admin-role-required")
          ? t("settings:masterPin.adminOnly")
          : t("settings:masterPin.updateFailed"),
      );
      setStatus("error");
    }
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
  const close = () => setDrawer(null);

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

      {/* ============ TOP BANNER — Medo Hub (Brain Board, Pause, KI-Kern, Kinderprofil, Live-Puls) ============ */}
      <BrainBoardLauncherCard
        onOpenBoard={() => setBoardOpen(true)}
        onOpenAiCore={() => setDrawer("aiCore")}
        onOpenChildProfile={() => setDrawer("child")}
        onOpenLivePulse={() => setDrawer("livePulse")}
      />

      {/* ============ GROUP: Familie & Geräte ============ */}
      <SettingsGroup title={t("settings:apple.groups.familyDevices")}>
        <SettingsRow
          icon={Users}
          title={t("settings:apple.rows.familyMembers")}
          onClick={() => setDrawer("family")}
        />
        {isAdmin ? (
          <SettingsRow
            icon={KeyRound}
            title={t("settings:apple.rows.devicePin")}
            subtitle={
              state?.device?.pinLastUpdatedAt
                ? t("settings:devicePin.lastChanged", {
                    date: new Date(state.device.pinLastUpdatedAt).toLocaleDateString(),
                  })
                : undefined
            }
            onClick={() => setDrawer("devicePin")}
          />
        ) : null}
        {isAdmin ? (
          <SettingsRow
            icon={ShieldAlert}
            title={t("settings:apple.rows.masterPin")}
            onClick={() => setDrawer("masterPin")}
          />
        ) : null}
      </SettingsGroup>

      {/* ============ GROUP: Datenquellen ============ */}
      <SettingsGroup title={t("settings:apple.groups.dataSources")}>
        <SettingsRow
          icon={HeartPulse}
          title={t("settings:apple.rows.appleHealth")}
          onClick={() => setDrawer("appleHealth")}
        />
        <SettingsRow
          icon={FolderInput}
          title={t("settings:apple.rows.drive")}
          onClick={() => setDrawer("drive")}
        />
        <SettingsRow
          icon={Bell}
          title={t("settings:apple.rows.reminders")}
          onClick={() => setDrawer("reminders")}
        />
        <SettingsRow
          icon={Activity}
          title={t("settings:apple.rows.nightlyHr")}
          onClick={() => setDrawer("nightlyHr")}
        />
        <SettingsRow
          icon={Moon}
          title={t("settings:apple.rows.nightMode")}
          onClick={() => setDrawer("nightMode")}
        />
      </SettingsGroup>

      {/* ============ GROUP: Erscheinungsbild ============ */}
      <SettingsGroup title={t("settings:apple.groups.appearance")}>
        <SettingsRow
          icon={Globe}
          title={t("settings:apple.rows.locale")}
          onClick={() => setDrawer("locale")}
        />
        <SettingsRow
          icon={ImageIcon}
          title={t("settings:apple.rows.branding")}
          onClick={() => setDrawer("branding")}
        />
        {isAdmin ? (
          <SettingsRow
            icon={RefreshCw}
            title={t("settings:apple.rows.resync")}
            onClick={() => setDrawer("resync")}
          />
        ) : null}
      </SettingsGroup>

      {isSuperAdmin ? (
        <SettingsGroup title={t("settings:publicDemo.groupTitle")}>
          <SettingsRow
            icon={Share2}
            title={t("settings:publicDemo.rowTitle")}
            subtitle={t("settings:publicDemo.rowSubtitle")}
            onClick={() => setDrawer("publicDemo")}
          />
        </SettingsGroup>
      ) : null}

      {/* ============ IDENTITY FOOTER (bottom of page) ============ */}
      <footer className="space-y-3 pt-4">
        <div className="rounded-2xl border border-border bg-card px-4 py-4">
          <p className="text-sm font-semibold text-foreground">
            {state?.currentUser.displayName ?? t("settings:header.fallbackParent")}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {state?.currentUser.email ?? ""}
            {" · "}
            {isSuperAdmin
              ? t("settings:header.roleSuperAdmin")
              : isAdmin
                ? t("settings:header.roleAdmin")
                : t("settings:header.roleCaregiver")}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/5"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          {t("settings:apple.identity.logout")}
        </button>
      </footer>

      {/* ============ Brain Board drawer (root). Nested detail/pause drawers stack inside. ============ */}
      <BrainBoardDrawer open={boardOpen} onOpenChange={setBoardOpen} />

      {/* ============ Per-row drawers ============ */}
      <AdminConfigDrawer
        open={drawer === "child"}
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
        open={drawer === "devicePin"}
        onOpenChange={(o) => (o ? setDrawer("devicePin") : close())}
        title={t("settings:devicePin.title")}
        description={t("settings:devicePin.description")}
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder={t("settings:devicePin.newPin")}
            className="h-12 rounded-2xl border border-border bg-background px-4 text-base font-semibold text-foreground outline-none focus:border-primary"
          />
          <input
            inputMode="numeric"
            maxLength={4}
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder={t("settings:devicePin.confirmPin")}
            className="h-12 rounded-2xl border border-border bg-background px-4 text-base font-semibold text-foreground outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={updatePin}
            disabled={status === "saving"}
            className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {t("settings:devicePin.save")}
          </button>
        </div>
        {state?.device?.pinLastUpdatedAt ? (
          <p className="mt-4 text-xs text-muted-foreground">
            {t("settings:devicePin.lastChanged", {
              date: new Date(state.device.pinLastUpdatedAt).toLocaleString(),
            })}
          </p>
        ) : null}
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "masterPin"}
        onOpenChange={(o) => (o ? setDrawer("masterPin") : close())}
        title={t("settings:masterPin.title")}
        description={t("settings:masterPin.description")}
      >
        <p className="text-xs text-muted-foreground">
          {masterPinStatus
            ? masterPinStatus.source === "db"
              ? masterPinStatus.updatedAt
                ? t("settings:masterPin.activeWithDate", {
                    email: masterPinStatus.email ?? t("settings:masterPin.fallbackEmail"),
                    date: new Date(masterPinStatus.updatedAt).toLocaleString(),
                  })
                : t("settings:masterPin.active", {
                    email: masterPinStatus.email ?? t("settings:masterPin.fallbackEmail"),
                  })
              : masterPinStatus.source === "bootstrap"
                ? t("settings:masterPin.bootstrap")
                : t("settings:masterPin.notConfigured")
            : t("settings:masterPin.loading")}
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input
            inputMode="numeric"
            maxLength={6}
            value={newMasterPin}
            onChange={(e) => setNewMasterPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder={t("settings:masterPin.newPin")}
            className="h-12 rounded-2xl border border-border bg-background px-4 text-base font-semibold text-foreground outline-none focus:border-primary"
          />
          <input
            inputMode="numeric"
            maxLength={6}
            value={confirmMasterPin}
            onChange={(e) => setConfirmMasterPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder={t("settings:masterPin.confirmPin")}
            className="h-12 rounded-2xl border border-border bg-background px-4 text-base font-semibold text-foreground outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={rotateMasterPin}
            disabled={status === "saving"}
            className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {t("settings:masterPin.save")}
          </button>
        </div>
        {masterPinMessage ? (
          <p
            className={`mt-3 text-xs ${
              masterPinMessage === t("settings:masterPin.updated")
                ? "text-muted-foreground"
                : "text-destructive"
            }`}
          >
            {masterPinMessage}
          </p>
        ) : null}
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "appleHealth"}
        onOpenChange={(o) => (o ? setDrawer("appleHealth") : close())}
        title={t("settings:apple.rows.appleHealth")}
      >
        <AppleHealthIngestSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "drive"}
        onOpenChange={(o) => (o ? setDrawer("drive") : close())}
        title={t("settings:apple.rows.drive")}
      >
        <DriveInboxSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "reminders"}
        onOpenChange={(o) => (o ? setDrawer("reminders") : close())}
        title={t("settings:apple.rows.reminders")}
      >
        <DailyReminderSettingsSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "nightlyHr"}
        onOpenChange={(o) => (o ? setDrawer("nightlyHr") : close())}
        title={t("settings:apple.rows.nightlyHr")}
      >
        <NightlyHrWatchdogToggle getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "nightMode"}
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
            </button>
          ))}
        </div>
        <label
          className="mt-5 block text-sm font-semibold text-muted-foreground"
          htmlFor="wake-time"
        >
          {t("settings:nightMode.wakeUpTime")}
        </label>
        <div className="mt-2">
          <NumberDrawerField
            variant="time"
            value={settings.wakeUpTime}
            onChange={(v) =>
              updateNightModeSettings({
                ...settings,
                wakeUpTime: (v as string) ?? settings.wakeUpTime,
                updatedAt: new Date().toISOString(),
              })
            }
            triggerClassName="h-12 rounded-2xl border-border bg-background px-4"
          />
        </div>
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "aiCore"}
        onOpenChange={(o) => (o ? setDrawer("aiCore") : close())}
        title={t("settings:apple.rows.aiCore")}
      >
        <AiCoreSection getAccessToken={getAccessToken} isAdmin={isAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "locale"}
        onOpenChange={(o) => (o ? setDrawer("locale") : close())}
        title={t("settings:apple.rows.locale")}
      >
        <LocaleToggleSection />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "branding"}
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
        onOpenChange={(o) => (o ? setDrawer("livePulse") : close())}
        title={t("settings:apple.rows.livePulse")}
      >
        <LivePulsePanel isSuperAdmin={isSuperAdmin} />
      </AdminConfigDrawer>

      <AdminConfigDrawer
        open={drawer === "publicDemo"}
        onOpenChange={(o) => (o ? setDrawer("publicDemo") : close())}
        title={t("settings:publicDemo.drawerTitle")}
        description={t("settings:publicDemo.description")}
      >
        <PublishDemoSnapshotSection
          getAccessToken={getAccessToken}
          isSuperAdmin={isSuperAdmin}
        />
      </AdminConfigDrawer>
    </section>
  );
}
