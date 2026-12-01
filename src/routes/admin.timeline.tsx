/**
 * `/admin/timeline` — thin route around the extracted Life Timeline board.
 *
 * The board itself lives in `@/components/admin/timeline/LifeTimelineBoard`
 * so the Brain dashboard (`/admin/brain`) can render the exact same surface.
 * This route stays as a stable alias so existing links keep working.
 */
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";

import {
  LifeTimelineBoard,
  type TimelineSearchState,
} from "@/components/admin/timeline/LifeTimelineBoard";

export const timelineSearchSchema = z.object({
  view: fallback(z.enum(["timeline", "calendar"]), "timeline").default("timeline"),
  tags: fallback(z.array(z.string()), []).default([]),
  cond: fallback(z.array(z.string()), []).default([]),
});

export const Route = createFileRoute("/admin/timeline")({
  validateSearch: zodValidator(timelineSearchSchema),
  head: () => ({
    meta: [
      { title: "Life Timeline — ElijaOS Admin" },
      {
        name: "description",
        content:
          "100-year scalable visual memory: heatmap of every day, with documents, logbook, nutrition, health, and the visual plan.",
      },
    ],
  }),
  component: AdminTimelineRoute,
});

function AdminTimelineRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/timeline" });

  return (
    <LifeTimelineBoard
      search={search}
      onSearchChange={(patch) => {
        void navigate({
          search: (prev: TimelineSearchState) => ({ ...prev, ...patch }),
          replace: true,
        });
      }}
    />
  );
}
