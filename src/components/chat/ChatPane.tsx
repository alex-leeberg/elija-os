import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, FileWarning, Loader2, Send } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { MessageBubble } from "@/components/admin/bear/MessageBubble";
import { SreAlertPill } from "@/components/chat/SreAlertPill";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { PENDING_MENTION_KEY } from "@/lib/medical/docMentions";
import { listFamilyMembersFn } from "@/server/familyMembers.functions";
import { listUnifiedMessagesFn, postWebMessageFn } from "@/server/unifiedChat.functions";
import type { UnifiedMessageRow } from "@/server/unifiedChat.server";
import { useRouteContext } from "@/hooks/useRouteContext";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";

function isoDayKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function groupByDay(messages: UnifiedMessageRow[], labels: { today: string; yesterday: string }, locale: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = isoDayKey(today);
  const yesterdayKey = isoDayKey(new Date(today.getTime() - 86_400_000));
  const buckets = new Map<string, UnifiedMessageRow[]>();
  for (const m of messages) {
    const k = isoDayKey(new Date(m.occurredAt));
    const list = buckets.get(k) ?? [];
    list.push(m);
    buckets.set(k, list);
  }
  return Array.from(buckets.entries()).map(([key, items]) => {
    let label: string;
    if (key === todayKey) label = labels.today;
    else if (key === yesterdayKey) label = labels.yesterday;
    else
      label = new Date(`${key}T12:00:00`).toLocaleDateString(locale, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    return { key, label, items };
  });
}

export type ChatPaneProps = {
  /** When true, pane fills its parent (used inside fullscreen drawer). */
  fillParent?: boolean;
};

/**
 * Bear chat pane — extracted from /admin/bear so it can be hosted
 * inside the global ChatDrawer or as a full-page route.
 */
export function ChatPane({ fillParent = false }: ChatPaneProps) {
  const { t, i18n } = useTranslation(["common"]);
  const listMessages = useServerFn(listUnifiedMessagesFn);
  const postMessage = useServerFn(postWebMessageFn);
  const listMembers = useServerFn(listFamilyMembersFn);
  const routeContext = useRouteContext();
  const currentYear = new Date().getUTCFullYear();
  const [year, setYear] = useState<number>(currentYear);
  const [availableYears, setAvailableYears] = useState<number[]>([currentYear]);
  const [messages, setMessages] = useState<UnifiedMessageRow[]>([]);
  const [status, setStatus] = useState<"loading" | "idle" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [avatarMap, setAvatarMap] = useState<
    Map<string, { displayName: string; avatarUrl: string | null }>
  >(new Map());
  const [showScrollFab, setShowScrollFab] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // SRE / watchdog filter — persistent in localStorage.
  // Default OFF (hidden) so caregivers see only the human conversation.
  // The AI prompt context is filtered server-side regardless of this toggle
  // (see src/server/unifiedChat.server.ts → metadata.kind exclusion).
  const SRE_FILTER_KEY = "bb.chat.showSre";
  const [showSre, setShowSre] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(SRE_FILTER_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [hasNewSre, setHasNewSre] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(SRE_FILTER_KEY, showSre ? "1" : "0");
    } catch {
      /* noop */
    }
    if (showSre) setHasNewSre(false);
  }, [showSre]);

  function isSreMessage(m: UnifiedMessageRow): boolean {
    const kind = (m.metadata as { kind?: string } | null)?.kind;
    return kind === "watchdog_alert" || kind === "sre_alert";
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (active) setCurrentUserId(data.session?.user?.id ?? null);
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const r = await listMembers({ data: { accessToken } });
        if (!active) return;
        const map = new Map<string, { displayName: string; avatarUrl: string | null }>();
        for (const m of r.members) {
          if (m.userId) map.set(m.userId, { displayName: m.displayName, avatarUrl: m.avatarUrl });
        }
        setAvatarMap(map);
      } catch {
        /* noop */
      }
    })();
    return () => {
      active = false;
    };
  }, [listMembers]);

  const avatarFor = useCallback(
    (uid: string | null) => (uid ? (avatarMap.get(uid) ?? null) : null),
    [avatarMap],
  );

  const loadYear = useCallback(
    async (targetYear: number) => {
      setStatus("loading");
      setError(null);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await listMessages({
          data: { accessToken, year: targetYear, limit: 200 },
        });
        const sorted = [...result.messages].reverse();
        setMessages(sorted);
        setAvailableYears(result.availableYears.length ? result.availableYears : [currentYear]);
        setStatus("idle");
      } catch (err) {
        setStatus("error");
        if (import.meta.env.DEV) console.error("chat load failed", err);
        setError(t("common:chat.loadFailed"));
      }
    },
    [listMessages, currentYear, t],
  );

  useEffect(() => {
    void loadYear(year);
  }, [year, loadYear]);

  // Consume pending mention seed from MedicalDocumentDrawer "Mention in Chat".
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem(PENDING_MENTION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { mention?: string; ts?: number };
      sessionStorage.removeItem(PENDING_MENTION_KEY);
      if (!parsed.mention) return;
      if (parsed.ts && Date.now() - parsed.ts > 5 * 60 * 1000) return;
      setDraft((prev) => (prev ? `${parsed.mention} ${prev}` : `${parsed.mention} `));
    } catch {
      /* noop */
    }
  }, []);

  const initialPinDoneRef = useRef(false);
  useEffect(() => {
    initialPinDoneRef.current = false;
  }, [year]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!initialPinDoneRef.current && messages.length > 0) {
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
        initialPinDoneRef.current = true;
      });
      return;
    }
    if (year !== currentYear) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 160;
    if (nearBottom) {
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    }
  }, [messages, year, currentYear]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowScrollFab(distance > 200);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [messages.length]);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);

  // Realtime: append new messages for this family/year.
  useEffect(() => {
    let active = true;
    const channel = supabase
      .channel(`unified-messages-${year}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "unified_messages" },
        (payload) => {
          if (!active) return;
          const row = payload.new as Record<string, unknown>;
          const occurredAt = row.occurred_at as string | undefined;
          if (!occurredAt) return;
          const rowYear = new Date(occurredAt).getUTCFullYear();
          if (rowYear !== year) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === (row.id as string))) return prev;
            const mapped: UnifiedMessageRow = {
              id: row.id as string,
              familyId: row.family_id as string,
              userId: (row.user_id as string | null) ?? null,
              senderType: row.sender_type as "parent" | "ai" | "system",
              source: row.source as "web" | "sms" | "system",
              body: row.body as string,
              occurredAt,
              smsMessageId: (row.sms_message_id as string | null) ?? null,
              aiProposalId: (row.ai_proposal_id as string | null) ?? null,
              coreIdentityId: (row.core_identity_id as string | null) ?? null,
              inReplyToId: (row.in_reply_to_id as string | null) ?? null,
              toolCalls: Array.isArray(row.tool_calls)
                ? (row.tool_calls as UnifiedMessageRow["toolCalls"])
                : [],
              messageClass:
                (row.message_class as UnifiedMessageRow["messageClass"]) ?? "conversation",
              metadata: (row.metadata as UnifiedMessageRow["metadata"] | undefined) ?? {},
            };
            if (isSreMessage(mapped) && !showSre) setHasNewSre(true);
            return [...prev, mapped];
          });
        },
      )
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [year, showSre]);

  const visibleMessages = useMemo(
    () => (showSre ? messages : messages.filter((m) => !isSreMessage(m))),
    [messages, showSre],
  );
  const days = useMemo(
    () => groupByDay(visibleMessages, { today: t("common:chat.today"), yesterday: t("common:chat.yesterday") }, i18n.language),
    [visibleMessages, t, i18n.language],
  );

  async function handleSend() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const optimisticId = `optimistic-${Date.now()}`;
    const optimistic: UnifiedMessageRow = {
      id: optimisticId,
      familyId: "",
      userId: null,
      senderType: "parent",
      source: "web",
      body,
      occurredAt: new Date().toISOString(),
      smsMessageId: null,
      aiProposalId: null,
      coreIdentityId: null,
      inReplyToId: null,
      toolCalls: [],
      messageClass: "conversation",
      metadata: { optimistic: true },
    };
    if (year !== currentYear) setYear(currentYear);
    setMessages((prev) => [...prev, optimistic]);
    setDraft("");
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      const result = await postMessage({
        data: { accessToken, body, clientContext: routeContext },
      });
      setMessages((prev) => {
        const withoutOptimistic = prev.filter((m) => m.id !== optimisticId);
        const next = [...withoutOptimistic];
        if (!next.some((m) => m.id === result.parentMessage.id)) next.push(result.parentMessage);
        if (result.aiMessage && !next.some((m) => m.id === result.aiMessage!.id)) {
          next.push(result.aiMessage);
        }
        return next;
      });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setDraft(body);
      if (import.meta.env.DEV) console.error("chat send failed", err);
      setError(t("common:chat.sendFailed"));
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      className={cn("relative flex min-h-0 flex-col", fillParent ? "h-full flex-1" : "flex-1")}
    >
      <div
        ref={scrollRef}
        className="relative flex flex-1 flex-col overflow-y-auto bg-card p-3 sm:p-4"
      >
        {/* Floating year selector + SRE filter toggle */}
        <div className="pointer-events-none sticky top-0 z-10 flex items-center justify-end gap-2 bg-transparent">
          <button
            type="button"
            onClick={() => setShowSre((v) => !v)}
            aria-pressed={showSre}
            aria-label={showSre ? t("common:chat.hideWatchdog") : t("common:chat.showWatchdog")}
            title={showSre ? t("common:chat.hideWatchdog") : t("common:chat.showWatchdog")}
            className={cn(
              "pointer-events-auto relative inline-flex h-9 w-9 items-center justify-center rounded-full border shadow-sm backdrop-blur transition",
              showSre
                ? "border-amber-500/50 bg-amber-500/15 text-amber-700"
                : "border-border bg-muted/70 text-muted-foreground hover:bg-muted",
            )}
          >
            <FileWarning className="h-4 w-4" aria-hidden />
            {!showSre && hasNewSre ? (
              <span
                aria-hidden
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-destructive ring-2 ring-card"
              />
            ) : null}
          </button>
          <div className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-full bg-muted/70 px-2 shadow-sm backdrop-blur">
            <span className="text-sm uppercase tracking-wider text-muted-foreground">{t("common:chat.year")}</span>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="h-8 w-[72px] border-0 bg-transparent px-2 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {status === "loading" && messages.length === 0 && (
          <div className="m-auto flex items-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {t("common:chat.loading")}
          </div>
        )}
        {status === "error" && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {t("common:chat.loadFailed")}
          </div>
        )}
        {status === "idle" && messages.length === 0 && (
          <div className="m-auto flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
            <BearPersonaAvatar size={44} shape="circle" outlined />
            <p>{t("common:chat.empty", { year })}</p>
          </div>
        )}
        {messages.length > 0 && (
          <div className="mt-auto flex flex-col gap-5">
            {days.map((day) => (
              <div key={day.key} className="flex flex-col gap-3">
                <div className="flex justify-center">
                  <span className="rounded-full bg-muted/60 px-3 py-1 text-sm uppercase tracking-wider text-muted-foreground">
                    {day.label}
                  </span>
                </div>
                <div className="flex flex-col gap-3">
                  {day.items.map((m) => {
                    const kind = (m.metadata as { kind?: string } | null)?.kind;
                    if (kind === "watchdog_alert" || kind === "sre_alert") {
                      return <SreAlertPill key={m.id} message={m} />;
                    }
                    return (
                      <MessageBubble
                        key={m.id}
                        message={m}
                        currentUserId={currentUserId}
                        avatarFor={avatarFor}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={scrollToBottom}
        aria-label={t("common:chat.scrollLatest")}
        className={cn(
          "absolute right-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-border glass-slate text-foreground shadow-md backdrop-blur transition-all duration-200 hover:glass-slate",
          showScrollFab
            ? "pointer-events-auto opacity-100 translate-y-0"
            : "pointer-events-none opacity-0 translate-y-2",
        )}
        style={{ bottom: "92px" }}
      >
        <ChevronDown className="h-4 w-4" />
      </button>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="flex shrink-0 items-end gap-2 border-t border-border/60 bg-card p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <TextareaAutosize
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder={t("common:chat.placeholder")}
          minRows={1}
          maxRows={6}
          disabled={sending}
          maxLength={4000}
          className="flex w-full resize-none rounded-md border border-transparent bg-input px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:glass-slate disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
        />
        <Button
          type="submit"
          size="icon"
          disabled={sending || !draft.trim()}
          aria-label={t("common:chat.send")}
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
      {error && status !== "error" && <p className="px-3 pb-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}
