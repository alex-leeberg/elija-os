/**
 * "Medo Hub" — Apple-ID-style top banner for the Settings page.
 *
 * Stacks five rows (divide-y) in one rounded card:
 *   1. Brain Board launcher (bear-with-heart logo + cost + region count)
 *   2. KI pausieren (opens MasterPauseDrawer; no inline toggle)
 *   3. KI-Kern (Persona & Directive)
 *   4. Kinderprofil
 *   5. Live-Puls
 *
 * Reads the same `getBrainBoardStateFn` snapshot the Brain Board itself
 * uses — no new server functions.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Activity, HandHeart, ChevronRight, Fish, Moon, ShieldCheck, Sunrise, User } from "lucide-react";
import { useHeaderChildProfile } from "@/components/shell/KidViewAvatarButton";
import { lightHueClass, type LightHue } from "@/components/ui/light-drawer";

import { Skeleton } from "@/components/ui/skeleton";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useBrandLogo } from "@/lib/branding/useBrandLogo";
import { getBrainBoardStateFn, type BrainBoardState } from "@/server/brainBoard.functions";
import { MasterPauseDrawer } from "@/components/admin/settings/MasterPauseDrawer";
import { WalletTopUpDrawer } from "@/components/admin/settings/WalletTopUpDrawer";
import { cn } from "@/lib/utils";
import { monthlyBurnFish } from "@elija-os/core/pricing/burnRate";
import { formatBerlinDateTime } from "@/lib/brain/brainBoardPresentation";

const INDEFINITE_ISO = "2999-12-31T00:00:00.000Z";

function Row({
  iconNode,
  title,
  subtitle,
  trailing,
  onClick,
}: {
  iconNode: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-white/50 active:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <span className="shrink-0">{iconNode}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold text-slate-900">{title}</span>
        {subtitle ? (
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{subtitle}</span>
        ) : null}
      </span>
      {trailing ?? (
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground/60" aria-hidden />
      )}
    </button>
  );
}

function TintedIcon({ tone = "slate", children }: { tone?: LightHue; children: React.ReactNode }) {
  return (
    <span aria-hidden className={cn("settings-hue-chip inline-flex h-11 w-11 items-center justify-center rounded-2xl", lightHueClass(tone))}>
      {children}
    </span>
  );
}

export function BrainBoardLauncherCard({
  onOpenBoard,
  onOpenAiCore,
  onOpenChildProfile,
  onOpenLivePulse,
  onOpenPrivacyShield,
}: {
  onOpenBoard: () => void;
  onOpenAiCore: () => void;
  onOpenChildProfile: () => void;
  onOpenLivePulse: () => void;
  onOpenPrivacyShield: () => void;
}) {
  const child = useHeaderChildProfile();
  const { t, i18n } = useTranslation(["settings", "brainboard"]);
  const { familyId } = useAdminFamilyId();
  const getState = useServerFn(getBrainBoardStateFn);
  const brandLogo = useBrandLogo();
  const [state, setState] = useState<BrainBoardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const s = await getState({ data: { accessToken } });
      setState(s);
    } catch (err) {
      console.warn("brain-board banner failed:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!familyId) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familyId]);

  if (loading && !state) {
    return (
      <section className="rounded-3xl border border-border glass-slate p-5">
        <Skeleton className="h-32 w-full" />
      </section>
    );
  }
  if (!state) return null;

  const isPaused = !!state.aiPausedUntil && new Date(state.aiPausedUntil).getTime() > Date.now();
  const isIndefinite = !!state.aiPausedUntil && state.aiPausedUntil >= INDEFINITE_ISO.slice(0, 4);
  const fishBalance = state.fishBalance ?? 0;
  const fishFormatted = fishBalance.toLocaleString(i18n.language || "de-DE");
  const moduleCount = state.modules.filter((m) => m.category !== "roadmap").length;
  // Burn rate ≠ balance: this is what the active premium modules cost per
  // month. The balance lives one row below, in "Fisch einwerfen".
  const burnFish = monthlyBurnFish(state.modules);
  const burnFormatted = burnFish.toLocaleString(i18n.language || "de-DE");

  const pauseSubtitle = isPaused
    ? isIndefinite
      ? t("settings:apple.banner.pauseIndefiniteSub")
      : t("settings:apple.banner.pauseTimedSub", {
          until: formatBerlinDateTime(state.aiPausedUntil, i18n.language) ?? "—",
        })
    : t("settings:apple.banner.pauseActiveSub");

  return (
    <>
      <section className="settings-card-surface overflow-hidden rounded-3xl divide-y divide-slate-300/50">
        {/* 1. Brain Board launcher — bear-with-heart logo */}
        <div className="agent-launcher-row">
          <span className="agent-launcher-dots" aria-hidden><i /><i /><i /><i /></span>
        <Row
          iconNode={
            <span className="flex h-10 w-10 overflow-hidden rounded-xl border border-brain-wallet-border bg-brain-wallet-chip-strong shadow-sm">
              <img src={brandLogo} alt="" className="h-full w-full object-cover" aria-hidden />
            </span>
          }
          title={t("settings:apple.banner.openBrainBoard")}
          subtitle={
            <span className="inline-flex items-center gap-2">
              <span className="hidden md:inline">
                {t("settings:apple.banner.openBrainBoardSub", {
                  count: moduleCount,
                })}
              </span>
              <span className="md:hidden">
                {t("settings:apple.banner.openBrainBoardSubShort", {
                  count: moduleCount,
                })}
              </span>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-sm font-semibold",
                  isPaused
                    ? "bg-slate-500/10 text-slate-600"
                    : burnFish > 0
                      ? "bg-sky-500/10 text-sky-700"
                      : "bg-slate-500/10 text-slate-600",
                )}
              >
                {isPaused ? (
                  t("brainboard:pause.pill")
                ) : (
                  <>
                    <span aria-hidden className="hidden md:inline">🐟</span>
                    <span className="hidden md:inline">{t("brainboard:card.burnRate", { value: burnFormatted })}</span>
                    <span className="md:hidden">{t("brainboard:card.burnRateShort", { value: burnFormatted })}</span>
                  </>
                )}
              </span>
            </span>
          }
          onClick={onOpenBoard}
        />
        </div>

        {/* 2. KI pausieren — super-admin only */}
        {state.isSuperAdmin ? (
          <Row
            iconNode={
              <TintedIcon tone={isPaused ? "violet" : "slate"}>
                {isPaused ? (
                  <Sunrise className="h-5 w-5" aria-hidden />
                ) : (
                  <Moon className="h-5 w-5" aria-hidden />
                )}
              </TintedIcon>
            }
            title={
              isPaused
                ? t("settings:apple.banner.resumeTitle")
                : t("settings:apple.banner.pauseTitle")
            }
            subtitle={pauseSubtitle}
            onClick={() => setPauseOpen(true)}
          />
        ) : null}

        {/* 2b. Fisch einwerfen — wallet top-up */}
        <Row
          iconNode={
            <TintedIcon tone="blue">
              <Fish className="h-5 w-5" aria-hidden />
            </TintedIcon>
          }
          title={t("brainboard:wallet.rowTitle")}
          subtitle={t("brainboard:wallet.rowSubtitle", {
            fish: fishFormatted,
          })}
          onClick={() => setWalletOpen(true)}
        />

        {/* 3. KI-Kern */}
        <Row
          iconNode={
            <TintedIcon tone="amber">
              <HandHeart className="h-5 w-5" aria-hidden />
            </TintedIcon>
          }
          title={t("settings:apple.rows.aiCore")}
          onClick={onOpenAiCore}
        />

        {/* Kinderprofil — the child's round photo; it travels with every AI call. */}
        <Row
          iconNode={
            child.photoUrl ? (
              <img src={child.photoUrl} alt="" aria-hidden className="h-11 w-11 rounded-full object-cover ring-2 ring-white shadow-sm" />
            ) : (
              <TintedIcon tone="violet">
                <User className="h-5 w-5" aria-hidden />
              </TintedIcon>
            )
          }
          title={t("settings:apple.rows.childProfile")}
          subtitle={child.name ?? undefined}
          onClick={onOpenChildProfile}
        />

        {/* 5. Live-Puls */}
        <Row
          iconNode={
            <TintedIcon tone="rose">
              <Activity className="h-5 w-5" aria-hidden />
            </TintedIcon>
          }
          title={t("settings:apple.rows.livePulse")}
          onClick={onOpenLivePulse}
        />

        {/* KI-Datenschutzschild */}
        <Row
          iconNode={
            <TintedIcon tone="green">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </TintedIcon>
          }
          title={t("settings:apple.rows.privacyShield")}
          onClick={onOpenPrivacyShield}
        />
      </section>

      <MasterPauseDrawer
        open={pauseOpen}
        onOpenChange={setPauseOpen}
        pausedUntil={state.aiPausedUntil}
        fishBalance={fishBalance}
        onChanged={() => void load()}
      />
      <WalletTopUpDrawer
        open={walletOpen}
        onOpenChange={setWalletOpen}
        fishBalance={fishBalance}
        isFounder={state.isFounder}
        onGranted={() => void load()}
      />
    </>
  );
}
