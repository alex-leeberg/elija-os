import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { MessageCircle, Palette, Repeat, Shapes, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { LibraryDrawer } from "@/components/admin/symbols/LibraryDrawer";
import { TalkSymbolsDrawer } from "@/components/admin/talk/TalkSymbolsDrawer";
import { VoiceCockpitDrawer } from "@/components/admin/voice/VoiceCockpitDrawer";
import type { LibrarySection } from "@/components/admin/symbols/SymbolsWorkbench";
import { PlanHubBanner, PlanHubTile, originOf } from "@/components/admin/plan/PlanHubTiles";
import { PlanHorizonCard, toneForOffset, type OpenPlanDay } from "@/components/admin/plan/PlanHorizonCard";
import { PlanTemplatesCard } from "@/components/admin/plan/PlanTemplatesCard";
import { PlanDayOverlay } from "@/components/admin/plan/PlanDayOverlay";
import { TemplateLearningDrawer } from "@/components/admin/templateLearning/TemplateLearningDrawer";
import { FullscreenModal } from "@/components/ui/fullscreen-modal";
import { AdminTemplates } from "@/routes/admin.plan.templates";

import { useSavedRoutines } from "@/lib/admin/useSavedRoutines";
import { pickDiverseSetPreviews } from "@elija-os/core/symbols/diversePreviews";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useElijaDayKey } from "@/lib/planner/useElijaDayKey";
import { getAdminSymbols } from "@/server/adminSymbols.functions";
import { listDayTemplatesV2Fn } from "@/server/plannerSync.functions";
import { getPlanHorizonFn } from "@/server/templateLearning.functions";
import type { HorizonDay } from "@/server/planHorizon.server";
import { PlanHubRouteSkeleton } from "@/components/shell/AdminRouteSkeleton";

export const Route = createFileRoute("/admin/plan/")({ component: PlanHub });

type SymbolsSummary = {
  concepts: { id: string }[];
  symbolSets: {
    id: string;
    name: string;
    isActive: boolean;
    isSystem?: boolean;
    visibility?: string;
    updatedAt?: string | null;
    previewAssets?: {
      id: string;
      conceptId: string;
      label: string;
      signedUrl: string | null;
      altText?: string | null;
    }[];
  }[];
};

/** Horizon: tomorrow and the day after as tiles, three more as quick picks in "other day". */
const HORIZON_DAYS = 5;

