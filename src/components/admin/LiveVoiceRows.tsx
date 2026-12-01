import { previewElijaClip } from "@/lib/audio/elijaAudio";
/**
 * Live control box — "Der Bär spricht".
 *
 * One master switch in the row list (mirrors the speaker button in the Kid
 * View) plus a drawer with the three sub-behaviours and the child-talker
 * voice. Every sentence is produced once and then replayed for free, so the
 * row states the cost honestly instead of hiding it.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, ChevronRight, MessageSquareHeart, Play, Sparkle, Volume2 } from "lucide-react";

import { ChildVoiceStudioOverlay } from "@/components/admin/ChildVoiceStudioOverlay";
import { VoiceCockpitDrawer } from "@/components/admin/voice/VoiceCockpitDrawer";
import { StateSwitch } from "@/components/admin/LiveControlToggle";
import { LiveControlRow } from "@/components/admin/LiveControlRow";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getVoiceSettingsFn, previewVoiceFn, saveVoiceSettingsFn } from "@/server/voice.functions";
import { interceptSandboxBlocked } from "@/lib/demo/sandboxBlockedIntercept";
import { cn } from "@/lib/utils";

type VoiceSettings = {
  voiceEnabled: boolean;
  autoAnnounce: boolean;
  tapToSpeak: boolean;
  childTalker: boolean;
  childVoiceId: string;
};

/** The bear's fixed voice ("George" — deep, calm, protective). */
const BEAR_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";

