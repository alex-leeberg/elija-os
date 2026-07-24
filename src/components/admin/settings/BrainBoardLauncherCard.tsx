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
import {
  Activity,
  Brain,
  ChevronRight,
  Fish,
  Pause,
  Play,
  User,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useBrandLogo } from "@/lib/branding/useBrandLogo";
import {
  getBrainBoardStateFn,
  type BrainBoardState,
} from "@/server/brainBoard.functions";
import { MasterPauseDrawer } from "@/components/admin/settings/MasterPauseDrawer";
import { WalletTopUpDrawer } from "@/components/admin/settings/WalletTopUpDrawer";
import { cn } from "@/lib/utils";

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
      className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-accent/40 active:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <span className="shrink-0">{iconNode}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">
          {title}
        </span>
        {subtitle ? (
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </span>
      {trailing ?? (
        <ChevronRight
          className="h-5 w-5 shrink-0 text-muted-foreground/60"
          aria-hidden
        />
      )}
    </button>
  );
}

function TintedIcon({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-xl",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function BrainBoardLauncherCard({
  onOpenBoard,
  onOpenAiCore,
  onOpenChildProfile,
  onOpenLivePulse,
}: {
  onOpenBoard: () => void;
  onOpenAiCore: () => void;
  onOpenChildProfile: () => void;
  onOpenLivePulse: () => void;
}) {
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
      <section className="rounded-3xl border border-border bg-card p-5">
        <Skeleton className="h-32 w-full" />
      </section>
    );
  }
  if (!state) return null;

  const isPaused =
    !!state.aiPausedUntil &&
    new Date(state.aiPausedUntil).getTime() > Date.now();
  const isIndefinite =
    !!state.aiPausedUntil && state.aiPausedUntil >= INDEFINITE_ISO.slice(0, 4);
  const fishBalance = state.fishBalance ?? 0;
  const fishFormatted = fishBalance.toLocaleString(i18n.language || "de-DE");
  const moduleCount = state.modules.filter(
    (m) => m.category !== "roadmap",
  ).length;

  const pauseSubtitle = isPaused
    ? isIndefinite
      ? t("settings:apple.banner.pauseIndefiniteSub")
      : t("settings:apple.banner.pauseTimedSub", {
          until: new Date(state.aiPausedUntil!).toLocaleString(),
        })
    : t("settings:apple.banner.pauseActiveSub");

  return (
    <>
      <section className="overflow-hidden rounded-3xl border border-border bg-card divide-y divide-border/60">
        {/* 1. Brain Board launcher — bear-with-heart logo */}
        <Row
          iconNode={
            <span className="flex h-10 w-10 overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
              <img
                src={brandLogo}
                alt=""
                className="h-full w-full object-cover"
                aria-hidden
              />
            </span>
          }
          title={t("settings:apple.banner.openBrainBoard")}
          subtitle={
            <span className="inline-flex items-center gap-2">
              <span>
                {t("settings:apple.banner.openBrainBoardSub", {
                  count: moduleCount,
                })}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                <span aria-hidden>🐟</span>
                {t("brainboard:card.fishSuffix", { value: fishFormatted })}
              </span>
            </span>
          }
          onClick={onOpenBoard}
        />

        {/* 2. KI pausieren — super-admin only */}
        {state.isSuperAdmin ? (
          <Row
            iconNode={
              <TintedIcon
                className={cn(
                  isPaused
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
                )}
              >
                {isPaused ? (
                  <Pause className="h-5 w-5" aria-hidden />
                ) : (
                  <Play className="h-5 w-5" aria-hidden />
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
            <TintedIcon className="bg-sky-500/15 text-sky-600 dark:text-sky-300">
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
            <TintedIcon className="bg-primary/10 text-primary">
              <Brain className="h-5 w-5" aria-hidden />
            </TintedIcon>
          }
          title={t("settings:apple.rows.aiCore")}
          onClick={onOpenAiCore}
        />

        {/* 4. Kinderprofil */}
        <Row
          iconNode={
            <TintedIcon className="bg-primary/10 text-primary">
              <User className="h-5 w-5" aria-hidden />
            </TintedIcon>
          }
          title={t("settings:apple.rows.childProfile")}
          onClick={onOpenChildProfile}
        />

        {/* 5. Live-Puls */}
        <Row
          iconNode={
            <TintedIcon className="bg-primary/10 text-primary">
              <Activity className="h-5 w-5" aria-hidden />
            </TintedIcon>
          }
          title={t("settings:apple.rows.livePulse")}
          onClick={onOpenLivePulse}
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
        isSuperAdmin={state.isSuperAdmin}
        onGranted={() => void load()}
      />
    </>
  );
}
