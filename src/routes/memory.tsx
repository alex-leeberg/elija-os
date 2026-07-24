import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/memory")({
  head: () => ({
    meta: [{ title: "ElijaOS — Memory" }],
  }),
  component: FutureMemory,
});

function FutureMemory() {
  return <main className="min-h-screen bg-background" aria-label="Future memory module" />;
}