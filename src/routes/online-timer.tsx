import { createFileRoute, redirect } from "@tanstack/react-router";
/** Alias → canonical online hourglass. */
export const Route = createFileRoute("/online-timer")({
  beforeLoad: () => { throw redirect({ to: "/sanduhr", search: {}, statusCode: 301 }); },
});
