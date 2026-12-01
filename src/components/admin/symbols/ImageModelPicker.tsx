/**
 * Grey "tail" under the generate button: shows the chosen image model and
 * folds open a radio list. Never triggers a generation itself.
 */
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";
import { IMAGE_MODELS, type ImageModelOption } from "@elija-os/core/symbols/imageModels";

export function ProviderLogo({ provider, className }: { provider: ImageModelOption["provider"]; className?: string }) {
  if (provider === "google") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden className={className}>
        <defs>
          <linearGradient id="gemini-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4285F4" />
            <stop offset="0.6" stopColor="#9B72CB" />
            <stop offset="1" stopColor="#D96570" />
          </linearGradient>
        </defs>
        <path fill="url(#gemini-g)" d="M12 2c.6 5.3 4.7 9.4 10 10-5.3.6-9.4 4.7-10 10-.6-5.3-4.7-9.4-10-10 5.3-.6 9.4-4.7 10-10z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M12 3.2l7.6 4.4v8.8L12 20.8l-7.6-4.4V7.6z" />
      <path d="M12 8.2l3.3 1.9v3.8L12 15.8l-3.3-1.9v-3.8z" />
    </svg>
  );
}

const TIER_DOT: Record<ImageModelOption["tier"], string> = {
  standard: "bg-sky-500",
  silver: "premium-tier-silver",
  gold: "premium-tier-gold",
  black: "premium-tier-black",
};

export function ImageModelPicker({
  value,
  onChange,
  open,
  onOpenChange,
  disabled,
}: {
  value: ImageModelOption;
  onChange: (key: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation(["symbols"]);
  return (
    <div className="-mt-3 rounded-b-3xl bg-slate-100 pt-4 ring-1 ring-slate-200">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        disabled={disabled}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center gap-2.5 px-4 pb-2 text-left disabled:opacity-50"
      >
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-slate-800 ring-1 ring-slate-200">
          <ProviderLogo provider={value.provider} className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold uppercase tracking-wide text-slate-600">{t("symbols:generator.model.label")}</span>
          <span className="block truncate text-sm font-semibold text-slate-800">{value.title}</span>
        </span>
        <ChevronDown className={cn("h-5 w-5 text-slate-600 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <div role="radiogroup" aria-label={t("symbols:generator.model.label")} className="space-y-1.5 px-2 pb-2">
          {IMAGE_MODELS.map((m) => {
            const selected = m.key === value.key;
            return (
              <button
                key={m.key}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  onChange(m.key);
                  onOpenChange(false);
                }}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors",
                  selected ? "bg-white shadow-sm ring-2 ring-sky-400" : "bg-white/60 hover:bg-white",
                )}
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-800 ring-1 ring-slate-200">
                  <ProviderLogo provider={m.provider} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-slate-900">{m.title}</span>
                  <span className="block text-sm leading-5 text-slate-600">{t(`symbols:generator.model.desc.${m.key}`)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-bold tabular-nums", TIER_DOT[m.tier], m.tier === "standard" && "text-white")}>
                    {t("symbols:generator.model.fish", { count: m.priceFish })}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "inline-flex h-5 w-5 items-center justify-center rounded-full ring-2",
                      selected ? "ring-sky-500" : "ring-slate-300",
                    )}
                  >
                    {selected ? <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> : null}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
