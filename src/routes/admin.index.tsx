import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/live" });
  },
  component: AdminOverview,
});

function AdminOverview() {
  return (
    <section className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-3xl border border-border bg-card p-6 text-card-foreground">
        <h2 className="text-xl font-semibold tracking-normal">Today</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Phase 1 shell is ready for the live queue, panic override, and device status.
        </p>
      </div>
      <div className="rounded-3xl border border-border bg-card p-6 text-card-foreground">
        <h2 className="text-xl font-semibold tracking-normal">Safety</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Hard deletes are intentionally absent; changes will be audited and softly retired.
        </p>
      </div>
    </section>
  );
}