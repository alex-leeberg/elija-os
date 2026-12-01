import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy path — the Plan section is now a Hub with spokes. */
export const Route = createFileRoute("/admin/templates")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/plan/templates" });
  },
});
