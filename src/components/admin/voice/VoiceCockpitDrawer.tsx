/**
 * VoiceCockpitDrawer — transparent voice recording cockpit for every family.
 *
 * Two doors open this exact drawer:
 *  1. Plan hub (/admin/plan) next to Talker sentences
 *  2. Settings (/admin/settings) inside Kid View & Voice
 *
 * Shows which activities have a recorded voice clip, lets parents listen
 * in place, record missing clips, or opt into English (with a strict
 * translation gate so untranslated German words are never sent to EN TTS).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Check, Lock, Mic, Play, RotateCcw, Volume2 } from "lucide-react";
import { toast } from "sonner";

import { LightDrawerShell } from "@/components/ui/light-drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { previewElijaClip } from "@/lib/audio/elijaAudio";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  getVoiceCockpitDataFn,
  recordVoiceCockpitMissingFn,
  recordVoiceCockpitSingleFn,
} from "@/server/voice.functions";
import type { VoiceCockpitData } from "@/server/voice.server";
import type { VoiceLocale } from "@elija-os/core/voice/utterance";
import { SUPPORTED_VOICE_LOCALES } from "@elija-os/core/voice/voiceModules";
import { cn } from "@/lib/utils";
import { VoiceReRecordDrawer } from "./VoiceReRecordDrawer";

type FilterKind = "all" | "missing" | "ready" | "translation_missing";

export function VoiceCockpitDrawer({
  open,
  onOpenChange,
  nested = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nested?: boolean;
}) {
  const { t } = useTranslation(["symbols"]);
  const loadFn = useServerFn(getVoiceCockpitDataFn);
  const singleFn = useServerFn(recordVoiceCockpitSingleFn);
  const batchFn = useServerFn(recordVoiceCockpitMissingFn);

  const [locale, setLocale] = useState<VoiceLocale>("de");
  const [scope, setScope] = useState<"family" | "standard">("family");
  const [filter, setFilter] = useState<FilterKind>("all");
  const [data, setData] = useState<VoiceCockpitData | null>(null);
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [reRecordConceptId, setReRecordConceptId] = useState<string | null>(null);

  const load = useCallback(
    async (targetLocale: VoiceLocale, targetScope: "family" | "standard") => {
      setLoading(true);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const res = (await loadFn({ data: { accessToken, locale: targetLocale, scope: targetScope } })) as VoiceCockpitData;
        setData(res);
      } catch {
        toast.error(t("symbols:voiceCockpit.loadError"));
      } finally {
        setLoading(false);
      }
    },
    [loadFn, t],
  );

  useEffect(() => {
    if (open) void load(locale, scope);
  }, [open, locale, scope, load]);

  const filtered = useMemo(() => {
    if (!data) return [];
    if (filter === "all") return data.items;
    return data.items.filter((i) => i.status === filter);
  }, [data, filter]);

  async function handleRecordOne(conceptId: string) {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const res = await singleFn({ data: { accessToken, conceptId, locale, scope } });
    if (res.state !== "ready") {
      toast.error(
        res.reason === "translation-missing"
          ? t("symbols:voiceCockpit.translationLockToast")
          : t("symbols:voiceCockpit.recordError"),
      );
      return;
    }
    toast.success(t("symbols:voiceCockpit.recordOneDone"));
    await load(locale, scope);
  }

  async function handleRecordMissing() {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const res = await batchFn({ data: { accessToken, locale, scope, limit: 15 } });
    toast.success(t("symbols:voiceCockpit.batchDone", { count: res.recorded }));
    await load(locale, scope);
  }

  async function handlePreview(id: string, url: string | null) {
    if (!url) return;
    setPlayingId(id);
    try {
      await previewElijaClip(url, id);
    } finally {
      setPlayingId(null);
    }
  }

  return (
    <LightDrawerShell
      nested={nested}
      open={open}
      onOpenChange={onOpenChange}
      hue="blue"
      icon={Volume2}
      title={t("symbols:voiceCockpit.title")}
      description={t("symbols:voiceCockpit.subtitle")}
    >
      <div className="space-y-4 pb-6">
        {/* Founder scope toggle: Family vs. Standard Catalog */}
        {data?.isFounder ? (
          <div className="flex items-center gap-2 rounded-2xl bg-slate-200/70 p-1">
            {(["family", "standard"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={cn(
                  "min-h-11 flex-1 rounded-xl px-3 text-sm font-semibold transition-colors",
                  scope === s
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-700 hover:text-slate-900",
                )}
              >
                {t(`symbols:voiceCockpit.scope.${s}`)}
              </button>
            ))}
          </div>
        ) : null}

        {/* Language selector (extensible for future languages) */}
        <div className="flex items-center gap-2">
          {SUPPORTED_VOICE_LOCALES.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocale(loc)}
              className={cn(
                "min-h-11 flex-1 rounded-2xl px-4 text-base font-semibold transition-colors",
                locale === loc
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-slate-200/70 text-slate-800 hover:bg-slate-200",
              )}
            >
              {t(`symbols:voiceCockpit.lang.${loc}`)}
            </button>
          ))}
        </div>

        {/* Multilingual opt-in & ElevenLabs translation-lock notice */}
        {locale !== "de" ? (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 p-3.5 text-sm text-amber-950 ring-1 ring-amber-200/80">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p>{t("symbols:voiceCockpit.foreignNotice")}</p>
          </div>
        ) : null}

        {/* Summary & Filter chips */}
        {data ? (
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", data.counts.total],
                ["missing", data.counts.missing],
                ["ready", data.counts.ready],
                ...(data.counts.translationMissing > 0
                  ? ([["translation_missing", data.counts.translationMissing]] as const)
                  : []),
              ] as const
            ).map(([key, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cn(
                  "min-h-11 rounded-full px-3.5 text-sm font-medium transition-colors",
                  filter === key
                    ? "bg-slate-900 text-white"
                    : "bg-slate-200/70 text-slate-800 hover:bg-slate-200",
                )}
              >
                {t(`symbols:voiceCockpit.filter.${key}`, { count })}
              </button>
            ))}
          </div>
        ) : null}

        {/* Batch record missing */}
        {data && data.counts.missing > 0 ? (
          <AsyncButton
            className="min-h-11 w-full rounded-2xl text-base font-semibold"
            onClick={handleRecordMissing}
          >
            <Mic className="mr-2 h-4 w-4" aria-hidden="true" />
            {t("symbols:voiceCockpit.recordMissingBtn", { count: data.counts.missing })}
          </AsyncButton>
        ) : null}

        {/* Activity list */}
        <div className="divide-y divide-slate-200/80 rounded-2xl bg-white/80 ring-1 ring-slate-200/70">
          {loading && !data ? (
            <p className="p-4 text-sm text-slate-600">{t("symbols:voiceCockpit.loading")}</p>
          ) : filtered.length === 0 ? (
            <p className="p-4 text-sm text-slate-600">{t("symbols:voiceCockpit.empty")}</p>
          ) : (
            filtered.map((item) => (
              <div key={item.conceptId} className="flex min-h-14 items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-medium text-slate-900">
                    {item.spokenLabel ?? item.label}
                  </p>
                  {locale !== "de" && item.spokenLabel && item.spokenLabel !== item.label ? (
                    <p className="truncate text-sm text-slate-600">{item.label}</p>
                  ) : null}
                  <p className="mt-0.5 text-sm text-slate-600">
                    {t(`symbols:voiceCockpit.status.${item.status}`)}
                  </p>
                </div>

                {item.status === "ready" && item.previewUrl ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      aria-label={t("symbols:voiceCockpit.playAria", { label: item.spokenLabel ?? item.label })}
                      onClick={() => void handlePreview(item.conceptId, item.previewUrl)}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                    >
                      {playingId === item.conceptId ? (
                        <Volume2 className="h-5 w-5 animate-pulse" aria-hidden="true" />
                      ) : (
                        <Play className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={t("symbols:voiceReRecord.openAria", { label: item.spokenLabel ?? item.label })}
                      onClick={() => setReRecordConceptId(item.conceptId)}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-900 hover:bg-amber-200"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : item.status === "missing" ? (
                  <AsyncButton
                    size="sm"
                    variant="outline"
                    className="min-h-11 shrink-0 rounded-xl"
                    onClick={() => handleRecordOne(item.conceptId)}
                  >
                    <Mic className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {t("symbols:voiceCockpit.recordOne")}
                  </AsyncButton>
                ) : (
                  <span className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-amber-100 px-3 text-sm font-medium text-amber-900">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    {t("symbols:voiceCockpit.locked")}
                  </span>
                )}
              </div>
            ))
          )}
        </div>

        {data && data.counts.missing === 0 && data.counts.translationMissing === 0 && data.counts.total > 0 ? (
          <p className="flex items-center justify-center gap-2 text-sm font-medium text-emerald-800">
            <Check className="h-4 w-4" aria-hidden="true" />
            {t("symbols:voiceCockpit.allReady")}
          </p>
        ) : null}
      </div>
      <VoiceReRecordDrawer
        open={Boolean(reRecordConceptId)}
        onOpenChange={(next) => {
          if (!next) setReRecordConceptId(null);
        }}
        conceptId={reRecordConceptId}
        locale={locale}
        scope={scope}
        nested
        onRecorded={() => void load(locale, scope)}
      />
    </LightDrawerShell>
  );
}