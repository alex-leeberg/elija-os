/**
 * ServiceInboxDrawer — the founder-side service desk.
 *
 * A two-pane Zendesk-style flow squeezed into one mobile-first fullscreen
 * surface: the thread list, and (once a thread is picked) the conversation with
 * an inline reply box. Replies leave through the normal email queue, so the
 * founder never has to leave the app to answer a customer.
 */
import { guessTextLocale } from "@elija-os/core/support/guessTextLocale";
import { groupSupportThreads, type ThreadGroup } from "@elija-os/core/support/threadGrouping";
import { requestSupportUnreadRefresh } from "@/lib/support/useSupportUnread";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ChevronDown, ChevronUp, Inbox, Layers, Mail, ShieldAlert, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import { FullscreenModal } from "@/components/ui/fullscreen-modal";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { SmartTextarea } from "@/components/ui/smart-input";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { cn } from "@/lib/utils";
import {
  fetchSupportThread,
  fetchSupportThreads,
  sendSupportReply,
  updateSupportThreadStatus,
  updateSupportThreadsStatusBulk,
} from "@/server/support.functions";

type Scope = "inbox" | "closed" | "spam";
type ThreadSummary = Awaited<ReturnType<typeof fetchSupportThreads>>["threads"][number];
type ThreadDetail = Awaited<ReturnType<typeof fetchSupportThread>>;

