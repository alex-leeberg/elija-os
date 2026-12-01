import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Elija OS — Visueller Tagesplaner & Talker" },
      {
        name: "description",
        content:
          "Open-Source visueller Tagesplaner, Bildkarten-Talker und Gezeiten-Energiemodell für Familien.",
      },
      { property: "og:title", content: "Elija OS" },
      {
        property: "og:description",
        content: "Visueller Tagesplaner & Bildkarten-Talker (AGPL-3.0).",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "manifest", href: "/manifest.json" }],
  }),
  component: AppOnlyIndex,
});

function AppOnlyIndex() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) {
        void navigate({ to: "/admin/live", replace: true });
      } else {
        void navigate({ to: "/login", replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#0A192F] text-white">
      <p className="text-sm opacity-80">Elija OS wird geladen…</p>
    </div>
  );
}