function PlanHub() {
  const { t } = useTranslation(["planner", "symbols", "nav"]);
  const loadSymbols = useServerFn(getAdminSymbols);
  const loadTemplates = useServerFn(listDayTemplatesV2Fn);
  const loadHorizon = useServerFn(getPlanHorizonFn);
  const { routines } = useSavedRoutines();
  const todayIso = useElijaDayKey();

  const [symbols, setSymbols] = useState<SymbolsSummary | null>(null);
  const [templateCount, setTemplateCount] = useState<number | null>(null);
  const [horizon, setHorizon] = useState<HorizonDay[] | null>(null);
  const [autoPrepare, setAutoPrepare] = useState(true);
  const [librarySection, setLibrarySection] = useState<LibrarySection | null>(null);
  const [openDay, setOpenDay] = useState<OpenPlanDay | null>(null);
  const [templatesOrigin, setTemplatesOrigin] = useState<{ x: number; y: number } | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [learningOpen, setLearningOpen] = useState(false);
  const [talkOpen, setTalkOpen] = useState(false);
  const [voiceCockpitOpen, setVoiceCockpitOpen] = useState(false);

  const refreshHorizon = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const result = await loadHorizon({ data: { accessToken, days: HORIZON_DAYS } }).catch(() => null);
    if (result) {
      setHorizon(result.days);
      setAutoPrepare(result.autoPrepare);
    }
  }, [loadHorizon]);

  useEffect(() => {
    let active = true;
    (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const [symbolsResult, templatesResult, horizonResult] = await Promise.all([
        loadSymbols({ data: { accessToken } }).catch(() => null),
        loadTemplates({ data: { accessToken } }).catch(() => null),
        loadHorizon({ data: { accessToken, days: HORIZON_DAYS } }).catch(() => null),
      ]);
      if (!active) return;
      if (symbolsResult) setSymbols(symbolsResult as unknown as SymbolsSummary);
      setTemplateCount(Array.isArray(templatesResult) ? templatesResult.length : 0);
      setHorizon(horizonResult?.days ?? []);
      if (horizonResult) setAutoPrepare(horizonResult.autoPrepare);
    })();
    return () => {
      active = false;
    };
    // The horizon moves with the Elija day (03:00 rollover).
  }, [loadSymbols, loadTemplates, loadHorizon, todayIso]);

  const activeSet = symbols?.symbolSets.find((set) => set.isActive) ?? null;
  // Marketplace feel: one symbol per set, across sets — no extra DB read,
  // the payload already carries per-set preview artwork.
  const previewTiles = useMemo(() => pickDiverseSetPreviews(symbols?.symbolSets ?? [], 4), [symbols]);
  const activeRoutines = routines.filter((routine) => !routine.is_archived).length;

  const loading = symbols === null && templateCount === null && horizon === null;
  if (loading) return <PlanHubRouteSkeleton />;

  const openPlanDay = (d: OpenPlanDay) => {
    // A day picked in the calendar keeps the colour of its place on the horizon.
    const offset = horizon?.find((h) => h.date === d.date)?.offset;
    setOpenDay({ ...d, tone: offset ? toneForOffset(offset) : d.tone });
  };

  return (
    <section className="space-y-2.5 pt-1 pb-32">
      {/* No page header: the app nav already says "Plan" — start with content. */}
      <PlanHorizonCard days={horizon} autoPrepare={autoPrepare} newFamily={templateCount === 0} onOpenDay={openPlanDay} />

      {/* Planning is a focused task: each day opens over the hub, grows out of
          its tile and closes with one X. */}
      <PlanDayOverlay
        day={openDay}
        onClose={() => {
          setOpenDay(null);
          void refreshHorizon();
        }}
      />

      {/* Templates + the two helpers that keep them current, in one box. */}
      <PlanTemplatesCard
        templateCount={templateCount}
        onOpenTemplates={(e) => {
          setTemplatesOrigin(originOf(e.currentTarget));
          setTemplatesOpen(true);
        }}
        onOpenLearning={() => setLearningOpen(true)}
      />

      <FullscreenModal
        open={templatesOpen}
        onOpenChange={(open) => {
          setTemplatesOpen(open);
          if (!open) void refreshHorizon();
        }}
        title={t("planner:templates.title")}
        origin={templatesOrigin}
        contentClassName="theme-default plan-horizon-later [--planner-sticky-top:0px]"
        headerClassName="plan-day-header border-b-0"
        titleClassName="text-2xl font-bold"
        closeClassName="plan-day-close"
      >
        <div className="px-3 pb-24 pt-2">{templatesOpen ? <AdminTemplates embedded /> : null}</div>
      </FullscreenModal>

      <div className="grid grid-cols-2 gap-2.5">
        <PlanHubTile
          icon={Shapes}
          hue="green"
          title={t("planner:hub.activitiesTitle")}
          subtitle={symbols ? t("planner:hub.activitiesSubtitle", { count: symbols.concepts.length }) : undefined}
          loading={!symbols}
          onClick={() => setLibrarySection("activities")}
        />
        <PlanHubTile
          icon={Repeat}
          hue="amber"
          title={t("planner:hub.routinesTitle")}
          subtitle={t("planner:hub.routinesSubtitle", { count: activeRoutines })}
          onClick={() => setLibrarySection("routines")}
        />
      </div>

      {/* Speaking surface: its own place, because it is a fixed board of
          places, not a growing list like the activity library. */}
      <PlanHubBanner
        icon={MessageCircle}
        hue="rose"
        title={t("symbols:talk.title")}
        subtitle={t("symbols:talk.subtitle")}
        onClick={() => setTalkOpen(true)}
      />

      <PlanHubBanner
        icon={Volume2}
        hue="blue"
        title={t("symbols:voiceCockpit.title")}
        subtitle={t("symbols:voiceCockpit.subtitle")}
        onClick={() => setVoiceCockpitOpen(true)}
      />

      {/* Premium Theme Store hero — the section's quality benchmark, surfaced. */}
      <PlanHubBanner
        variant="hero"
        className="mt-3"
        icon={Palette}
        hue="violet"
        title={t("planner:hub.storeTitle")}
        subtitle={activeSet ? t("planner:hub.storeActive", { name: activeSet.name }) : t("planner:hub.storeNone")}
        onClick={() => setLibrarySection("sets")}
        meta={
          previewTiles.length > 0 ? (
            <div className="flex gap-2">
              {previewTiles.map((tile) => (
                <span
                  key={tile.key}
                  aria-label={tile.setName}
                  className="aspect-square w-[68px] shrink-0 overflow-hidden rounded-2xl bg-background ring-2 ring-background/80 shadow-[0_2px_10px_-2px_oklch(0_0_0/0.18)]"
                >
                  <img src={tile.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                </span>
              ))}
            </div>
          ) : null
        }
      />

      <TalkSymbolsDrawer open={talkOpen} onOpenChange={setTalkOpen} />
      <VoiceCockpitDrawer open={voiceCockpitOpen} onOpenChange={setVoiceCockpitOpen} />
      <TemplateLearningDrawer open={learningOpen} onOpenChange={setLearningOpen} />

      <LibraryDrawer
        section={librarySection}
        onOpenChange={(open) => {
          if (!open) setLibrarySection(null);
        }}
      />
    </section>
  );
}