export function ServiceInboxDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const { t, i18n } = useTranslation(["support"]);
  const loadThreads = useServerFn(fetchSupportThreads);
  const loadThread = useServerFn(fetchSupportThread);
  const setStatus = useServerFn(updateSupportThreadStatus);
  const setStatusBulk = useServerFn(updateSupportThreadsStatusBulk);
  const sendReply = useServerFn(sendSupportReply);

  const [scope, setScope] = useState<Scope>("inbox");
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [expandedStacks, setExpandedStacks] = useState<Record<string, boolean>>({});
  // German by default; an English thread or English-looking text suggests EN; a tap always wins.
  const [pickedLocale, setPickedLocale] = useState<"de" | "en" | null>(null);
  const threadLocale: "de" | "en" = detail?.thread.locale === "en" ? "en" : "de";
  const effectiveLocale = pickedLocale ?? (reply.trim() ? guessTextLocale(reply, threadLocale) : threadLocale);

  const groups = useMemo(() => groupSupportThreads(threads), [threads]);

  const refresh = useCallback(
    async (nextScope: Scope) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      setLoading(true);
      try {
        const res = await loadThreads({ data: { accessToken, scope: nextScope } });
        setThreads(res.threads);
      } catch {
        toast.error(t("support:inbox.loadFailed"));
      } finally {
        setLoading(false);
      }
    },
    [loadThreads, t],
  );

  useEffect(() => {
    if (!open) {
      setDetail(null);
      setReply("");
      return;
    }
    void refresh(scope);
  }, [open, scope, refresh]);

  async function openThread(id: string) {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      setDetail(await loadThread({ data: { accessToken, threadId: id } }));
      setReply("");
      requestSupportUnreadRefresh();
    } catch {
      toast.error(t("support:inbox.loadFailed"));
    }
  }

  async function handleReply() {
    if (!detail) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const res = await sendReply({
      data: { accessToken, threadId: detail.thread.id, body: reply, locale: effectiveLocale },
    });
    toast.success(res.queued ? t("support:inbox.replySent") : t("support:inbox.replyStored"));
    setReply("");
    setPickedLocale(null);
    await openThread(detail.thread.id);
    await refresh(scope);
  }

  async function changeStatus(status: "open" | "closed", isSpam?: boolean) {
    if (!detail) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    await setStatus({ data: { accessToken, threadId: detail.thread.id, status, isSpam } });
    setDetail(null);
    requestSupportUnreadRefresh();
    await refresh(scope);
  }

  async function closeStack(group: ThreadGroup<ThreadSummary>) {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    await setStatusBulk({
      data: { accessToken, threadIds: group.threads.map((item) => item.id), status: "closed" },
    });
    toast.success(t("support:inbox.stackClosed"));
    setExpandedStacks((prev) => ({ ...prev, [group.key]: false }));
    requestSupportUnreadRefresh();
    await refresh(scope);
  }

  function toggleStack(key: string) {
    setExpandedStacks((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const dateFmt = new Intl.DateTimeFormat(i18n.resolvedLanguage === "en" ? "en-GB" : "de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <FullscreenModal
      open={open}
      onOpenChange={onOpenChange}
      title={t("support:inbox.title")}
      description={t("support:inbox.description")}
      zClassName="z-[130]"
      contentClassName="light-overlay-blue light-hue-blue"
      headerClassName="light-overlay-header"
      titleClassName="text-slate-900"
      descriptionClassName="text-slate-600"
      closeClassName="bg-white border-slate-200/90 text-slate-800 hover:bg-slate-50 shadow-sm"
    >
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4 overflow-x-hidden p-4 sm:p-6">
        {detail ? (
          <>
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="focus-ring inline-flex min-h-11 items-center gap-2 self-start rounded-full border border-slate-200/80 bg-white px-4 text-base font-semibold text-slate-800 shadow-sm transition-colors hover:border-primary/40 hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4 text-primary" aria-hidden />
              {t("support:inbox.back")}
            </button>

            <header className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <h3 className="text-base font-semibold text-slate-900">{detail.thread.subject}</h3>
              <p className="mt-1 text-sm text-slate-600 [overflow-wrap:anywhere]">
                {detail.thread.fromName ? `${detail.thread.fromName} · ` : ""}
                {detail.thread.fromEmail}
              </p>
            </header>

            <ol className="grid min-w-0 grid-cols-1 gap-3">
              {detail.messages.map((message) => (
                <li
                  key={message.id}
                  className={cn(
                    "rounded-2xl border bg-white p-4 shadow-sm",
                    message.direction === "outbound"
                      ? "border-sky-300 ring-1 ring-sky-200/70"
                      : "border-slate-200/80",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <span className={message.direction === "outbound" ? "text-primary" : "text-slate-700"}>
                      {message.direction === "outbound"
                        ? t("support:inbox.you")
                        : (detail.thread.fromName ?? detail.thread.fromEmail)}
                    </span>
                    <span>{dateFmt.format(new Date(message.createdAt))}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed text-slate-800">
                    {message.body}
                  </p>
                  {message.recipientEmail || message.hasAttachments ? (
                    <p className="mt-2 text-sm text-slate-600">
                      {message.recipientEmail ? t("support:inbox.toAddress", { address: message.recipientEmail }) : null}
                      {message.recipientEmail && message.hasAttachments ? " · " : null}
                      {message.hasAttachments ? t("support:inbox.attachment") : null}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>

            <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <SmartTextarea
                value={reply}
                onChange={setReply}
                title={t("support:inbox.replyTitle")}
                placeholder={t("support:inbox.replyPlaceholder")}
                maxLength={4000}
              />
              <div role="radiogroup" aria-label={t("support:inbox.replyLanguage")} className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-700">{t("support:inbox.replyLanguage")}</span>
                {(["de", "en"] as const).map((lng) => (
                  <button
                    key={lng}
                    type="button"
                    role="radio"
                    aria-checked={effectiveLocale === lng}
                    onClick={() => setPickedLocale(lng)}
                    className={`min-h-11 rounded-full border px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      effectiveLocale === lng
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-slate-200 bg-white text-slate-700 hover:border-primary/40"
                    }`}
                  >
                    {lng === "de" ? "Deutsch" : "English"}
                  </button>
                ))}
              </div>
              <AsyncButton className="h-12 w-full" disabled={!reply.trim()} onClick={handleReply}>
                {t("support:inbox.sendReply")}
              </AsyncButton>
              <div className="flex flex-wrap gap-2">
                <AsyncButton
                  variant="secondary"
                  className="h-11 flex-1 border border-slate-200 bg-white text-slate-800 shadow-sm hover:bg-slate-50"
                  onClick={() => changeStatus("closed")}
                >
                  <CheckCircle2 className="mr-2 h-4 w-4 text-primary" aria-hidden />
                  {t("support:inbox.close")}
                </AsyncButton>
                <AsyncButton
                  variant="secondary"
                  className="h-11 flex-1 border border-slate-200 bg-white text-slate-800 shadow-sm hover:bg-slate-50"
                  onClick={() => changeStatus("closed", !detail.thread.isSpam)}
                >
                  <ShieldAlert className="mr-2 h-4 w-4 text-primary" aria-hidden />
                  {detail.thread.isSpam ? t("support:inbox.notSpam") : t("support:inbox.markSpam")}
                </AsyncButton>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm">
              <SegmentedTabs<Scope>
                value={scope}
                onChange={setScope}
                ariaLabel={t("support:inbox.title")}
                tabs={[
                  { value: "inbox", label: t("support:inbox.tabs.inbox") },
                  { value: "closed", label: t("support:inbox.tabs.closed") },
                  { value: "spam", label: t("support:inbox.tabs.spam") },
                ]}
              />
            </div>

            {groups.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
                <Inbox className="mx-auto h-6 w-6 text-primary" aria-hidden />
                <p className="mt-2 text-base font-medium text-slate-700">
                  {loading ? t("support:inbox.loading") : t("support:inbox.empty")}
                </p>
              </div>
            ) : (
              <ul className="grid min-w-0 grid-cols-1 gap-3.5">
                {groups.map((group) => {
                  if (!group.isStack) {
                    const thread = group.latest;
                    return (
                      <li key={group.key}>
                        <button
                          type="button"
                          onClick={() => openThread(thread.id)}
                          className="focus-ring flex min-h-14 w-full items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition-colors hover:border-primary/50"
                        >
                          <Mail className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-base font-semibold text-slate-900">
                              {thread.subject}
                            </span>
                            <span className="mt-0.5 block break-words text-sm text-slate-600 [overflow-wrap:anywhere]">
                              {thread.fromName ? `${thread.fromName} · ` : ""}
                              {thread.fromEmail} · {dateFmt.format(new Date(thread.lastMessageAt))}
                            </span>
                          </span>
                          {thread.status === "open" ? (
                            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                              {t("support:inbox.new")}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  }

                  const expanded = Boolean(expandedStacks[group.key]);
                  const hasOpen = group.threads.some((item) => item.status === "open");
                  return (
                    <li key={group.key} className="mb-2 flex flex-col gap-2">
                      <div className="inbox-stack-card rounded-2xl border border-slate-200/90 bg-white p-4">
                        <div className="flex items-start gap-3">
                          <Layers className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                          <button
                            type="button"
                            onClick={() => toggleStack(group.key)}
                            aria-expanded={expanded}
                            className="focus-ring min-w-0 flex-1 rounded-lg text-left"
                          >
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                                {t("support:inbox.stackBadge", { count: group.threads.length })}
                              </span>
                              {hasOpen ? (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-sky-800">
                                  {t("support:inbox.new")}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-1.5 block truncate text-base font-semibold text-slate-900">
                              {group.latest.subject}
                            </span>
                            <span className="mt-0.5 block break-words text-sm text-slate-600 [overflow-wrap:anywhere]">
                              {group.latest.fromName ? `${group.latest.fromName} · ` : ""}
                              {group.latest.fromEmail} · {dateFmt.format(new Date(group.latest.lastMessageAt))}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleStack(group.key)}
                            aria-label={
                              expanded
                                ? t("support:inbox.stackCollapse")
                                : t("support:inbox.stackExpand", { count: group.threads.length })
                            }
                            className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-primary transition-colors hover:bg-slate-50"
                          >
                            {expanded ? (
                              <ChevronUp className="h-5 w-5" aria-hidden />
                            ) : (
                              <ChevronDown className="h-5 w-5" aria-hidden />
                            )}
                          </button>
                        </div>

                        {scope === "inbox" ? (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                            <AsyncButton
                              variant="secondary"
                              className="h-11 border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm hover:border-primary/40 hover:bg-slate-50"
                              onClick={() => closeStack(group)}
                            >
                              <CheckCircle2 className="mr-2 h-4 w-4 text-primary" aria-hidden />
                              {t("support:inbox.stackCloseAll")}
                            </AsyncButton>
                          </div>
                        ) : null}
                      </div>

                      {expanded ? (
                        <ul className="mt-2 ml-4 grid min-w-0 grid-cols-1 gap-2 border-l-2 border-primary/25 pl-3">
                          {group.threads.map((thread) => (
                            <li key={thread.id}>
                              <button
                                type="button"
                                onClick={() => openThread(thread.id)}
                                className="focus-ring flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-left shadow-sm transition-colors hover:border-primary/50"
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  <Mail className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                                  <span className="truncate text-sm font-medium text-slate-800">
                                    {dateFmt.format(new Date(thread.lastMessageAt))}
                                  </span>
                                </span>
                                {thread.status === "open" ? (
                                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                                    {t("support:inbox.new")}
                                  </span>
                                ) : null}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </FullscreenModal>
  );
}
