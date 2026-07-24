import { useLocation } from "@tanstack/react-router";
import { useMemo } from "react";

export type ChatClientContext = {
  route: string;
  view: "plan" | "live" | "library" | "memory" | "chat" | "other";
  focusDate?: string | null;
  selectedItemId?: string | null;
  viewportTs: string;
};

function classifyView(pathname: string): ChatClientContext["view"] {
  if (pathname.startsWith("/admin/live")) return "live";
  if (pathname.startsWith("/admin/library")) return "library";
  if (pathname.startsWith("/admin/memory")) return "memory";
  if (pathname.startsWith("/admin/bear") || pathname.startsWith("/admin/chat")) return "chat";
  if (pathname.startsWith("/admin")) return "plan";
  return "other";
}

/**
 * Extracts implicit UI context (route, view, focus date, selected item) so the
 * Bear-Brother chat can inject it as a system-level hint to the LLM.
 */
export function useRouteContext(): ChatClientContext {
  const location = useLocation();
  return useMemo(() => {
    const search = (location.search ?? {}) as Record<string, unknown>;
    const focusDate =
      typeof search.date === "string"
        ? search.date
        : typeof search.focusDate === "string"
          ? search.focusDate
          : null;
    const selectedItemId =
      typeof search.itemId === "string"
        ? search.itemId
        : typeof search.selected === "string"
          ? search.selected
          : null;
    return {
      route: location.pathname,
      view: classifyView(location.pathname),
      focusDate,
      selectedItemId,
      viewportTs: new Date().toISOString(),
    };
  }, [location.pathname, location.search]);
}