/** Mirror of `CHILD_VOICE_OPTIONS` in `voice.server` (ids are opaque). */
const CHILD_VOICES = [
  { id: "pFZP5JQG7iQjIQuC4Bku", key: "lily" },
  { id: "Xb7hH8MSUJpSbSDYk0k2", key: "alice" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", key: "liam" },
  { id: "SAz9YHcvj6GT2YYXdXww", key: "river" },
] as const;

export function LiveVoiceRows() {
  const { t, i18n } = useTranslation(["planner"]);
  const loadFn = useServerFn(getVoiceSettingsFn);
  const saveFn = useServerFn(saveVoiceSettingsFn);
  const previewFn = useServerFn(previewVoiceFn);
  const [previewing, setPreviewing] = useState<string | null>(null);

  const [settings, setSettings] = useState<VoiceSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [cockpitOpen, setCockpitOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      try {
        const res = (await loadFn({ data: { accessToken } })) as VoiceSettings;
        if (!cancelled) setSettings(res);
      } catch {
        /* the row simply stays on its defaults */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadFn]);

  const persist = useCallback(
    async (patch: Partial<VoiceSettings>) => {
      const prev = settings;
      setSettings((current) => (current ? { ...current, ...patch } : current));
      setBusy(true);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
        const res = (await saveFn({ data: { accessToken, ...patch } })) as VoiceSettings;
        setSettings(res);
      } catch (err) {
        setSettings(prev);
        toast.error(
          err instanceof Error ? err.message : t("planner:timeline.kidDisplay.voiceFailed"),
        );
      } finally {
        setBusy(false);
      }
    },
    [saveFn, settings, t],
  );

  /** Hear a voice before choosing it — the sample is cached, so it is free. */
  const preview = useCallback(
    async (voiceId: string, speaker: "bear" | "child") => {
      setPreviewing(voiceId);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
        const locale = i18n.language?.startsWith("en") ? "en" : "de";
        const res = (await previewFn({ data: { accessToken, voiceId, speaker, locale } })) as {
          clip: { url: string | null } | null;
        };
        if (res.clip?.url) await previewElijaClip(res.clip.url, voiceId);
      } catch (err) {
        // In the public demo this opens the bear hint instead of a red toast.
        if (!interceptSandboxBlocked(err)) {
          toast.error(
            err instanceof Error ? err.message : t("planner:timeline.kidDisplay.voiceFailed"),
          );
        }
      } finally {
        setPreviewing(null);
      }
    },
    [i18n.language, previewFn, t],
  );

  const effective: VoiceSettings = settings ?? {
    voiceEnabled: false,
    autoAnnounce: true,
    tapToSpeak: true,
    childTalker: true,
    childVoiceId: CHILD_VOICES[0].id,
  };

  return (
    <>

      <LiveControlRow
        icon={<Volume2 className="h-5 w-5" />}
        title={t("planner:timeline.kidDisplay.voiceLabel")}
        hint={t("planner:timeline.kidDisplay.voiceHint")}
        control={
          <StateSwitch
            checked={effective.voiceEnabled}
            disabled={busy}
            ariaLabel={t("planner:timeline.kidDisplay.voiceLabel")}
            onLabel={t("planner:timeline.kidDisplay.on")}
            offLabel={t("planner:timeline.kidDisplay.off")}
            onCheckedChange={(next) => void persist({ voiceEnabled: next })}
          />
        }
      />


      <LiveControlRow
        icon={<MessageSquareHeart className="h-5 w-5" />}
        title={t("planner:timeline.kidDisplay.voiceDetailsRowTitle")}
        hint={t("planner:timeline.kidDisplay.voiceDetailsHint")}
        onClick={() => setOpen(true)}
        control={<ChevronRight className="h-5 w-5 text-slate-700" aria-hidden />}
      />

      <LightDrawerShell nested open={open} onOpenChange={setOpen} hue="blue" icon={MessageSquareHeart} title={t("planner:timeline.kidDisplay.voiceDetailsTitle")} description={t("planner:timeline.kidDisplay.voiceDetailsDescription")}>
          <div className="space-y-3">
            <div className="divide-y divide-slate-200 border border-slate-200 bg-white shadow-sm overflow-hidden rounded-3xl">
              <VoiceToggleRow
                title={t("planner:timeline.kidDisplay.voiceAutoLabel")}
                hint={t("planner:timeline.kidDisplay.voiceAutoHint")}
                checked={effective.autoAnnounce}
                disabled={busy}
                onChange={(next) => void persist({ autoAnnounce: next })}
                onLabel={t("planner:timeline.kidDisplay.on")}
                offLabel={t("planner:timeline.kidDisplay.off")}
              />
              <VoiceToggleRow
                title={t("planner:timeline.kidDisplay.voiceTapLabel")}
                hint={t("planner:timeline.kidDisplay.voiceTapHint")}
                checked={effective.tapToSpeak}
                disabled={busy}
                onChange={(next) => void persist({ tapToSpeak: next })}
                onLabel={t("planner:timeline.kidDisplay.on")}
                offLabel={t("planner:timeline.kidDisplay.off")}
              />
              <VoiceToggleRow
                title={t("planner:timeline.kidDisplay.voiceTalkerLabel")}
                hint={t("planner:timeline.kidDisplay.voiceTalkerHint")}
                checked={effective.childTalker}
                disabled={busy}
                onChange={(next) => void persist({ childTalker: next })}
                onLabel={t("planner:timeline.kidDisplay.on")}
                offLabel={t("planner:timeline.kidDisplay.off")}
              />
            </div>

            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <p className="px-4 pt-4 text-xs font-semibold uppercase tracking-wider text-slate-700">
                {t("planner:timeline.kidDisplay.voiceChildVoiceTitle")}
              </p>
              <p className="px-4 pb-2 pt-1 text-sm text-slate-700">
                {t("planner:timeline.kidDisplay.voiceChildVoiceHint")}
              </p>
              {(i18n.resolvedLanguage ?? i18n.language ?? "de").slice(0, 2) !== "de" ? (
                <div className="mx-4 mb-3 flex items-center justify-between gap-3 rounded-2xl bg-sky-50 px-3 py-2">
                  <p className="text-sm text-slate-800">{t("planner:timeline.kidDisplay.ownVoiceOnlyHint")}</p>
                  <button
                    type="button"
                    onClick={() => setStudioOpen(true)}
                    className="focus-ring min-h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-sky-900"
                  >
                    {t("planner:timeline.kidDisplay.ownVoiceRecord")}
                  </button>
                </div>
              ) : null}
              <div className="divide-y divide-slate-200">
                {CHILD_VOICES.map((option) => {
                  const active = option.id === effective.childVoiceId;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void persist({ childVoiceId: option.id })}
                      className={cn(
                        "focus-ring flex min-h-14 w-full items-center justify-between px-4 py-3 text-left text-base",
                        active ? "font-semibold text-slate-900" : "text-slate-700",
                      )}
                    >
                      <span>{t(`planner:timeline.kidDisplay.voiceOption.${option.key}`)}</span>
                      <span className="flex items-center gap-2">
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={t("planner:timeline.kidDisplay.voicePreview")}
                          onClick={(event) => {
                            event.stopPropagation();
                            void preview(option.id, "child");
                          }}
                          onKeyDown={(event) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.stopPropagation();
                            event.preventDefault();
                            void preview(option.id, "child");
                          }}
                          className={cn(
                            "focus-ring flex h-11 w-11 items-center justify-center rounded-full bg-sky-100 text-sky-800",
                            previewing === option.id && "opacity-60",
                          )}
                        >
                          <Play className="h-4 w-4" aria-hidden />
                        </span>
                        {active ? <Check className="h-5 w-5 text-sky-700" aria-hidden /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex min-h-14 border border-slate-200 bg-white shadow-sm items-center gap-3 rounded-3xl px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium text-slate-900">
                  {t("planner:timeline.kidDisplay.voiceBearTitle")}
                </span>
                <span className="mt-0.5 block text-sm text-slate-700">
                  {t("planner:timeline.kidDisplay.voiceBearHint")}
                </span>
              </span>
              <button
                type="button"
                aria-label={t("planner:timeline.kidDisplay.voicePreview")}
                onClick={() => void preview(BEAR_VOICE_ID, "bear")}
                className="focus-ring flex h-11 w-11 items-center justify-center rounded-full bg-sky-100 text-sky-800"
              >
                <Play className="h-4 w-4" aria-hidden />
              </button>
            </div>

            {/* Premium: the child's own voice, set up in its own studio. */}
            <button
              type="button"
              onClick={() => {
                // The studio is a full-screen surface: close this drawer first so
                // nothing of the parent view stays visible behind it.
                setOpen(false);
                setStudioOpen(true);
              }}

              className="focus-ring flex min-h-14 border border-slate-200 bg-white shadow-sm w-full items-center gap-3 rounded-3xl px-4 py-3 text-left"
            >
              <Sparkle className="h-5 w-5 text-sky-700" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium text-slate-900">
                  {t("planner:timeline.kidDisplay.childVoice.rowTitle")}
                </span>
                <span className="mt-0.5 block text-sm text-slate-700">
                  {t("planner:timeline.kidDisplay.childVoice.rowHint")}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-slate-700" aria-hidden />
            </button>

            <p className="px-2 text-sm text-slate-700">
              {t("planner:timeline.kidDisplay.voicePriceNote")}
            </p>

            <button
              type="button"
              onClick={() => setCockpitOpen(true)}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-white/80 px-4 py-3 text-left ring-1 ring-slate-200/80 transition-colors hover:bg-white"
            >
              <span className="min-w-0">
                <span className="block text-base font-semibold text-slate-900">
                  {t("symbols:voiceCockpit.title")}
                </span>
                <span className="mt-0.5 block text-sm text-slate-700">
                  {t("symbols:voiceCockpit.subtitle")}
                </span>
              </span>
            </button>
          </div>
      </LightDrawerShell>

      <VoiceCockpitDrawer nested open={cockpitOpen} onOpenChange={setCockpitOpen} />

      <ChildVoiceStudioOverlay
        open={studioOpen}
        onOpenChange={setStudioOpen}
        onChanged={() => {
          // The cloned voice changes which voice the Kid View requests.
          void (async () => {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) return;
            try {
              setSettings((await loadFn({ data: { accessToken } })) as VoiceSettings);
            } catch {
              /* keep the current row state */
            }
          })();
        }}
      />
    </>
  );
}

function VoiceToggleRow({
  title,
  hint,
  checked,
  disabled,
  onChange,
  onLabel,
  offLabel,
}: {
  title: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
  onLabel: string;
  offLabel: string;
}) {
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-slate-900">{title}</span>
        <span className="mt-0.5 block text-sm text-slate-700">{hint}</span>
      </span>
      <StateSwitch
        checked={checked}
        disabled={disabled}
        ariaLabel={title}
        onLabel={onLabel}
        offLabel={offLabel}
        onCheckedChange={onChange}
      />
    </div>
  );
}
