import { useState } from "react";
import { ChevronDown, ChevronRight, Smartphone, Globe, Settings2, FileText } from "lucide-react";

import type { UnifiedMessageRow } from "@/server/unifiedChat.server";
import type { BearToolTrace } from "@/server/bearAgent.server";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { parseMentionSegments } from "@/lib/medical/docMentions";
import { dispatchOpenDocument } from "@/components/admin/medical/MedicalDocumentDrawerProvider";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { stripLeadingBearIdentity } from "@/lib/branding/normalizeBearIdentity";
import { useTranslation } from "react-i18next";

type Props = {
  message: UnifiedMessageRow;
  currentUserId: string | null;
  avatarFor?: (userId: string | null) => { displayName: string; avatarUrl: string | null } | null;
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

function SourceTag({ source }: { source: string }) {
  if (source === "sms")
    return (
      <span className="inline-flex items-center gap-1 font-medium uppercase tracking-wider">
        <Smartphone className="h-3 w-3" aria-hidden /> SMS
      </span>
    );
  if (source === "web")
    return (
      <span className="inline-flex items-center gap-1 font-medium uppercase tracking-wider">
        <Globe className="h-3 w-3" aria-hidden /> Web
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 font-medium uppercase tracking-wider">{source}</span>
  );
}

function MentionRichText({ body, bear = false }: { body: string; bear?: boolean }) {
  const segments = parseMentionSegments(body);
  if (segments.length === 1 && segments[0].type === "text") {
    return <>{body}</>;
  }
  return (
    <>
      {segments.map((seg, i) =>
        seg.type === "text" ? (
          <span key={i}>{seg.text}</span>
        ) : (
          <button
            key={i}
            type="button"
            onClick={() => dispatchOpenDocument(seg.documentId)}
            className={cn(
              "mx-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm font-medium",
              bear ? "bubble-bear-update-chip" : "bg-primary/15 text-primary hover:bg-primary/25",
            )}
          >
            <FileText className="h-3 w-3" aria-hidden />
            {seg.title}
          </button>
        ),
      )}
    </>
  );
}

function ToolTrace({ traces, bear = false }: { traces: BearToolTrace[]; bear?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!traces.length) return null;
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-medium transition-colors",
          bear
            ? "bubble-bear-update-secondary"
            : "border border-border/60 bg-background/60 text-muted-foreground hover:bg-background hover:text-foreground",
        )}
        aria-expanded={open}
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <Settings2 className="h-3 w-3" /> Acted on the app · {traces.length}
      </button>
      {open && (
        <ul className={cn("mt-2 space-y-1.5 rounded-lg p-2 text-sm", bear ? "bubble-bear-update-secondary" : "border border-border/60 bg-background/40")}>
          {traces.map((t, i) => (
            <li key={i} className="flex items-start gap-2">
              <span
                className={cn(
                  "mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full",
                  t.ok ? "bg-emerald-500" : "bg-destructive",
                )}
                aria-hidden
              />
              <div className="flex-1">
                <p className={cn("font-mono text-sm", bear ? "bubble-bear-update-meta" : "text-muted-foreground")}>{t.name}</p>
                <p className={bear ? "bubble-bear-update-title" : "text-foreground"}>{t.summary}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MessageBubble({ message, currentUserId, avatarFor }: Props) {
  const { t } = useTranslation(["common"]);
  const isSystem = message.senderType === "system";
  const isAi = message.senderType === "ai";
  const isParent = message.senderType === "parent";
  const author = (message.metadata?.author_display_name as string | undefined) ?? null;
  // iMessage alignment: only the current viewer's own messages go to the right.
  const isMine = isParent && !!currentUserId && message.userId === currentUserId;

  if (isSystem) {
    return (
      <div className="my-3 flex justify-center">
        <p className="rounded-full bg-muted/60 px-3 py-1 text-sm uppercase tracking-wider text-muted-foreground">
          {stripLeadingBearIdentity(message.body)}
        </p>
      </div>
    );
  }

  // Collapsed muted style for transactional command acks ("Plan updated · 14:32")
  if (isAi && message.messageClass === "command") {
    const summary =
      message.toolCalls[0]?.summary ?? stripLeadingBearIdentity(message.body).slice(0, 80) ?? "Action completed";
    return (
      <div className="my-1 flex justify-center">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-muted/40 px-2.5 py-0.5 text-sm text-muted-foreground">
          <Settings2 className="h-3 w-3" aria-hidden />
          <span className="truncate max-w-[280px]">{summary}</span>
          <span aria-hidden>·</span>
          <span>{formatTime(message.occurredAt)}</span>
        </p>
      </div>
    );
  }

  const isOptimistic = message.metadata?.optimistic === true;
  const profile = !isAi && message.userId && avatarFor ? avatarFor(message.userId) : null;
  const displayName = profile?.displayName ?? author ?? (isAi ? t("common:chat.bearName") : t("common:chat.caregiver"));
  const visibleBody = isAi ? stripLeadingBearIdentity(message.body) : message.body;

  const avatarNode = isAi ? (
    <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
  ) : (
    <Avatar className="h-8 w-8 shrink-0">
      {profile?.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt={displayName} /> : null}
      <AvatarFallback className="text-sm font-semibold">{initials(displayName)}</AvatarFallback>
    </Avatar>
  );

  return (
    <div
      className={cn(
        "flex w-full items-end gap-2",
        isMine ? "justify-end" : "justify-start",
        isOptimistic && "opacity-60",
      )}
    >
      {!isMine && avatarNode}
      <div className={cn("flex max-w-[78%] flex-col gap-1", isMine ? "items-end" : "items-start")}>
        {!isMine && (author || isAi) ? (
          <span className="px-1 text-sm font-medium text-muted-foreground">{displayName}</span>
        ) : null}
        <div
          className={cn(
            "whitespace-pre-wrap break-words",
            isAi
              ? "bubble-bear-update bubble-bear-update-title chat-bubble p-3 text-base leading-relaxed"
              : isMine
                ? "rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm leading-snug text-primary-foreground shadow-sm"
                : "rounded-2xl rounded-bl-md bg-muted px-3.5 py-2 text-sm leading-snug text-foreground shadow-sm",
          )}
        >
          <MentionRichText body={visibleBody} bear={isAi} />
          {!isMine && message.toolCalls.length > 0 && <ToolTrace traces={message.toolCalls} bear={isAi} />}
        </div>
        <div
          className={cn(
            "flex items-center gap-1.5 px-1 text-sm text-muted-foreground",
            isMine ? "justify-end" : "justify-start",
          )}
        >
          <SourceTag source={message.source} />
          <span aria-hidden>·</span>
          <span>{isOptimistic ? t("common:chat.sending") : formatTime(message.occurredAt)}</span>
        </div>
      </div>
    </div>
  );
}
