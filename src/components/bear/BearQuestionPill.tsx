/**
 * BearQuestionPill — the ONE way the Bear asks something.
 *
 *   ( logo )  Energie anpassen?   ( ✓ )  ( ✕ )
 *
 * Used for every confirmation and every suggestion, on the parent Live card and
 * on the Kid canvas, so the child never sees a second visual language. The pill
 * is allowed to OVERLAY whatever sits below it — no box grows to make room.
 *
 * Entry choreography: the white logo circle pops first, the question surface
 * then unrolls to the right out of that circle, the answer buttons appear last.
 * Exit is always a plain fade.
 *
 * Only one of these may be on screen at a time — see `useBearPillSlot`.
 */
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { cn } from "@/lib/utils";

export type BearPillBusy = "confirm" | null;

const EASE = [0.22, 0.9, 0.28, 1] as const;

export function BearQuestionPill({
  open,
  question,
  busy = null,
  onConfirm,
  onDismiss,
  className,
}: {
  open: boolean;
  question: string;
  busy?: BearPillBusy;
  onConfirm: () => void;
  onDismiss: () => void;
  className?: string;
}) {
  const { t } = useTranslation(["planner"]);
  const pending = busy !== null;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="bear-pill"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.18 } }}
          className={cn("flex justify-start", className)}
        >
          {/* Near-opaque dark surface + ring: this pill can land on a bright
              photo or on light glass, where translucent white was unreadable. */}
          <div className="flex items-center gap-1.5 rounded-3xl bg-slate-900/90 p-1 ring-1 ring-white/30 backdrop-blur-md">
            <motion.span
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.24, ease: EASE }}
              className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white"
            >
              <img src={STATIC_BRAND_LOGO_URL} alt="" className="h-full w-full object-cover" />
            </motion.span>

            <motion.span
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.28, ease: EASE, delay: 0.16 }}
              className="min-w-0 flex-1"
            >
              {/* NEVER truncate a question: the Bear may ask in two or three
                  lines rather than swallow half the sentence. We aim for short
                  questions, but the pill grows in height, not in ellipses. */}
              <span className="block px-1.5 text-base font-semibold leading-snug text-white drop-shadow-sm">
                {question}
              </span>
            </motion.span>


            <motion.span
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, ease: EASE, delay: 0.42 }}
              className="flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={onConfirm}
                disabled={pending}
                aria-label={t("planner:bearPill.confirm")}
                className="focus-ring grid h-11 w-11 place-items-center rounded-full bg-white text-slate-900 disabled:opacity-60"
              >
                {busy === "confirm" ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-5 w-5" aria-hidden="true" />
                )}
              </button>


              {/* Escape hatch: same size as the answer, deliberately quieter. */}
              <button
                type="button"
                onClick={onDismiss}
                disabled={pending}
                aria-label={t("planner:bearPill.dismiss")}
                className="focus-ring grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/40 disabled:opacity-60"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </motion.span>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
