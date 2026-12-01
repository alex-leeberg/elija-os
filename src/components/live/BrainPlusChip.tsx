/**
 * BrainPlusChip — the quiet place every question leaves behind.
 *
 * Once an activity has a question, the place under its card stays for the whole
 * day: answered, skipped or never seen. It only draws attention while the
 * question is still open (softly, for 90 seconds, and only the most recent one)
 * and is simply there afterwards — a small brain with a plus, no wall of text.
 *
 * `compact` is the everyday form: exactly as tall as a log pill, so the row
 * under a card never grows just because something can be added.
 */
import { Brain, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { AutoLogKind } from "@elija-os/core/autolog/prompt";
import { cn } from "@/lib/utils";

export function BrainPlusChip({
  kind,
  pulsing = false,
  compact: _compact = false,
  bare = false,
  icon,
  onClick,
}: {
  kind: AutoLogKind | null;
  pulsing?: boolean;
  /** Kept for call-site compatibility; every form now uses the same mini pill. */
  compact?: boolean;
  /** Removes the outer row wrapper when the pill lives inside a rail/header. */
  bare?: boolean;
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  const { t } = useTranslation(["live"]);
  const label = kind ? t(`live:autolog.chip.${kind}`) : t("live:autolog.brainPlus");

  const control = (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className={cn(
          "focus-ring inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/92 px-2.5 text-sky-900 ring-1 ring-slate-900/15 backdrop-blur-sm transition-colors hover:bg-white",
          pulsing ? "motion-safe:animate-pulse ring-2 ring-amber-400" : null,
        )}
      >
        {icon ?? <Brain className="h-5 w-5" aria-hidden />}
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-600 text-white ring-1 ring-sky-800/20">
          <Plus className="h-4 w-4 stroke-[3]" aria-hidden />
        </span>
      </button>
  );

  return bare ? control : <div className="my-1">{control}</div>;
}
