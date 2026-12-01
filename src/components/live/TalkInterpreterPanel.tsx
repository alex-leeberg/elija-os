/**
 * TalkInterpreterPanel — what the bear noticed in the child's own sentences.
 *
 * Parent surface only. Every line is a counted pattern with its evidence, so
 * the "why" is always visible, and the whole panel can be switched off. It is
 * silent when there is nothing to say.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { GlassPanel } from "@/components/ui/glass-panel";
import { Switch } from "@/components/ui/switch";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  getTalkInterpreterFn,
  setTalkInterpreterEnabledFn,
} from "@/server/talkInterpreter.functions";
import type { TalkSuggestion } from "@elija-os/core/talk/talkInterpreter";

const FALLBACK: Record<string, string> = {
  sensoryLoad: "Es war oft zu laut oder zu hell.",
  needsBreak: "Es wurde oft eine Pause gebraucht.",
  askedForHelp: "Es wurde ausdrücklich um Hilfe gebeten.",
  notUnderstood: "Sätze mussten oft wiederholt werden.",
  hungryEarlier: "Hunger kam oft zur gleichen Zeit.",
};

export function TalkInterpreterPanel() {
  const { t, i18n } = useTranslation(["live"]);
  const [state, setState] = useState<{
    enabled: boolean;
    windowDays: number;
    suggestions: TalkSuggestion[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const accessToken = await getFreshAccessToken().catch(() => null);
      if (!accessToken || cancelled) return;
      try {
        const result = (await getTalkInterpreterFn({ data: { accessToken } })) as unknown as {
          enabled: boolean;
          windowDays: number;
          suggestions: TalkSuggestion[];
        };
        if (!cancelled) setState(result);
      } catch {
        /* a missing hint is never an error */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(next: boolean) {
    setState((prev) => (prev ? { ...prev, enabled: next, suggestions: next ? prev.suggestions : [] } : prev));
    const accessToken = await getFreshAccessToken().catch(() => null);
    if (!accessToken) return;
    try {
      await setTalkInterpreterEnabledFn({ data: { accessToken, enabled: next } });
    } catch {
      /* keep the switch where the parent put it */
    }
  }

  if (!state) return null;
  if (state.enabled && state.suggestions.length === 0) return null;

  return (
    <GlassPanel className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={STATIC_BRAND_LOGO_URL}
            alt=""
            aria-hidden
            className="h-9 w-9 shrink-0 rounded-full object-cover"
          />
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-800">
              {t("live:interpreter.title", { defaultValue: "Was mir aufgefallen ist" })}
            </h3>
            <p className="text-sm text-slate-700">
              {t("live:interpreter.subtitle", {
                days: state.windowDays,
                defaultValue: "Gezählt aus den letzten {{days}} Tagen. Keine Diagnose.",
              })}
            </p>
          </div>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
          <span>{t("live:interpreter.toggle", { defaultValue: "Hinweise" })}</span>
          <Switch checked={state.enabled} onCheckedChange={(next) => void toggle(next)} />
        </label>
      </div>

      <ul className="space-y-2">
        {state.suggestions.map((suggestion) => (
          <li key={suggestion.key} className="rounded-2xl bg-white/60 p-3">
            <p className="text-base text-slate-800">
              {t(`live:interpreter.hint.${suggestion.key}`, {
                defaultValue: FALLBACK[suggestion.key] ?? "",
              })}
            </p>
            <p className="mt-1 text-sm text-slate-700">
              {t("live:interpreter.evidence", {
                count: suggestion.count,
                days: suggestion.windowDays,
                defaultValue: "{{count}}× in {{days}} Tagen",
              })}
              {suggestion.peakHour !== null
                ? ` · ${t("live:interpreter.peak", {
                    hour: new Date(2026, 0, 1, suggestion.peakHour).toLocaleTimeString(
                      i18n.language,
                      { hour: "2-digit", minute: "2-digit" },
                    ),
                    defaultValue: "meist gegen {{hour}}",
                  })}`
                : ""}
            </p>
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}
