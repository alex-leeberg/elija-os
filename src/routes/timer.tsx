import { createFileRoute, redirect } from "@tanstack/react-router";
/** Alias → canonical online hourglass. */
export const Route = createFileRoute("/timer")({
  beforeLoad: () => { throw redirect({ to: "/sanduhr", search: {}, statusCode: 301 }); },
});
