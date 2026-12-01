/**
 * VoiceReRecordDrawer — light settings drawer to preview both Child full-sentence
 * and Bear voice clips for one activity, apply pronunciation first-aid hints,
 * and re-record with Fair-Use protection (founder unlimited with credit notice).
 */
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { AlertTriangle, HelpCircle, Play, RotateCcw, ShieldCheck, Undo2, Volume2 } from "lucide-react";
import { toast } from "sonner";

import { LightDrawerShell } from "@/components/ui/light-drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { SmartInput } from "@/components/ui/smart-input";
import { previewElijaClip, stopElijaPreview } from "@/lib/audio/elijaAudio";
import { evictCachedClips } from "@/lib/voice/clipCache";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  getActivityVoiceDetailsFn,
  reRecordActivityVoiceFn,
  restoreActivityVoiceBackupFn,
} from "@/server/voice.functions";
import type { ActivityVoiceDetails } from "@/server/voice.server";
import type { ReRecordTarget } from "@elija-os/core/voice/reRecordPolicy";
import type { VoiceLocale } from "@elija-os/core/voice/utterance";

export function VoiceReRecordDrawer({
  open,
  onOpenChange,
  conceptId,
  locale = "de",
  scope = "family",
  nested = true,
  onRecorded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conceptId: string | null;
  locale?: VoiceLocale;
  scope?: "family" | "standard";
  nested?: boolean;
  onRecorded?: () => void;
}) {
  const { t } = useTranslation(["symbols"]);
  const loadFn = useServerFn(getActivityVoiceDetailsFn);
  const reRecordFn = useServerFn(reRecordActivityVoiceFn);
  const restoreFn = useServerFn(restoreActivityVoiceBackupFn);

  const [details, setDetails] = useState<ActivityVoiceDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [pronunciation, setPronunciation] = useState("");
  const [target, setTarget] = useState<ReRecordTarget>("both");

  const load = useCallback(async () => {
    if (!conceptId) return;
    setLoading(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const res = (await loadFn({ data: { accessToken, conceptId, locale } })) as ActivityVoiceDetails | null;
      setDetails(res);
    } catch {
      toast.error(t("symbols:voiceReRecord.loadError"));
    } finally {
      setLoading(false);
    }
  }, [conceptId, locale, loadFn, t]);

  useEffect(() => {
    if (open && conceptId) {
      setPronunciation("");
      setTarget("both");
      void load();
    } else if (!open) {
      stopElijaPreview();
      setPlayingId(null);
    }
  }, [open, conceptId, load]);

  useEffect(() => {
    if (details && !details.hasChildVoice && target !== "bear") {
      setTarget("bear");
    }
  }, [details, target]);

  useEffect(() => () => stopElijaPreview(), []);

  async function handlePreview(clipId: string, url: string | readonly string[] | null) {
    if (!url) return;
    if (playingId === clipId) {
      stopElijaPreview();
      setPlayingId(null);
      return;
    }
    setPlayingId(clipId);
    try {
      await previewElijaClip(url, `rerecord:${clipId}:${Date.now()}`);
    } finally {
      setPlayingId((curr) => (curr === clipId ? null : curr));
    }
  }

  async function handleReRecord() {
    if (!conceptId) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const res = await reRecordFn({
      data: {
        accessToken,
        conceptId,
        locale,
        scope,
        target: details && !details.hasChildVoice && target === "both" ? "bear" : target,
        pronunciationOverride: pronunciation.trim() || null,
      },
    });
    if (!res.ok) {
      if (res.reason === "fair-use-limit") {
        toast.error(t("symbols:voiceReRecord.limitReachedToast"));
      } else if (res.reason === "translation-missing") {
        toast.error(t("symbols:voiceCockpit.translationLockToast"));
      } else {
        toast.error(t("symbols:voiceReRecord.recordError"));
      }
      return;
    }
    if (res.recordedPhraseKeys?.length) {
      await evictCachedClips(res.recordedPhraseKeys);
    }
    setDetails(res.details);
    toast.success(t("symbols:voiceReRecord.recordDone"));
    onRecorded?.();
  }

  async function handleRestoreBackup() {
    if (!conceptId) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const res = await restoreFn({ data: { accessToken, conceptId, locale } });
    if (!res.ok) {
      toast.error(t("symbols:voiceReRecord.restoreError"));
      return;
    }
    if (res.restoredPhraseKeys?.length) {
      await evictCachedClips(res.restoredPhraseKeys);
    }
    setDetails(res.details);
    toast.success(t("symbols:voiceReRecord.restoreDone"));
    onRecorded?.();
  }

  const fairUse = details?.fairUse;
  const blockedByLimit = fairUse ? !fairUse.allowed : false;

  return (
    <LightDrawerShell
      nested={nested}
      open={open}
      onOpenChange={onOpenChange}
      hue="amber"
      icon={RotateCcw}
      title={details?.spokenLabel ?? details?.label ?? t("symbols:voiceReRecord.title")}
      description={t("symbols:voiceReRecord.subtitle")}
    >
      <div className="space-y-4 pb-6">
        {loading && !details ? (
          <p className="text-base text-slate-700">{t("symbols:voiceReRecord.loading")}</p>
        ) : details ? (
          <>
            {/* Preview current recordings (Child full sentence + Bear voice) */}
            <div className="space-y-2 rounded-2xl bg-white/85 p-3.5 ring-1 ring-slate-200/80">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {t("symbols:voiceReRecord.previewHeading")}
              </p>
              <div className="divide-y divide-slate-200/70">
                {details.clips.map((clip) => (
                  <div key={clip.id} className="flex min-h-14 items-center gap-3 py-2.5 first:pt-1 last:pb-1">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {clip.speaker === "child"
                          ? t("symbols:voiceReRecord.speakerChild")
                          : t("symbols:voiceReRecord.speakerBear")}
                      </p>
                      <p className="truncate text-base font-medium text-slate-900">{clip.text}</p>
                    </div>
                    {clip.url ? (
                      <button
                        type="button"
                        aria-label={t("symbols:voiceCockpit.playAria", { label: clip.text })}
                        onClick={() => void handlePreview(clip.id, clip.urls && clip.urls.length > 0 ? clip.urls : clip.url)}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                      >
                        {playingId === clip.id ? (
                          <Volume2 className="h-5 w-5 animate-pulse" aria-hidden="true" />
                        ) : (
                          <Play className="h-5 w-5" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      <span className="text-sm text-slate-500">{t("symbols:voiceReRecord.clipMissing")}</span>
                    )}
                  </div>
                ))}
              </div>
              {!details.hasChildVoice ? (
                <p className="rounded-xl bg-amber-50/90 px-3 py-2 text-sm text-amber-950 ring-1 ring-amber-200/70">
                  {t("symbols:voiceReRecord.noChildVoiceHint")}
                </p>
              ) : null}
            </div>

            {/* Pronunciation First-Aid Toolkit */}
            <div className="space-y-3 rounded-2xl bg-white/85 p-4 ring-1 ring-slate-200/80">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-900">{t("symbols:voiceReRecord.toolkitTitle")}</p>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-700">
                <li>{t("symbols:voiceReRecord.tipHyphen")}</li>
                <li>{t("symbols:voiceReRecord.tipPunctuation")}</li>
                <li>{t("symbols:voiceReRecord.tipAbbrev")}</li>
              </ul>
              <div className="space-y-1.5 pt-1">
                <label htmlFor="voice-pronunciation-input" className="block text-sm font-medium text-slate-800">
                  {t("symbols:voiceReRecord.pronunciationLabel")}
                </label>
                <SmartInput
                  id="voice-pronunciation-input"
                  label={t("symbols:voiceReRecord.pronunciationLabel")}
                  value={pronunciation}
                  onChange={setPronunciation}
                  placeholder={details.spokenLabel ?? details.label}
                  maxLength={120}
                  className="min-h-11 bg-white text-base text-slate-900"
                />
                <p className="text-sm text-slate-600">{t("symbols:voiceReRecord.pronunciationHint")}</p>
              </div>
            </div>

            {/* Target voice selector */}
            <div className="space-y-2 rounded-2xl bg-white/85 p-3.5 ring-1 ring-slate-200/80">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {t("symbols:voiceReRecord.targetLabel")}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["both", "child", "bear"] as const).map((opt) => {
                  const disabled = opt !== "bear" && !details.hasChildVoice;
                  const active = target === opt;
                  const labelKey =
                    opt === "both"
                      ? "symbols:voiceReRecord.targetBoth"
                      : opt === "child"
                        ? "symbols:voiceReRecord.targetChild"
                        : "symbols:voiceReRecord.targetBear";
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={disabled}
                      onClick={() => setTarget(opt)}
                      className={`min-h-11 rounded-xl px-2 text-sm font-semibold transition-colors ${
                        active
                          ? "bg-amber-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                      } disabled:cursor-not-allowed disabled:opacity-45`}
                    >
                      {t(labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fair-Use / Founder credit warning */}
            {fairUse?.unlimited ? (
              <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 p-3.5 text-sm text-amber-950 ring-1 ring-amber-200/80">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <p>{t("symbols:voiceReRecord.founderWarning")}</p>
              </div>
            ) : fairUse ? (
              <div className="flex items-start gap-2.5 rounded-2xl bg-sky-50 p-3.5 text-sm text-slate-800 ring-1 ring-sky-200/80">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                <p>
                  {fairUse.allowed
                    ? t("symbols:voiceReRecord.fairUseRemaining", {
                        remaining: fairUse.remaining,
                        limit: fairUse.limit,
                      })
                    : t("symbols:voiceReRecord.fairUseExhausted", { limit: fairUse.limit })}
                </p>
              </div>
            ) : null}

            {/* Re-record action */}
            <AsyncButton
              className="min-h-11 w-full rounded-2xl text-base font-semibold"
              disabled={blockedByLimit || !details.spokenLabel}
              onClick={handleReRecord}
            >
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("symbols:voiceReRecord.reRecordBtn")}
            </AsyncButton>

            {details.hasBackup ? (
              <AsyncButton
                variant="outline"
                className="min-h-11 w-full rounded-2xl border-slate-300 bg-white text-base font-medium text-slate-800 hover:bg-slate-50"
                onClick={handleRestoreBackup}
              >
                <Undo2 className="mr-2 h-4 w-4" aria-hidden="true" />
                {t("symbols:voiceReRecord.restoreBtn")}
              </AsyncButton>
            ) : null}
          </>
        ) : null}
      </div>
    </LightDrawerShell>
  );
}