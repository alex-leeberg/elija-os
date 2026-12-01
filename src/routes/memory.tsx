import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/memory")({
  head: () => ({
    meta: [
      { title: "ElijaOS — Memory" },
      { name: "description", content: "Private Elija OS memory workspace." },
      { property: "og:title", content: "ElijaOS — Memory" },
      { property: "og:description", content: "Private Elija OS memory workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: FutureMemory,
});

function FutureMemory() {
  return <main className="min-h-dvh bg-background" aria-label="Future memory module" />;
}