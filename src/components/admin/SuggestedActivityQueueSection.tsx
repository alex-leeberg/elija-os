/**
 * Phase 9.4 — Rolling Top-3 suggested activities.
 *
 * Subscribes to `suggested_activity_queue` realtime for the family,
 * shows the three active suggestions, with Accept / Dismiss actions.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Check, X, Brain } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import {
  acceptSuggestedActivityFn,
  dismissSuggestedActivityFn,
  listSuggestedActivitiesFn,
} from "@/server/suggestedActivityQueue.functions";

type Suggestion = {
  id: string;
  position: number;
  title: string;
  rationale: string | null;
  bridgeFromInterest: string | null;
  confidence: number | null;
  status: string;
  validUntil: string | null;
  createdAt: string;
};

export function SuggestedActivityQueueSection() {
  const listFn = useServerFn(listSuggestedActivitiesFn);
  const acceptFn = useServerFn(acceptSuggestedActivityFn);
  const dismissFn = useServerFn(dismissSuggestedActivityFn);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [status, setStatus] = useState<"loading" | "idle" | "error">("loading");

  async function load() {
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        setStatus("idle");
        return;
      }
      const result = (await listFn({ data: { accessToken } })) as Suggestion[];
      setItems(result);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    void load();
    let channelRef: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user || cancelled) return;
      const { data: roleRow } = await supabase
        .from("user_roles")
        .select("family_id")
        .eq("user_id", u.user.id)
        .eq("is_deleted", false)
        .limit(1)
        .maybeSingle();
      const familyId = (roleRow as { family_id?: string } | null)?.family_id;
      if (!familyId) return;
      channelRef = supabase
        .channel(`top3-${familyId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "suggested_activity_queue",
            filter: `family_id=eq.${familyId}`,
          },
          () => void load(),
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channelRef) void supabase.removeChannel(channelRef);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAccept(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      await acceptFn({ data: { accessToken, id } });
      toast.success("Added to today's planner");
    } catch {
      toast.error("Could not add suggestion.");
      void load();
    }
  }

  async function handleDismiss(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      await dismissFn({ data: { accessToken, id } });
    } catch {
      void load();
    }
  }

  if (status === "loading") {
    return (
      <section
        aria-label="Bear-Brother suggestions"
        className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-xs text-muted-foreground"
      >
        Loading Bear-Brother suggestions…
      </section>
    );
  }

  if (items.length === 0) return null;

  return (
    <section
      aria-label="Bear-Brother top 3 suggestions"
      className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4"
    >
      <header className="mb-3 flex items-center gap-2">
        <Brain className="h-4 w-4 text-primary" aria-hidden="true" />
        <h3 className="text-sm font-semibold tracking-wide">
          🐻 Bear-Brother — Rolling Top {items.length}
        </h3>
      </header>
      <ul className="grid gap-2 sm:grid-cols-3">
        {items.map((it) => (
          <li
            key={it.id}
            className={cn(
              "flex flex-col gap-2 rounded-xl border border-primary/20 bg-background p-3",
            )}
          >
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">{it.title}</p>
                {it.rationale && (
                  <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">
                    {it.rationale}
                  </p>
                )}
                {it.bridgeFromInterest && (
                  <p className="mt-1 text-[10px] uppercase tracking-wider text-primary/80">
                    Bridge · {it.bridgeFromInterest}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              {it.confidence !== null && (
                <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                  conf {Math.round(it.confidence * 100)}%
                </span>
              )}
              <div className="ml-auto flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => void handleDismiss(it.id)}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  Skip
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => void handleAccept(it.id)}
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Accept
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
