/**
 * Compact Cloud Sync icon — replaces the old verbose "Aktualisiert · Xm ago"
 * text strip that was eating the H1 horizontal space and truncating the
 * "Lebens-Timeline" title.
 *
 * Visual language:
 *   - Green CloudCheck   → synced (lastSyncAt set, not syncing, not stale)
 *   - Yellow CloudSync   → syncing or pending (`isSyncing` true)
 *   - Red   CloudOff     → never synced (`lastSyncAt` null)
 *
 * Tap = manual refresh. We append a tiny relative time (e.g. "2m") only when
 * the user explicitly long-hovers / focuses, via the `title` tooltip — no
 * visible text in the layout so the title regains its breathing room.
 */
import {
  Cloud,
  CloudCheck,
  CloudOff,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/sync/relativeTime";
import { cn } from "@/lib/utils";

type Props = {
  lastSyncAt: number | null;
  isSyncing: boolean;
  onForceRefresh: () => Promise<void> | void;
};

export function TimelineSyncBadge({ lastSyncAt, isSyncing, onForceRefresh }: Props) {
  const { t } = useTranslation(["history", "common"]);
  // Re-render every 30s so the tooltip's relative timestamp stays fresh.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const rel = formatRelativeTime(lastSyncAt);
  const relLabel = t(rel.key, { count: rel.count });
  const tooltip = `${t("history:sync.updatedPrefix", { defaultValue: "Updated" })} · ${relLabel}`;

  const state: "syncing" | "synced" | "never" = isSyncing
    ? "syncing"
    : lastSyncAt
      ? "synced"
      : "never";

  const Icon = state === "synced" ? CloudCheck : state === "never" ? CloudOff : Cloud;
  const tone =
    state === "synced"
      ? "text-emerald-500"
      : state === "never"
        ? "text-destructive"
        : "text-amber-500";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn("relative h-7 w-7 shrink-0", tone)}
      disabled={isSyncing}
      onClick={() => {
        void onForceRefresh();
      }}
      title={tooltip}
      aria-label={`${t("common:refresh", { defaultValue: "Refresh" })} — ${tooltip}`}
    >
      {isSyncing ? (
        <RefreshCw className="h-4 w-4 animate-spin" />
      ) : (
        <Icon className="h-4 w-4" />
      )}
    </Button>
  );
}
