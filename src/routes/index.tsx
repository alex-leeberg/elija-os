/**
 * `/` — public kid-iPad entry point.
 *
 * The full Kid View implementation now lives in
 * `@/components/kid/KidPlannerCanvas` so it can also be mounted as an
 * in-place overlay inside `/admin/live` (Phase 4.3) without any router
 * teardown or auth re-check. This route is a thin shim: it owns the
 * route head metadata + manifest link, and renders the canvas in
 * standalone mode (PIN gate, on-device admin trigger, kiosk-exit
 * target, presence broadcast — all active).
 */
import { createFileRoute } from "@tanstack/react-router";

import { KidPlannerCanvas } from "@/components/kid/KidPlannerCanvas";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ElijaOS — Visual Planner" },
      {
        name: "description",
        content: "A calm, offline-resilient visual planner interface for Elija.",
      },
      { property: "og:title", content: "ElijaOS — Visual Planner" },
      {
        property: "og:description",
        content: "A calm, offline-resilient visual planner interface for Elija.",
      },
    ],
    links: [{ rel: "manifest", href: "/manifest.json" }],
  }),
  component: ElijaHome,
});

function ElijaHome() {
  return <KidPlannerCanvas />;
}
