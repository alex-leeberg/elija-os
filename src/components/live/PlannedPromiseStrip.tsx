/**
 * Parent Live: the hourglass of a promised card, docked above that card —
 * same amber look as the Kid View. Tap opens the existing promise drawer.
 * Presentation over `wish_promises` only.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Hourglass as HourglassIcon } from "lucide-react";
import { WishPromiseDrawer } from "@/components/live/WishPromiseDrawer";
import { usePromiseClock, type useWishPromises } from "@/lib/kid/useWishPromises";
import type { WishPromise } from "@elija-os/core/kid/wishPromise";
import { berlinDay } from "@elija-os/core/kid/wishPromise";
import { effectivePromise } from "@elija-os/core/kid/promisePlan";

/** The promise comes from the editor's single `useWishPromises` (one realtime channel for the whole day). */
export function PlannedPromiseStrip({ promise: raw, promises, childName, onQueueReplacement }: { promise: WishPromise; promises: ReturnType<typeof useWishPromises>; childName?: string; onQueueReplacement?: (c: { conceptId: string; label: string }) => Promise<boolean> | void }) {
  const { t } = useTranslation(["live"]);
  const now = usePromiseClock() || Date.now();
  const [open, setOpen] = useState(false);
  if (!raw.conceptId) return null;
  const p = effectivePromise(raw, berlinDay(now));
  const left = p.targetAt ? Math.max(0, Date.parse(p.targetAt) - now) : 0;
  const mins = Math.round(left / 60_000);
  const rest = mins >= 60 ? t("live:promise.parent.stripHours", { n: (Math.round(mins / 30) / 2).toLocaleString() }) : t("live:promise.parent.stripMinutes", { n: mins });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="promise-card-later mb-1 flex min-h-11 w-full items-center gap-2 rounded-2xl px-3 py-1.5 text-left active:scale-[0.99]">
        <HourglassIcon className="h-5 w-5 shrink-0" aria-hidden />
        <span className="flex-1 text-base font-semibold">{left > 0 ? rest : t("live:promise.parent.stripDue")}</span>
        {raw.targetTime ? <span className="text-base font-semibold">{raw.targetTime}</span> : null}
        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
      </button>
      {open ? (
        <WishPromiseDrawer open mode="manage" concept={{ conceptId: raw.conceptId, label: raw.label }} messageId={raw.messageId ?? ""} promise={raw} onOpenChange={(o) => { if (!o) setOpen(false); }} create={promises.create} update={promises.update} history={promises.list} childName={childName} onQueueReplacement={onQueueReplacement} />
      ) : null}
    </>
  );
}
