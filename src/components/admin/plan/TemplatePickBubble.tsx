/**
 * Bear-brown note on a prepared day: which template the bear used and why —
 * learned from a lived day, borrowed from a neighbouring weekday, or one of
 * several variants. The parent confirms with one tap or switches variant.
 * Speaks only when there is something to know (`shouldShowTemplatePickNote`).
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";
import { X } from "lucide-react";
import { toast } from "sonner";

import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { AsyncButton } from "@/components/ui/async-button";
import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { applyTemplateHardOverwriteFn } from "@/server/dayPlanCore.functions";
import {
  acknowledgeDayTemplatePickFn,
  getDayTemplatePickFn,
} from "@/server/templateLearning.functions";
import type { DayTemplatePickNote } from "@elija-os/core/planner/templateLearning";

export function TemplatePickBubble({
  planDate,
  onChanged,
}: {
  planDate: string;
  onChanged?: () => Promise<void> | void;
}) {
  const { t, i18n } = useTranslation(["planner"]);
  const loadNote = useServerFn(getDayTemplatePickFn);
  const ackNote = useServerFn(acknowledgeDayTemplatePickFn);
  const applyTemplate = useServerFn(applyTemplateHardOverwriteFn);
  const [note, setNote] = useState<DayTemplatePickNote | null>(null);

  useEffect(() => {
    let alive = true;
    setNote(null);
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      try {
        const n = await loadNote({ data: { accessToken, planDate } });
        if (alive) setNote(n);
      } catch {
        /* a missing note is never an error for the parent */
      }
    })();
    return () => {
      alive = false;
    };
  }, [planDate, loadNote]);

  if (!note) return null;
  const locale = dateLocaleFor(i18n.language);
  const weekday = format(parseISO(planDate), "EEEE", { locale });
  const fromDay = note.learnedFromDate
    ? format(parseISO(note.learnedFromDate), "EEEE, d. MMMM", { locale })
    : null;

  const title = note.ambiguous
    ? t("planner:learning.bubble.ambiguous", { name: note.templateName })
    : note.match !== "exact"
      ? t("planner:learning.bubble.borrowed", { weekday, name: note.templateName })
      : t("planner:learning.bubble.learned", { name: note.templateName });
  const detail = note.ambiguous
    ? t("planner:learning.bubble.ambiguousHint")
    : note.match !== "exact"
      ? t("planner:learning.bubble.borrowedHint", { weekday })
      : fromDay
        ? t("planner:learning.bubble.learnedHint", { date: fromDay })
        : t("planner:learning.bubble.learnedHintNoDate");

  const acknowledge = async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("auth");
    await ackNote({ data: { accessToken, planDate } });
    setNote(null);
  };

  const switchTo = async (alt: { id: string; name: string }) => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("auth");
    await applyTemplate({ data: { accessToken, planDate, templateId: alt.id } });
    setNote(null);
    await onChanged?.();
    toast.success(t("planner:learning.bubble.switched", { name: alt.name }));
  };

  return (
    <div className="mb-3 flex items-end gap-2" role="status" data-template-pick-note="">
      <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
      <div className="bubble-bear-update relative min-w-0 flex-1 chat-bubble p-3 pr-12">
        <p className="bubble-bear-update-title text-base font-semibold leading-snug">{title}</p>
        <p className="bubble-bear-update-meta mt-1 text-sm font-semibold leading-snug">{detail}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <AsyncButton
            type="button"
            className="bubble-bear-update-primary min-h-11 rounded-full px-5 text-base font-semibold"
            onClick={acknowledge}
          >
            {t("planner:learning.bubble.ok")}
          </AsyncButton>
          {note.alternatives.map((alt) => (
            <AsyncButton
              key={alt.id}
              type="button"
              className="bubble-bear-update-secondary min-h-11 max-w-full rounded-full px-4 text-base font-semibold"
              onClick={() => switchTo(alt)}
              errorToast={t("planner:learning.bubble.switchFailed")}
            >
              <span className="truncate">
                {t("planner:learning.bubble.instead", { name: alt.name })}
              </span>
            </AsyncButton>
          ))}
        </div>
        <AsyncButton
          type="button"
          aria-label={t("planner:autoUpdate.hide")}
          className="bubble-bear-update-close absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full"
          onClick={acknowledge}
        >
          <X className="h-5 w-5" aria-hidden />
        </AsyncButton>
      </div>
    </div>
  );
}
