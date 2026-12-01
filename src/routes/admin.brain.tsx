/**
 * `/admin/brain` — the "Exoskeleton Brain" dashboard.
 *
 * No distributor menu: the route lands directly on the Life Timeline board
 * (long-term memory) with a Hero header above it. Science Hub and the Brain
 * Board / Agents open as fullscreen modals so scrolling can never dismiss
 * them by accident.
 */

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";

import { BrainHeroHeader } from "@/components/admin/brain/BrainHeroHeader";
import { BrainBoardModal } from "@/components/admin/settings/BrainBoardModal";
const ScienceHubOverlay = (_props: Record<string, unknown>) => null;
import { LifeTimelineBoard } from "@/components/admin/timeline/LifeTimelineBoard";
import { SomatogramBoard } from "@/components/admin/somatogram/SomatogramBoard";
import { supabase } from "@/integrations/supabase/client";
import { getBrainOverviewFn } from "@/server/brainOverview.functions";

const brainSearchSchema = z.object({
  /** Shared-link hand-off: open the Hub straight onto this study. */
  open_study: fallback(z.string().min(1).max(120), "").optional(),
  /** Deep-link the Agents / Brain Board modal. */
  board: fallback(z.enum(["agents"]), undefined as never).optional(),
  agent: fallback(z.string().min(1).max(100), "").optional(),
  /** Deep-link the Science Hub overlay. */
  hub: fallback(z.enum(["science"]), undefined as never).optional(),
  view: fallback(z.enum(["timeline", "calendar", "somatogram"]), "timeline").default(
    "timeline",
  ),
  tags: fallback(z.array(z.string()), []).default([]),
  cond: fallback(z.array(z.string()), []).default([]),
});

export const Route = createFileRoute("/admin/brain")({
  validateSearch: zodValidator(brainSearchSchema),
  head: () => ({
    meta: [
      { title: "Brain — Elija OS" },
      {
        name: "description",
        content:
          "The Exoskeleton Brain: long-term memory timeline, the science it is grounded in, and the agents it drives.",
      },
      { property: "og:title", content: "Brain — Elija OS" },
      {
        property: "og:description",
        content:
          "Long-term memory timeline, the research behind Elija OS, and the agents that drive the day.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BrainDashboard,
});

function BrainDashboard() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/brain" });
  const getOverview = useServerFn(getBrainOverviewFn);
  const overview = useQuery({
    queryKey: ["brain-overview"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("auth-required");
      return getOverview({ data: { accessToken } });
    },
  });
  const openStudy = search.open_study && search.open_study.length > 0 ? search.open_study : null;

  /** Both overlays are URL-driven so they stay deep-linkable and shareable. */
  const hubOpen = Boolean(openStudy) || search.hub === "science";
  const boardOpen = search.board === "agents";

  function patchSearch(patch: Record<string, unknown>) {
    void navigate({
      search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
      replace: true,
    });
  }

  return (
    <div className="brain-wallet-page flex min-w-0 flex-col gap-4 font-feature-body">
      <BrainHeroHeader
        onOpenScience={(slug) => patchSearch({ hub: "science", open_study: slug })}
        onOpenAgents={(slug) => patchSearch({ board: "agents", agent: slug })}
        metrics={overview.data}
        loading={overview.isLoading}
      />

      {search.view === "somatogram" ? (
        <SomatogramBoard hideTitle timelineTo="/admin/brain" />
      ) : (
        <LifeTimelineBoard
          hideTitle
          timelineTo="/admin/brain"
          search={{
            view: search.view,
            tags: search.tags,
            cond: search.cond,
          }}
          onSearchChange={(patch) => {
            void navigate({
              search: ((prev: Record<string, unknown>) => ({
                ...prev,
                ...patch,
              })) as never,
              replace: true,
            });
          }}
        />
      )}

      <BrainBoardModal
        open={boardOpen}
        initialModuleSlug={search.agent || null}
        onOpenChange={(v) => patchSearch({ board: v ? "agents" : undefined, agent: v ? search.agent : undefined })}
      />
      <ScienceHubOverlay
        open={hubOpen}
        onOpenChange={(v) =>
          patchSearch({
            hub: v ? "science" : undefined,
            open_study: v ? search.open_study : undefined,
          })
        }
        surface="app"
        initialStudySlug={openStudy}
      />
    </div>
  );
}
