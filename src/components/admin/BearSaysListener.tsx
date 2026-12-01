/**
 * Phase 9.3 — "Bear says" realtime listener.
 *
 * Subscribes to inserts on `agent_notifications` for the current family.
 * Surfaces a sonner toast with deeplink + "Mark read" action.
 * Mounted once inside the admin shell.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { stripLeadingBearIdentity } from "@/lib/branding/normalizeBearIdentity";
import { acknowledgeAgentNotificationFn } from "@/server/agentNotifications.functions";
import { ParentTalkBannerShell } from "@/components/kid/ParentTalkBannerShell";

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
  metadata: { source?: string; kind?: string; sender_avatar_url?: string } | null;
};

export function BearSaysListener() {
  const navigate = useNavigate();
  const ackFn = useServerFn(acknowledgeAgentNotificationFn);
  const seen = useRef<Set<string>>(new Set());
  const { t } = useTranslation(["live"]);
  const [notice, setNotice] = useState<NotifRow | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);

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
          // Messages the child sent from the Kid View are owned by the
          // 60-minute pill above the live timeline. A toast would flash the
          // message away — and on a device that is currently showing the Kid
          // View it would put a parent toast on the child's screen.
          if (row.metadata?.source === "kid_talker") return;
          if (seen.current.has(row.id)) return;
          seen.current.add(row.id);
          // Parent→Kid messages never toast. The Kid View shows its own banner;
          // a parent screen gets the same banner design as a confirmation.
          if (row.metadata?.source === "parent_talker") {
            if (!document.querySelector("[data-kid-control-rail]")) setNotice(row);
            return;
          }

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
          fn(stripLeadingBearIdentity(row.title), {
            description: stripLeadingBearIdentity(row.body),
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

  if (!notice) return null;
  const fromBear = notice.metadata?.kind !== "audio";
  return (
    <ParentTalkBannerShell
      fromBear={fromBear}
      avatarUrl={notice.metadata?.sender_avatar_url ?? null}
      title={fromBear ? t("live:parentTalk.notice.bear") : t("live:parentTalk.notice.audio")}
      onDismiss={() => setNotice(null)}
      dismissLabel={t("live:parentTalk.kid.dismiss")}
    >
      {fromBear ? `„${notice.body}“` : t("live:parentTalk.notice.audioBody")}
    </ParentTalkBannerShell>
  );
}
