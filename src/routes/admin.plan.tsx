import { createFileRoute, Outlet } from "@tanstack/react-router";

/** Layout route for the Plan Hub and its spokes (/admin/plan/day, /admin/plan/templates). */
export const Route = createFileRoute("/admin/plan")({
  component: () => <Outlet />,
});
