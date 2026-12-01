/**
 * Parent Live: an hourglass whose sand ran through shows here like a message,
 * with the ways to handle it. Presentation over `wish_promises` + the existing
 * "queue next" insert — never a second planner path.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageCircleWarning } from "lucide-react";
import { WishPromiseDrawer } from "@/components/live/WishPromiseDrawer";
import type { WishConcept } from "@/components/live/KidMessageBubbles";
import { Archive, Hourglass as HourglassIcon, ListPlus, Plus } from "lucide-react";
import { AsyncButton } from "@/components/ui/async-button";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { useLiveState } from "@/lib/live/liveStateContext";
import { usePromiseClock, useWishPromises } from "@/lib/kid/useWishPromises";
import { berlinDay, promiseState, startTimer, visiblePromises } from "@elija-os/core/kid/wishPromise";

export function DuePromiseBanner({ onQueue, childName, replacementOptions }: { onQueue?: (wish: { conceptId: string }) => Promise<boolean | void> | boolean | void; childName?: string; replacementOptions?: WishConcept[] }) {
  const [altFor, setAltFor] = useState<string | null>(null);
  const { t } = useTranslation(["live"]);
  const { familyId } = useLiveState();
  const promises = useWishPromises(familyId);
  const now = usePromiseClock() || Date.now();
  const today = berlinDay(now);
  const due = visiblePromises(promises.list, now, today).filter((p) => p.kind === "timer" && promiseState(p, now, today) === "due");
  const altPromise = altFor ? promises.list.find((x) => x.id === altFor) ?? null : null;
  if (!due.length && !altPromise) return null;
  const btn = "min-h-11 rounded-full px-4 text-base font-semibold";
  return (
    <div className="mb-3 flex flex-col gap-2">
      {due.map((p) => (
        <div key={p.id} role="status" className="promise-card-later promise-due-glow flex flex-col gap-3 rounded-3xl p-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-card">
              {p.conceptId ? <UniversalIcon source={{ kind: "concept", conceptId: p.conceptId, fallbackGlyph: null }} size="sm" crop className="h-full w-full" /> : <HourglassIcon className="h-6 w-6" aria-hidden />}
            </span>
            <span className="flex flex-col">
              <span className="text-base font-semibold">{t("live:promise.parent.dueBannerTitle", { label: p.label })}</span>
              <span className="text-sm">{t("live:promise.parent.dueBannerHint", { childName: childName ?? "" })}</span>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {onQueue && p.conceptId ? (
              <AsyncButton className={`${btn} border border-emerald-600/40 bg-emerald-100 text-emerald-900 hover:bg-emerald-200`} onClick={async () => {
                const r = await onQueue({ conceptId: p.conceptId! });
                if (r === false) return;
                await promises.update(p.id, { status: "done" });
              }}><ListPlus className="h-5 w-5" aria-hidden />{t("live:promise.parent.dueQueueShort")}</AsyncButton>
            ) : null}
            {[10, 15].map((m) => (
              <AsyncButton key={m} variant="outline" className={`${btn} border-amber-500/50 bg-amber-50 text-amber-900 hover:bg-amber-100`} onClick={async () => { await promises.update(p.id, startTimer(Date.now(), m)); }}>
                <Plus className="h-5 w-5" aria-hidden />{t("live:promise.parent.dueExtend", { count: m })}
              </AsyncButton>
            ))}
            {p.conceptId && replacementOptions?.length ? (
              <button type="button" className={`${btn} inline-flex items-center gap-2 border border-yellow-500/50 bg-yellow-50 text-yellow-900 hover:bg-yellow-100`} onClick={() => setAltFor(p.id)}>
                <MessageCircleWarning className="h-5 w-5" aria-hidden />{t("live:promise.parent.dueAlternative")}
              </button>
            ) : null}
            <AsyncButton variant="ghost" className={`${btn} text-slate-700`} onClick={async () => { await promises.update(p.id, { status: "done" }); }}>
              <Archive className="h-5 w-5" aria-hidden />{t("live:promise.parent.dueEnd")}
            </AsyncButton>
          </div>
        </div>
      ))}
      {altPromise && altPromise.conceptId ? (
        <WishPromiseDrawer open mode="gentle" concept={{ conceptId: altPromise.conceptId, label: altPromise.label } as WishConcept} messageId={altPromise.messageId ?? altPromise.id} promise={altPromise} onOpenChange={(o) => { if (!o) setAltFor(null); }} create={promises.create} update={promises.update} replacementOptions={replacementOptions} onQueueReplacement={onQueue ? async (c) => (await onQueue({ conceptId: c.conceptId })) !== false : undefined} history={promises.list} childName={childName} />
      ) : null}
    </div>
  );
}
