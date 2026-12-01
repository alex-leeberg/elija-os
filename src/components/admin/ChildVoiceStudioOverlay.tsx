import { previewElijaClip } from "@/lib/audio/elijaAudio";
/**
 * ChildVoiceStudioOverlay — "the voice of your child" (premium).
 *
 * A full-screen surface, not a half-height drawer: this is a guided premium
 * flow, and every step needs room to breathe.
 *
 * The one design rule that shapes the whole screen: cloning takes the CLANG of
 * a voice, not words. Our children often cannot repeat sentences — so nothing
 * has to be repeated. Any natural speech works, snippets add up, and old videos
 * count too. Repeating sentences exists only as a collapsed "advanced" option.
 *
 * Free: intro, consent, collecting, generating, listening. Paid: the one
 * voiceover run, priced in plain sight before the button is pressed.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";

import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  Ear,
  Mic,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { IconChip } from "@/components/ui/icon-chip";
import {
  CHILD_VOICE_MIN_SECONDS,
  CHILD_VOICE_PLENTY_SECONDS,
  CHILD_VOICE_RECOMMENDED_SECONDS,
  CHILD_VOICE_STEP_TOTAL,
  currentStep,
  hasEnoughMaterial,
  hasRecommendedMaterial,
  stepIndex,
  type ChildVoiceSample,
  type ChildVoiceStatus,
} from "@elija-os/core/voice/childVoiceFlow";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  cut,
  decodeToMono,
  formatSeconds,
  toBase64,
  toWav,
  type DecodedSample,
} from "@/lib/voice/audioSample";
import {
  cloneChildVoiceFn,
  deleteChildVoiceFn,
  deleteChildVoiceSampleFn,
  getChildVoiceStateFn,
  giveChildVoiceConsentFn,
  markChildVoiceIntroSeenFn,
  previewChildVoiceLineFn,
  recordAllWithChildVoiceFn,
  resetChildVoiceSamplesFn,
  saveChildVoiceSampleFn,
} from "@/server/childVoice.functions";
import { cn } from "@/lib/utils";

type SampleView = ChildVoiceSample & { url: string | null };

type ChildVoiceState = {
  status: ChildVoiceStatus;
  samples: SampleView[];
  seconds: number;
  voiceoverFish: number;
  sentenceCount: number;
  demoBlocked: boolean;
};

function play(url: string | null) {
  if (!url) return;
  void previewElijaClip(url);
}

export function ChildVoiceStudioOverlay({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onChanged?: () => void;
}) {
  const { t, i18n } = useTranslation(["planner"]);
  const locale = i18n.language?.startsWith("en") ? "en" : "de";
  const k = (suffix: string) => `planner:timeline.kidDisplay.childVoice.${suffix}`;

  const loadFn = useServerFn(getChildVoiceStateFn);
  const introFn = useServerFn(markChildVoiceIntroSeenFn);
  const consentFn = useServerFn(giveChildVoiceConsentFn);
  const sampleFn = useServerFn(saveChildVoiceSampleFn);
  const dropSampleFn = useServerFn(deleteChildVoiceSampleFn);
  const resetFn = useServerFn(resetChildVoiceSamplesFn);
  const generateFn = useServerFn(cloneChildVoiceFn);
  const lineFn = useServerFn(previewChildVoiceLineFn);
  const voiceoverFn = useServerFn(recordAllWithChildVoiceFn);
  const removeFn = useServerFn(deleteChildVoiceFn);

  const [state, setState] = useState<ChildVoiceState | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pending, setPending] = useState<DecodedSample | null>(null);
  const [trim, setTrim] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
  const [busy, setBusy] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const tickRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const refresh = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      setState((await loadFn({ data: { accessToken } })) as ChildVoiceState);
    } catch {
      /* the overlay keeps showing its last known state */
    }
  }, [loadFn]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  /** Full-screen means the page behind must not scroll along. */
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);



  const withToken = useCallback(
    async <T,>(run: (accessToken: string) => Promise<T>): Promise<T> => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
      return run(accessToken);
    },
    [t],
  );

  const upload = useCallback(
    async (sample: DecodedSample, source: ChildVoiceSample["source"]) => {
      if (sample.seconds < 1) throw new Error(t(k("tooShort")));
      const audioBase64 = await toBase64(toWav(sample));
      const next = await withToken((accessToken) =>
        sampleFn({
          data: {
            accessToken,
            audioBase64,
            contentType: "audio/wav",
            seconds: sample.seconds,
            source,
          },
        }),
      );
      setState(next as ChildVoiceState);
      setPreviewUrl(null);
      onChanged?.();
    },
    [onChanged, sampleFn, t, withToken],
  );

  /** Record straight from the microphone; stopping uploads one full snippet. */
  const startRecording = useCallback(
    async (source: ChildVoiceSample["source"]) => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          if (tickRef.current) window.clearInterval(tickRef.current);
          tickRef.current = null;
          void (async () => {
            setBusy(true);
            try {
              const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
              await upload(await decodeToMono(blob), source);
            } catch (err) {
              toast.error(err instanceof Error ? err.message : t(k("failed")));
            } finally {
              setBusy(false);
              setRecording(false);
              setElapsed(0);
            }
          })();
        };
        recorderRef.current = recorder;
        recorder.start();
        setRecording(true);
        setElapsed(0);
        tickRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000);
      } catch {
        setRecording(false);
        toast.error(t(k("micDenied")));
      }
    },
    [t, upload],
  );

  const stopRecording = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
  }, []);

  const pickFile = useCallback(
    async (file: File) => {
      setBusy(true);
      try {
        const decoded = await decodeToMono(file);
        setPending(decoded);
        setTrim({ start: 0, end: Math.min(decoded.seconds, CHILD_VOICE_PLENTY_SECONDS) });
      } catch {
        toast.error(t(k("noSound")));
      } finally {
        setBusy(false);
      }
    },
    [t],
  );

  if (!open) return null;

  const status = state?.status ?? null;
  const step = status ? currentStep(status) : "intro";
  const seconds = state?.seconds ?? 0;
  const enough = status ? hasEnoughMaterial(status) : false;
  const good = status ? hasRecommendedMaterial(status) : false;
  const progress = Math.min(100, Math.round((seconds / CHILD_VOICE_RECOMMENDED_SECONDS) * 100));
  const reached = (s: ChildVoiceStatus | null, at: number) => (s ? stepIndex(step) >= at : false);

  if (typeof document === "undefined") return null;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[150] bg-slate-950/20" />
        <Dialog.Content
          aria-describedby={undefined}
          data-vaul-no-drag=""
          className="pointer-events-auto fixed inset-0 z-[150] overflow-y-auto overscroll-contain bg-gradient-to-b from-sky-50 via-white to-amber-50 px-4 pb-16 pt-4 outline-none"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          <Dialog.Title className="sr-only">{t(k("title"))}</Dialog.Title>
          <div className="mx-auto w-full max-w-xl space-y-4">
        {/* Header */}
        <div className="flex items-start gap-3">
          <IconChip size="lg" tone="violet">
            <Sparkles />
          </IconChip>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-slate-900">{t(k("title"))}</h2>
            <p className="text-sm font-medium text-slate-600">
              {step === "done"
                ? t(k("stepDone"))
                : t(k("stepOf"), { current: stepIndex(step), total: CHILD_VOICE_STEP_TOTAL })}
            </p>
          </div>
          <button
            type="button"
            aria-label={t("planner:kidChoice.close")}
            onClick={() => onOpenChange(false)}
            className="focus-ring flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200"
          >

            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {state?.demoBlocked ? (
          <GlassPanel tone="amber" className="px-4 py-3 text-base text-slate-700">
            {t(k("demoBlocked"))}
          </GlassPanel>
        ) : null}

        {/* Step 0 — what this is, and what it costs. */}
        <GlassPanel tone="blue" className="space-y-4 p-5">
          <h3 className="text-base font-semibold text-slate-800">{t(k("introTitle"))}</h3>
          <p className="text-base leading-relaxed text-slate-700">{t(k("introBody"))}</p>
          <ul className="space-y-3">
            {(
              [
                ["introFactSound", Volume2, "violet"],
                ["introFactOnlyChild", Ear, "blue"],
                ["introFactSeconds", Mic, "green"],
              ] as const
            ).map(([key, Icon, tone]) => (
              <li key={key} className="flex items-center gap-3">
                <IconChip size="sm" tone={tone}>
                  <Icon />
                </IconChip>
                <span className="text-base text-slate-700">{t(k(key))}</span>
              </li>
            ))}
          </ul>
          <GlassPanel tone="slateStrong" className="space-y-1 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              {t(k("priceLabel"))}
            </p>
            <p className="text-base text-slate-700">{t(k("priceFree"))}</p>
            <p className="text-base font-medium text-slate-800">
              {t(k("pricePaid"), {
                fish: state?.voiceoverFish ?? 15,
                count: state?.sentenceCount ?? 0,
              })}
            </p>
          </GlassPanel>
          {step === "intro" ? (
            <AsyncButton
              className="w-full"
              onClick={async () => {
                setState(
                  (await withToken((accessToken) =>
                    introFn({ data: { accessToken } }),
                  )) as ChildVoiceState,
                );
              }}
            >
              {t(k("introContinue"))}
            </AsyncButton>
          ) : null}
        </GlassPanel>

        {/* Step 1 — consent. */}
        {step !== "intro" ? (
          <GlassPanel tone="slate" className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <IconChip size="sm" tone="green">
                <ShieldCheck />
              </IconChip>
              {t(k("consentTitle"))}
            </h3>
            <p className="text-base leading-relaxed text-slate-700">{t(k("consentBody"))}</p>
            {step === "consent" ? (
              <AsyncButton
                className="w-full"

                onClick={async () => {
                  const next = await withToken((accessToken) =>
                    consentFn({ data: { accessToken, accepted: true } }),
                  );
                  setState(next as ChildVoiceState);
                  onChanged?.();
                }}
              >
                {t(k("consentAccept"))}
              </AsyncButton>
            ) : (
              <p className="flex items-center gap-2 text-base font-medium text-primary">
                <Check className="h-5 w-5" aria-hidden />
                {t(k("consentGiven"))}
              </p>
            )}
          </GlassPanel>
        ) : null}

        {/* Step 2 — collect material. */}
        {reached(status, 3) ? (
          <GlassPanel tone="slate" className="space-y-4 p-5">
            <h3 className="text-base font-semibold text-slate-800">{t(k("collectTitle"))}</h3>

            {/* Progress */}
            <div className="space-y-2">
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900/10">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    good ? "bg-[oklch(0.6_0.15_150)]" : "bg-primary",
                  )}
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              <p className="text-base text-slate-700">
                {good
                  ? t(k("collectedGood"), { seconds })
                  : t(k("collectedProgress"), {
                      seconds,
                      target: CHILD_VOICE_RECOMMENDED_SECONDS,
                    })}
              </p>
              {seconds >= CHILD_VOICE_PLENTY_SECONDS ? (
                <p className="text-base text-slate-700">{t(k("collectedPlenty"))}</p>
              ) : null}
            </div>

            {/* Record */}
            <GlassPanel tone="green" className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <IconChip size="lg" tone="green">
                  <Mic />
                </IconChip>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-slate-800">{t(k("recordTitle"))}</p>
                  <p className="text-base text-slate-700">{t(k("recordBody"))}</p>
                </div>
              </div>
              <ul className="space-y-1 text-base text-slate-700">
                <li>· {t(k("tipQuiet"))}</li>
                <li>· {t(k("tipOnlyChild"))}</li>
                <li>· {t(k("tipBabble"))}</li>
                <li>· {t(k("tipOldVideos"))}</li>
              </ul>
              <AsyncButton
                className="w-full"
                variant={recording ? "destructive" : "default"}
                disabled={state?.demoBlocked || busy}
                onClick={async () => {
                  if (recording) stopRecording();
                  else await startRecording("record");
                }}
              >
                {recording ? (
                  <>
                    <Square className="mr-2 h-4 w-4" aria-hidden />
                    {t(k("stopAt"), { time: formatSeconds(elapsed) })}
                  </>
                ) : (
                  <>
                    <Mic className="mr-2 h-4 w-4" aria-hidden />
                    {t(k("record"))}
                  </>
                )}
              </AsyncButton>
            </GlassPanel>

            {/* Upload */}
            <GlassPanel tone="blue" className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <IconChip size="lg" tone="blue">
                  <Upload />
                </IconChip>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-slate-800">{t(k("uploadTitle"))}</p>
                  <p className="text-base text-slate-700">{t(k("uploadBody"))}</p>
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="audio/*,video/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void pickFile(file);
                }}
              />
              <AsyncButton
                className="w-full"
                variant="secondary"
                disabled={state?.demoBlocked || busy}
                onClick={async () => fileRef.current?.click()}
              >
                {t(k("uploadPick"))}
              </AsyncButton>

              {pending ? (
                <GlassPanel tone="slateStrong" className="space-y-3 p-4">
                  <p className="text-base font-medium text-slate-800">
                    {t(k("trimTitle"), {
                      from: formatSeconds(trim.start),
                      to: formatSeconds(trim.end),
                    })}
                  </p>
                  <label className="block text-sm text-slate-600">
                    {t(k("trimStart"))}
                    <input
                      type="range"
                      min={0}
                      max={Math.floor(pending.seconds)}
                      value={Math.floor(trim.start)}
                      onChange={(e) =>
                        setTrim((prev) => {
                          const start = Number(e.target.value);
                          return { start, end: Math.max(start + 1, prev.end) };
                        })
                      }
                      className="mt-1 h-11 w-full"
                    />
                  </label>
                  <label className="block text-sm text-slate-600">
                    {t(k("trimEnd"))}
                    <input
                      type="range"
                      min={0}
                      max={Math.ceil(pending.seconds)}
                      value={Math.ceil(trim.end)}
                      onChange={(e) =>
                        setTrim((prev) => {
                          const end = Number(e.target.value);
                          return { start: Math.min(prev.start, Math.max(0, end - 1)), end };
                        })
                      }
                      className="mt-1 h-11 w-full"
                    />
                  </label>
                  <div className="flex gap-2">
                    <AsyncButton
                      variant="secondary"
                      className="flex-1"
                      onClick={async () => {
                        const piece = cut(pending, trim.start, trim.end);
                        play(URL.createObjectURL(toWav(piece)));
                      }}
                    >
                      <Play className="mr-2 h-4 w-4" aria-hidden />
                      {t(k("trimPreview"))}
                    </AsyncButton>
                    <AsyncButton
                      className="flex-1"
                      disabled={state?.demoBlocked}
                      onClick={async () => {
                        await upload(cut(pending, trim.start, trim.end), "upload");
                        setPending(null);
                      }}
                    >
                      {t(k("trimUse"))}
                    </AsyncButton>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPending(null)}
                    className="focus-ring w-full rounded-2xl px-3 py-2 text-base text-slate-600"
                  >
                    {t(k("trimDiscard"))}
                  </button>
                </GlassPanel>
              ) : null}
            </GlassPanel>

            {/* Advanced — repeat sentences. */}
            <div>
              <button
                type="button"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((v) => !v)}
                className="focus-ring flex min-h-11 w-full items-center justify-between rounded-2xl px-2 text-base text-slate-700"
              >
                {t(k("advancedTitle"))}
                <ChevronDown
                  className={cn("h-5 w-5 transition-transform", advancedOpen && "rotate-180")}
                  aria-hidden
                />
              </button>
              {advancedOpen ? (
                <GlassPanel tone="slateStrong" className="mt-2 space-y-3 p-4">
                  <p className="text-base text-slate-700">{t(k("advancedBody"))}</p>
                  <ul className="space-y-1 text-base text-slate-700">
                    {[1, 2, 3].map((n) => (
                      <li key={n}>„{t(k(`prompt${n}`))}“</li>
                    ))}
                  </ul>
                  <AsyncButton
                    className="w-full"
                    variant={recording ? "destructive" : "secondary"}
                    disabled={state?.demoBlocked || busy}
                    onClick={async () => {
                      if (recording) stopRecording();
                      else await startRecording("repeat");
                    }}
                  >
                    {recording
                      ? t(k("stopAt"), { time: formatSeconds(elapsed) })
                      : t(k("advancedRecord"))}
                  </AsyncButton>
                </GlassPanel>
              ) : null}
            </div>

            {/* Snippet list */}
            {state && state.samples.length > 0 ? (
              <ul className="space-y-2">
                {state.samples.map((sample) => (
                  <li
                    key={sample.path}
                    className="flex items-center gap-3 rounded-2xl bg-background/60 px-3 py-2"
                  >
                    <span className="min-w-0 flex-1 text-base text-slate-700">
                      <span className="block font-medium text-slate-800">
                        {t(k(`source_${sample.source}`))}
                      </span>
                      <span className="block">{formatSeconds(sample.seconds)}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={t("planner:timeline.kidDisplay.voicePreview")}
                      onClick={() => play(sample.url)}
                      className="focus-ring flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary"
                    >
                      <Play className="h-4 w-4" aria-hidden />
                    </button>
                    <AsyncButton
                      variant="ghost"
                      size="icon"
                      aria-label={t(k("removeSample"))}
                      onClick={async () => {
                        const next = await withToken((accessToken) =>
                          dropSampleFn({ data: { accessToken, path: sample.path } }),
                        );
                        setState(next as ChildVoiceState);
                        setPreviewUrl(null);
                        onChanged?.();
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </AsyncButton>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-base text-slate-700">
                {t(k("collectEmpty"), { min: CHILD_VOICE_MIN_SECONDS })}
              </p>
            )}

            {state && state.samples.length > 0 ? (
              <div className="flex items-start gap-3 rounded-2xl bg-emerald-500/10 px-4 py-3">
                <IconChip tone="green" size="sm">
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                </IconChip>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-800">
                    {t(k("savedTitle"), {
                      count: state.samples.length,
                      time: formatSeconds(seconds),
                    })}
                  </p>
                  <p className="text-base text-slate-700">{t(k("savedBody"))}</p>
                </div>
              </div>
            ) : null}



            {state && state.samples.length > 0 ? (
              <AsyncButton
                variant="ghost"
                className="w-full"
                onClick={async () => {
                  const next = await withToken((accessToken) => resetFn({ data: { accessToken } }));
                  setState(next as ChildVoiceState);
                  setPreviewUrl(null);
                  onChanged?.();
                }}
              >
                <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
                {t(k("startOver"))}
              </AsyncButton>
            ) : null}
          </GlassPanel>
        ) : null}

        {/* Step 3 — generate and listen, free. */}
        {enough ? (
          <GlassPanel tone="slate" className="space-y-3 p-5">
            <h3 className="text-base font-semibold text-slate-800">{t(k("generateTitle"))}</h3>
            <p className="text-base leading-relaxed text-slate-700">{t(k("generateBody"))}</p>
            <AsyncButton
              className="w-full"
              disabled={state?.demoBlocked}
              onClick={async () => {
                const res = (await withToken((accessToken) =>
                  generateFn({ data: { accessToken, locale } }),
                )) as { state: ChildVoiceState; previewUrl: string | null };
                setState(res.state);
                setPreviewUrl(res.previewUrl);
                play(res.previewUrl);
                onChanged?.();
              }}
            >
              <Sparkles className="mr-2 h-4 w-4" aria-hidden />
              {status?.clonedVoiceId ? t(k("generateAgain")) : t(k("generate"))}
            </AsyncButton>

            {status?.clonedVoiceId ? (
              <>
                <div className="flex gap-2">
                  {(["refuse", "want"] as const).map((kind) => (
                    <AsyncButton
                      key={kind}
                      variant="secondary"
                      className="flex-1"
                      onClick={async () => {
                        const url = (await withToken((accessToken) =>
                          lineFn({ data: { accessToken, locale, kind } }),
                        )) as string | null;
                        play(url ?? previewUrl);
                      }}
                    >
                      <Play className="mr-2 h-4 w-4" aria-hidden />
                      {t(k(kind === "refuse" ? "previewRefuse" : "previewWant"))}
                    </AsyncButton>
                  ))}
                </div>
                <GlassPanel tone="slateStrong" className="p-4 text-base text-slate-700">
                  {t(k("generateHelp"))}
                </GlassPanel>
              </>
            ) : null}
          </GlassPanel>
        ) : null}

        {/* Step 4 — the only paid step. */}
        {status?.clonedVoiceId ? (
          <GlassPanel tone="brown" className="space-y-3 p-5">
            <h3 className="text-base font-semibold text-slate-800">{t(k("voiceoverTitle"))}</h3>
            <p className="text-base leading-relaxed text-slate-700">
              {t(k("voiceoverBody"), {
                fish: state?.voiceoverFish ?? 15,
                count: state?.sentenceCount ?? 0,
              })}
            </p>
            {status.mode === "cloned" ? (
              <p className="flex items-center gap-2 text-base font-medium text-primary">
                <Check className="h-5 w-5" aria-hidden />
                {t(k("voiceoverActive"))}
              </p>
            ) : (
              <AsyncButton
                className="w-full"
                disabled={state?.demoBlocked}
                onClick={async () => {
                  const res = (await withToken((accessToken) =>
                    voiceoverFn({ data: { accessToken } }),
                  )) as { state: ChildVoiceState; produced: number };
                  setState(res.state);
                  toast.success(t(k("voiceoverDone"), { count: res.produced }));
                  onChanged?.();
                }}
              >
                {t(k("voiceoverStart"), { fish: state?.voiceoverFish ?? 15 })}
              </AsyncButton>
            )}
            <AsyncButton
              variant="ghost"
              className="w-full"
              onClick={async () => {
                const next = await withToken((accessToken) => removeFn({ data: { accessToken } }));
                setState(next as ChildVoiceState);
                setPreviewUrl(null);
                onChanged?.();
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" aria-hidden />
              {t(k("deleteAll"))}
            </AsyncButton>
          </GlassPanel>
        ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );

}
