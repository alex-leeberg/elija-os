/**
 * The bear's day note about the template (PO 2026-11-19).
 * Live (today): ALWAYS a status, right under the Now box — adjusted, a
 * suggestion, or a calm "checked, nothing changed / still learning / off".
 * Plan (one day): only when something concerns exactly this day's template.
 * "Prüfen" opens the day review (this template only); the general review sits
 * one tap deeper. Pure presentation: it never edits the day itself.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, X } from "lucide-react";

import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { AsyncButton } from "@/components/ui/async-button";
import { cn } from "@/lib/utils";
import { resolveDayUpdateStatus } from "@elija-os/core/planner/autoUpdateDayRefresh";
import { AUTO_UPDATE_THRESHOLDS } from "@elija-os/core/planner/templateAutoUpdate";

import { STATUS_ICON, dayEyebrow, dayStatusCopy, recentSinceFor } from "./dayStatusCopy";
import { TemplateAutoUpdateDrawer } from "./TemplateAutoUpdateDrawer";
import { TemplateDayUpdateDrawer } from "./TemplateDayUpdateDrawer";
import { useDayAutoUpdateStatus } from "./useDayAutoUpdateStatus";
import { useTemplateAutoUpdates } from "./useTemplateAutoUpdates";

export function TemplateAutoUpdateBubble({ placement = "live", planDate }: { placement?: "live" | "plan"; planDate?: string }) {
  const { t, i18n } = useTranslation(["planner"]);
  const { state, status, acknowledgeInPlan, acknowledge } = useDayAutoUpdateStatus(planDate);
  const [dayOpen, setDayOpen] = useState(false);

  const drawers = planDate ? <TemplateDayUpdateDrawer open={dayOpen} onOpenChange={setDayOpen} planDate={planDate} /> : null;
  if (!status || !state || !planDate) {
    return placement === "live" && planDate && status !== null ? (
      <div className="my-2 flex w-full items-end gap-2 pl-1" role="status" aria-busy="true">
        <BearPersonaAvatar size={32} shape="circle" outlined className="mb-1 shrink-0" />
        <span className="bear-status-line flex min-h-12 min-w-0 flex-1 items-center chat-bubble px-3.5 py-2.5">
          <span className="bear-status-line-text text-base leading-snug">{t("planner:autoUpdate.sequence.loading")}</span>
        </span>
        {drawers}
      </div>
    ) : dayOpen ? drawers : null;
  }

  const resolved = resolveDayUpdateStatus({
    placement,
    entries: state.entries,
    mark: status.mark,
    templateId: status.templateId,
    mode: status.mode,
    daysSeen: status.daysSeen,
    minDays: status.minDays || AUTO_UPDATE_THRESHOLDS.standard.minDays,
    recentSince: recentSinceFor(status.planDate),
  });
  if (!resolved) return dayOpen ? drawers : null;

  const { kind, entries } = resolved;
  const names = [...new Set(entries.map((e) => e.templateName).filter(Boolean))];
  const copy = dayStatusCopy(kind, status, t, i18n.language, names, entries[0]?.createdAt);
  const Icon = STATUS_ICON[kind];
  const loud = kind === "updated" || kind === "proposal";
  const thumbs = loud ? [...entries.flatMap((e) => e.added), ...entries.flatMap((e) => e.moved ?? [])].slice(0, 4) : [];
  const addedCount = entries.reduce((n, e) => n + e.added.length, 0);
  const movedCount = entries.reduce((n, e) => n + (e.moved ?? []).length, 0);
  const removedCount = entries.reduce((n, e) => n + e.removed.length, 0);
  const meta = loud
    ? [
        addedCount ? t("planner:autoUpdate.metaAdded", { count: addedCount }) : null,
        movedCount ? t("planner:autoUpdate.metaMoved", { count: movedCount }) : null,
        removedCount ? t("planner:autoUpdate.metaRemoved", { count: removedCount }) : null,
      ].filter(Boolean).join(" · ")
    : "";
  // A day without its own mark (prepared after the change) is quieted via the entries themselves.
  const dismissInPlan = async () => {
    await acknowledgeInPlan();
    if (resolved.unmarked) {
      const ids = entries.filter((e) => e.status === "applied" && !e.seenAt).map((e) => e.id);
      if (ids.length) await acknowledge(ids);
    }
  };
  // Always the day review (this template only); the general review sits inside it.
  const opensDay = entries.length > 0;
  const openReview = async () => {
    setDayOpen(true);
    if (placement === "plan") await acknowledgeInPlan();
  };

  if (!loud) {
    // Calm Live line: one quiet tap target, details live in the day review.
    return (
      <>
        <button
          type="button"
          onClick={() => void openReview()}
          data-auto-update-status={kind}
          className="bear-status-line-row group my-2 flex w-full items-end gap-2 rounded-3xl pl-1 text-left"
        >
          <BearPersonaAvatar size={32} shape="circle" outlined className="mb-1 shrink-0" />
          <span className="bear-status-line flex min-h-12 min-w-0 flex-1 items-center gap-2 chat-bubble px-3.5 py-2.5 transition-colors">
          <span className="min-w-0 flex-1">
            <span className="bear-status-line-eyebrow flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="shrink-0">{copy.chip}</span>
              <span aria-hidden>·</span>
              <span className="truncate">{status.templateName ?? dayEyebrow(status, t, i18n.language, { withDay: placement !== "live" })}</span>
            </span>
            <span className="bear-status-line-text mt-0.5 block text-base leading-snug">{copy.title}</span>
          </span>
          <ChevronRight className="bear-status-line-chevron h-5 w-5 shrink-0" aria-hidden />
          </span>
          <span className="sr-only">{t(opensDay ? "planner:autoUpdate.day.reviewAgain" : "planner:autoUpdate.day.details")}</span>
        </button>
        {drawers}
      </>
    );
  }

  return (
    <>
      <div
        className={cn("flex items-end gap-2", placement === "live" ? "my-2 pl-1" : "mb-3")}
        role="status"
        data-auto-update-status={kind}
      >
        <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
        <div className={cn("bubble-bear-update relative min-w-0 flex-1 chat-bubble p-3", placement === "plan" && "pr-12")}>
          <p className="bubble-bear-update-meta flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
            <span className="bubble-bear-update-chip inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5">
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {copy.chip}
            </span>
            <span className="truncate">{dayEyebrow(status, t, i18n.language, { withDay: placement !== "live" })}</span>
          </p>
          <p className="bubble-bear-update-title mt-1.5 text-base font-semibold leading-snug">{copy.title}</p>
          {thumbs.length || meta ? (
            <div className="mt-2 flex items-center gap-2">
              {thumbs.length ? (
                <span className="flex -space-x-2" aria-hidden>
                  {thumbs.map((a) => (
                    <span key={a.itemId || a.conceptId} className="bubble-bear-update-thumb overflow-hidden rounded-xl">
                      <UniversalIcon source={{ kind: "concept", conceptId: a.conceptKey ?? "", fallbackGlyph: null }} size="sm" crop />
                    </span>
                  ))}
                </span>
              ) : null}
              <span className="bubble-bear-update-meta text-sm font-semibold">{meta}</span>
            </div>
          ) : null}
          <AsyncButton type="button" className="bubble-bear-update-primary mt-3 min-h-11 rounded-full px-5 text-base font-semibold" onClick={openReview}>
            {t("planner:autoUpdate.review")}
          </AsyncButton>
          {placement === "plan" ? (
            <AsyncButton
              type="button"
              aria-label={t("planner:autoUpdate.hide")}
              className="bubble-bear-update-close absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full"
              onClick={dismissInPlan}
            >
              <X className="h-5 w-5" aria-hidden />
            </AsyncButton>
          ) : null}
        </div>
      </div>
      {drawers}
    </>
  );
}

/** Template editor: the bear's unread note about exactly the template on screen. */
export function TemplateAutoUpdateTemplateNote({ templateId }: { templateId: string }) {
  const { t } = useTranslation(["planner"]);
  const { state, acknowledge } = useTemplateAutoUpdates();
  const [open, setOpen] = useState(false);
  const unseen = (state?.entries ?? []).filter(
    (e) => e.templateId === templateId && (e.status === "applied" || e.status === "proposed") && !e.seenAt,
  );
  const drawer = <TemplateAutoUpdateDrawer open={open} onOpenChange={setOpen} />;
  if (!unseen.length) return open ? drawer : null;
  const proposing = unseen.every((e) => e.status === "proposed");
  const name = unseen[0].templateName;
  return (
    <>
      <div className="mb-3 flex items-end gap-2" role="status">
        <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
        <div className="bubble-bear-update relative min-w-0 flex-1 chat-bubble p-3 pr-12">
          <p className="bubble-bear-update-title text-base font-semibold leading-snug">
            {t(proposing ? "planner:autoUpdate.bubbleProposal" : "planner:autoUpdate.bubble", { count: 1, names: name })}
          </p>
          <AsyncButton type="button" className="bubble-bear-update-primary mt-3 min-h-11 rounded-full px-5 text-base font-semibold" onClick={() => setOpen(true)}>
            {t("planner:autoUpdate.review")}
          </AsyncButton>
          <AsyncButton
            type="button"
            aria-label={t("planner:autoUpdate.hide")}
            className="bubble-bear-update-close absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full"
            onClick={() => acknowledge(unseen.map((e) => e.id))}
          >
            <X className="h-5 w-5" aria-hidden />
          </AsyncButton>
        </div>
      </div>
      {drawer}
    </>
  );
}
