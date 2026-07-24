import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/talker")({
  head: () => ({
    meta: [{ title: "ElijaOS — Talker" }],
  }),
  component: FutureTalker,
});

function FutureTalker() {
  const { t } = useTranslation(["live"]);
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    function on() { setOnline(true); }
    function off() { setOnline(false); }
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return (
    <main className="min-h-screen bg-background" aria-label="Future talker module">
      {!online ? (
        <div
          className="pointer-events-none fixed right-3 top-3 z-50 inline-flex items-center gap-1.5 rounded-full bg-muted/80 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-sm"
          role="status"
          aria-live="polite"
          aria-label={t("live:offline.kidIndicator")}
        >
          <CloudOff className="h-3.5 w-3.5" />
        </div>
      ) : null}
    </main>
  );
}
