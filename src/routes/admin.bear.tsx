import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Legacy route — the Bear-Brother chat is now a global Floating Action
 * Button (see `ChatFab` / `ChatDrawer`). Old deep links bounce to /admin/live.
 */
export const Route = createFileRoute("/admin/bear")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/live" });
  },
});
