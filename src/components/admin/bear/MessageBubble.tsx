import { useState } from "react";
import { ChevronDown, ChevronRight, Smartphone, Globe, Settings2, FileText } from "lucide-react";

import type { UnifiedMessageRow } from "@/server/unifiedChat.server";
import type { BearToolTrace } from "@/server/bearAgent.server";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { parseMentionSegments } from "@/lib/medical/docMentions";
import { dispatchOpenDocument } from "@/components/admin/medical/MedicalDocumentDrawerProvider";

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

function MentionRichText({ body }: { body: string }) {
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
            className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-primary/15 px-1.5 py-0.5 text-[12px] font-medium text-primary hover:bg-primary/25"
          >
            <FileText className="h-3 w-3" aria-hidden />
            {seg.title}
          </button>
        ),
      )}
    </>
  );
}

function ToolTrace({ traces }: { traces: BearToolTrace[] }) {
  const [open, setOpen] = useState(false);
  if (!traces.length) return null;
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60",
          "px-2 py-0.5 text-[11px] font-medium text-muted-foreground",
          "hover:bg-background hover:text-foreground transition-colors",
        )}
        aria-expanded={open}
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <Settings2 className="h-3 w-3" /> Acted on the app · {traces.length}
      </button>
      {open && (
        <ul className="mt-2 space-y-1.5 rounded-lg border border-border/60 bg-background/40 p-2 text-xs">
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
                <p className="font-mono text-[11px] text-muted-foreground">{t.name}</p>
                <p className="text-foreground">{t.summary}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MessageBubble({ message, currentUserId, avatarFor }: Props) {
  const isSystem = message.senderType === "system";
  const isAi = message.senderType === "ai";
  const isParent = message.senderType === "parent";
  const author = (message.metadata?.author_display_name as string | undefined) ?? null;
  // iMessage alignment: only the current viewer's own messages go to the right.
  const isMine = isParent && !!currentUserId && message.userId === currentUserId;

  if (isSystem) {
    return (
      <div className="my-3 flex justify-center">
        <p className="rounded-full bg-muted/60 px-3 py-1 text-[11px] uppercase tracking-wider text-muted-foreground">
          {message.body}
        </p>
      </div>
    );
  }

  // Collapsed muted style for transactional command acks ("Plan updated · 14:32")
  if (isAi && message.messageClass === "command") {
    const summary =
      message.toolCalls[0]?.summary ?? message.body.slice(0, 80) ?? "Action completed";
    return (
      <div className="my-1 flex justify-center">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground">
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
  const displayName = profile?.displayName ?? author ?? (isAi ? "Bear-Brother" : "Caregiver");

  const avatarNode = isAi ? (
    <Avatar className="h-8 w-8 shrink-0 bg-amber-100">
      <AvatarFallback className="bg-amber-100 text-base">🐻</AvatarFallback>
    </Avatar>
  ) : (
    <Avatar className="h-8 w-8 shrink-0">
      {profile?.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt={displayName} /> : null}
      <AvatarFallback className="text-[11px] font-semibold">{initials(displayName)}</AvatarFallback>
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
          <span className="px-1 text-[11px] font-medium text-muted-foreground">{displayName}</span>
        ) : null}
        <div
          className={cn(
            "whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-snug shadow-sm",
            isMine
              ? "rounded-br-md bg-primary text-primary-foreground"
              : "rounded-bl-md bg-muted text-foreground",
          )}
        >
          <MentionRichText body={message.body} />
          {!isMine && message.toolCalls.length > 0 && <ToolTrace traces={message.toolCalls} />}
        </div>
        <div
          className={cn(
            "flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground",
            isMine ? "justify-end" : "justify-start",
          )}
        >
          <SourceTag source={message.source} />
          <span aria-hidden>·</span>
          <span>{isOptimistic ? "Sending…" : formatTime(message.occurredAt)}</span>
        </div>
      </div>
    </div>
  );
}
