/**
 * Phase 9.3 — "Bear says" realtime listener.
 *
 * Subscribes to inserts on `agent_notifications` for the current family.
 * Surfaces a sonner toast with deeplink + "Mark read" action.
 * Mounted once inside the admin shell.
 */
import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { acknowledgeAgentNotificationFn } from "@/server/agentNotifications.functions";

type NotifRow = {
  id: string;
  family_id: string;
  channel: string;
  urgency: "low" | "medium" | "high" | "critical";
  title: string;
  body: string;
  deeplink: string | null;
  status: string;
  acknowledged_at: string | null;
  created_at: string;
};

export function BearSaysListener() {
  const navigate = useNavigate();
  const ackFn = useServerFn(acknowledgeAgentNotificationFn);
  const seen = useRef<Set<string>>(new Set());

  useEffect(() => {
    let channelRef: ReturnType<typeof supabase.channel> | null = null;
    let unsubAuth: (() => void) | null = null;
    let cancelled = false;

    async function start() {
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
      if (!familyId || cancelled) return;

      // IMPORTANT: bind .on() handlers BEFORE calling .subscribe(). Adding
      // postgres_changes listeners after subscribe() throws a runtime error
      // in @supabase/realtime-js. Also guard against a stale channel left
      // over from a previous auth event.
      if (channelRef) {
        void supabase.removeChannel(channelRef);
        channelRef = null;
      }

      const channel = supabase.channel(`bear-says-${familyId}`);
      channel.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "agent_notifications",
          filter: `family_id=eq.${familyId}`,
        },
        (payload) => {
          const row = payload.new as NotifRow;
          if (!row || row.channel !== "web") return;
          if (seen.current.has(row.id)) return;
          seen.current.add(row.id);

          const isUrgent = row.urgency === "high" || row.urgency === "critical";

          const handleOpen = async () => {
            try {
              const session = (await supabase.auth.getSession()).data.session;
              const token = session?.access_token;
              if (token) {
                await ackFn({ data: { accessToken: token, notificationId: row.id } });
              }
            } catch {
              /* swallow */
            }
            if (row.deeplink) {
              navigate({ to: row.deeplink }).catch(() => {
                window.location.href = row.deeplink ?? "/admin";
              });
            }
          };

          const fn = isUrgent ? toast.error : toast;
          fn(`🐻 ${row.title}`, {
            description: row.body,
            duration: isUrgent ? 12_000 : 7_000,
            action: row.deeplink
              ? { label: "Open", onClick: () => void handleOpen() }
              : { label: "Got it", onClick: () => void handleOpen() },
          });
        },
      );
      channel.subscribe();
      channelRef = channel;
    }

    void start();
    const { data } = supabase.auth.onAuthStateChange(() => {
      if (channelRef) {
        void supabase.removeChannel(channelRef);
        channelRef = null;
      }
      void start();
    });
    unsubAuth = () => data.subscription.unsubscribe();

    return () => {
      cancelled = true;
      if (channelRef) void supabase.removeChannel(channelRef);
      unsubAuth?.();
    };
  }, [ackFn, navigate]);

  return null;
}
