import { FEATURE_HUB_ORDER } from "@elija-os/core/features/featureCatalog";

import type { HubSlug } from "@/lib/demo/foundersHubRoute";

export type FeatureDemoDestination = {
  hubSlug: Exclude<HubSlug, "hub-admin">;
  route:
    | "/admin/live"
    | "/admin/plan"
    | "/admin/brain"
    | "/admin/nutrition"
    | "/admin/somatogram"
    | "/admin/logbook"
    | "/admin/history"
    | "/admin/timeline"
    | "/admin/documents"
    | "/admin/plan/templates"
    | "/admin/plan/day"
    | "/admin/settings";
  view?: "kid";
};

const DESTINATIONS: Record<FeatureDemoDestination["hubSlug"], FeatureDemoDestination> = {
  "hub-kid": { hubSlug: "hub-kid", route: "/admin/live", view: "kid" },
  "hub-live": { hubSlug: "hub-live", route: "/admin/live" },
  "hub-plan": { hubSlug: "hub-plan", route: "/admin/plan" },
  "hub-brain": { hubSlug: "hub-brain", route: "/admin/brain" },
  "hub-bear": { hubSlug: "hub-bear", route: "/admin/live" },
  "hub-symbols": { hubSlug: "hub-symbols", route: "/admin/plan" },
  "hub-nutrition": { hubSlug: "hub-nutrition", route: "/admin/nutrition" },
  "hub-somatogram": { hubSlug: "hub-somatogram", route: "/admin/somatogram" },
  "hub-logbook": { hubSlug: "hub-logbook", route: "/admin/logbook" },
  "hub-history": { hubSlug: "hub-history", route: "/admin/history" },
  "hub-timeline": { hubSlug: "hub-timeline", route: "/admin/timeline" },
  "hub-documents": { hubSlug: "hub-documents", route: "/admin/documents" },
  "hub-templates": { hubSlug: "hub-templates", route: "/admin/plan/templates" },
  "hub-queue": { hubSlug: "hub-queue", route: "/admin/plan/day" },
  "hub-settings": { hubSlug: "hub-settings", route: "/admin/settings" },
};

export function featureDemoDestination(hubSlug: string): FeatureDemoDestination | null {
  if (hubSlug === "hub-admin") return null;
  return DESTINATIONS[hubSlug as FeatureDemoDestination["hubSlug"]] ?? null;
}

export function isFeatureDemoHubSlug(value: unknown): value is FeatureDemoDestination["hubSlug"] {
  return typeof value === "string" && featureDemoDestination(value) !== null;
}

export function featureDemoHref(
  hubSlug: FeatureDemoDestination["hubSlug"],
  locale: "de" | "en",
): string {
  const search = new URLSearchParams({ demo_hub: hubSlug });
  if (locale === "en") search.set("lang", "en");
  return `/?${search.toString()}`;
}

export function featureDemoSearch(hubSlug: FeatureDemoDestination["hubSlug"]): {
  demo_hub: FeatureDemoDestination["hubSlug"];
} {
  return { demo_hub: hubSlug };
}

export function resolveFeatureDemoHandoff(
  hubSlug: FeatureDemoDestination["hubSlug"] | undefined,
  fallbackRoute: string,
): { destination: FeatureDemoDestination | null; route: string } {
  const destination = hubSlug ? featureDemoDestination(hubSlug) : null;
  return { destination, route: destination?.route ?? fallbackRoute };
}

export function missingFeatureDemoDestinations(): string[] {
  return FEATURE_HUB_ORDER.filter((slug) => slug !== "hub-admin" && !featureDemoDestination(slug));
}