/**
 * Phase 10 + Epic UI Refactor — `/admin/somatogram`.
 *
 * Thin route around the extracted `<SomatogramBoard />` so the Brain
 * dashboard can render the identical chart surface.
 */
import { createFileRoute } from "@tanstack/react-router";

import { SomatogramBoard } from "@/components/admin/somatogram/SomatogramBoard";

export const Route = createFileRoute("/admin/somatogram")({
  head: () => ({
    meta: [
      { title: "Somatogramm — ElijaOS" },
      {
        name: "description",
        content:
          "KiGGS growth percentile chart tracking your child's weight and height against the German clinical reference (P3\u2013P97).",
      },
    ],
  }),
  component: SomatogramRoute,
});

function SomatogramRoute() {
  return <SomatogramBoard />;
}
