import { createFileRoute, redirect } from "@tanstack/react-router";

import { GlassPanel } from "@/components/ui/glass-panel";

export const Route = createFileRoute("/admin/")({
  // Carry the conversion intent (?intent=signup&next=pricing) through the
  // redirect — dropping it here silently kills the checkout funnel.
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/admin/live${location.searchStr ?? ""}` });
  },


  component: AdminOverview,
});

function AdminOverview() {
  return (
    <section className="grid gap-4 sm:grid-cols-2">
      <GlassPanel className="p-6">
        <h2 className="text-xl font-semibold tracking-normal">Today</h2>
        <p className="mt-2 text-base leading-relaxed text-muted-foreground">
          Phase 1 shell is ready for the live queue, panic override, and device status.
        </p>
      </GlassPanel>
      <GlassPanel className="p-6">
        <h2 className="text-xl font-semibold tracking-normal">Safety</h2>
        <p className="mt-2 text-base leading-relaxed text-muted-foreground">
          Hard deletes are intentionally absent; changes will be audited and softly retired.
        </p>
      </GlassPanel>
    </section>
  );
}
