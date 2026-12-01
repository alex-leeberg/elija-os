/**
 * TalkWordingCard — the sentence behind one place on the speaking surface.
 *
 * Not every child says "Ich habe Schmerzen." A family may formulate the place
 * in their own words; saving records the new sentence right away, exactly like
 * renaming an activity. Every earlier fassung stays listenable and can be
 * chosen again — and because a recording belongs to its text, going back costs
 * nothing.
 *
 * In the public demo nothing is written and nothing is recorded: the bear
 * drawer explains who would take over here.
 */
import { requestContentTranslation } from "@/lib/i18n/requestTranslation";
import { useLiveState } from "@/lib/live/liveStateContext";
import { TranslationCorrection } from "@/components/i18n/TranslationCorrection";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
  LoaderCircle,
  MessageSquare,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { SmartInput } from "@/components/ui/smart-input";
import { EditorCard } from "@/components/admin/symbols/editor/EditorCard";
import { Pill, PillButton } from "@/components/admin/symbols/ui/Pill";
import { TALK_WORDING_MAX_LENGTH } from "@elija-os/core/talk/talkWording";
import { interceptSandboxBlocked } from "@/lib/demo/sandboxBlockedIntercept";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { cancelSpeakerOwner, enqueueElijaSpeech, playElijaSpeech, unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";

import {
  activateTalkWordingFn,
  listTalkWordingsFn,
  saveTalkWordingFn,
} from "@/server/talkWording.functions";

type Version = {
  id: string;
  text: string;
  isActive: boolean;
  scope: "family" | "global";
  hasClip: boolean;
  clipUrl: string | null;
};

type Wordings = {
  defaultText: string;
  activeText: string;
  versions: Version[];
  recorded?: boolean;
};

export function TalkWordingCard(props: {
  phraseId: string;
  locale: "de" | "en";
  scope: "family" | "global";
  /** Name to fall back to when the place ships no sentence (food, people, own). */
  fallbackText?: string | null;
  /** The board and the child's tiles relabel themselves after a change. */
  onChanged?: () => void;
  /**
   * Sentence and voice belong together, so the voice lives in THIS card:
   * `null` = no recording yet, `"building"` = it is being recorded right now.
   */
  voiceState?: "ready" | "building" | null;
  /** Records exactly this sentence; absent = no recording action offered. */
  onRecord?: () => Promise<void> | void;
}) {
  const { t } = useTranslation(["symbols", "common"]);
  const { familyId: liveFamilyId } = useLiveState();
  const list = useServerFn(listTalkWordingsFn);
  const save = useServerFn(saveTalkWordingFn);
  const activate = useServerFn(activateTalkWordingFn);

  const [data, setData] = useState<Wordings | null>(null);
  const [draft, setDraft] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const audioOwner = useRef<object>({});
  const audioToken = useRef(0);

  const apply = useCallback((result: Wordings) => {
    setData(result);
    setDraft(result.activeText);
  }, []);

  const refresh = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const result = (await list({
      data: {
        accessToken,
        phraseId: props.phraseId,
        locale: props.locale,
        fallbackText: props.fallbackText ?? null,
      },
    })) as unknown as Wordings;
    apply(result);
  }, [apply, list, props.locale, props.phraseId, props.fallbackText]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Only ever one sentence at a time, and it can always be stopped. */
  const stop = useCallback(() => {
    audioToken.current++;
    cancelSpeakerOwner(audioOwner.current);
    setPlaying(null);
  }, []);

  useEffect(() => () => stop(), [stop]);

  function play(version: Version) {
    stop();
    if (!version.clipUrl) return;
    const mine = audioToken.current;
    unlockElijaMediaChannel();
    setPlaying(version.text);
    const allowed = (): "allowed" | "muted" | "skipped" => mine !== audioToken.current ? "skipped" : window.localStorage.getItem("elija.parentTalker.muted") === "1" ? "muted" : "allowed";
    void enqueueElijaSpeech({
      owner: audioOwner.current, kind: "talker", allowed,
      event: { kind: "preview", source: "parent", trigger: "wording_preview", text: version.text },
      play: (signal) => playElijaSpeech(signal, async () => version.clipUrl, { allowed }),
    }).then(() => { if (mine === audioToken.current) setPlaying(null); });
  }

  async function persist(text: string, mode: "save" | "activate") {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) {
      toast.error(t("common:errors.sessionExpired", { defaultValue: "Sitzung abgelaufen" }));
      return;
    }
    const payload = {
      accessToken,
      phraseId: props.phraseId,
      locale: props.locale,
      scope: props.scope,
      text,
      fallbackText: props.fallbackText ?? null,
    };
    try {
      const result = (await (mode === "save"
        ? save({ data: payload })
        : activate({ data: payload }))) as unknown as Wordings;
      apply(result);
      if (String(props.locale ?? "de").startsWith("de"))
        requestContentTranslation([{ entityType: "talk_phrase", entityId: props.phraseId, field: "label", text: result.activeText ?? text }]);
      props.onChanged?.();
      toast.success(
        result.recorded
          ? t("symbols:talk.wordingRecorded", { defaultValue: "Satz gespeichert und aufgenommen" })
          : t("symbols:talk.wordingSaved", { defaultValue: "Satz gespeichert" }),
      );
    } catch (error) {
      if (interceptSandboxBlocked(error)) return;
      throw error;
    }
  }

  const changed = data ? draft.trim() !== data.activeText.trim() : false;
  const tooLong = draft.trim().length > TALK_WORDING_MAX_LENGTH;

  return (
    <EditorCard
      icon={<MessageSquare className="h-4 w-4" aria-hidden />}
      title={t("symbols:talk.wordingLabel", { defaultValue: "Satz, den das Kind sagt" })}
      hint={t("symbols:talk.wordingHint", {
        defaultValue: "Eigene Worte sind erlaubt. Nach dem Speichern wird der Satz aufgenommen.",
      })}
      tone="blue"
    >
      {data === null ? (
        <p className="flex items-center gap-2 text-base leading-relaxed text-slate-700">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
          {t("common:states.loading", { defaultValue: "Wird geladen" })}
        </p>
      ) : (
        <div className="space-y-3">
          {/* Voice belongs to the sentence: one place says how it stands and
              records it, instead of a second box further down. */}
          {props.onRecord ? (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-background/70 p-3">
              {props.voiceState === "building" ? (
                <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-sky-700" aria-hidden />
              ) : props.voiceState === "ready" ? (
                <Volume2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
              ) : (
                <VolumeX className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
              )}
              <p className="min-w-0 flex-1 text-base leading-relaxed text-slate-700">
                {props.voiceState === "building"
                  ? t("symbols:talk.voiceBuilding")
                  : props.voiceState === "ready"
                    ? t("symbols:talk.voiceReady", {
                        defaultValue: "Stimme ist fertig und liegt auf dem Gerät.",
                      })
                    : t("symbols:talk.voiceMissingOne", {
                        defaultValue: "Stimme fehlt noch für diesen Satz.",
                      })}
              </p>
              <AsyncButton
                disabled={props.voiceState === "building"}
                onClick={async () => {
                  await props.onRecord?.();
                }}
              >
                <Volume2 className="mr-2 h-4 w-4" aria-hidden />
                {props.voiceState === "ready"
                  ? t("symbols:talk.voiceRecordAgain", { defaultValue: "Neu aufnehmen" })
                  : t("symbols:talk.voiceRecordOne", { defaultValue: "Aufnehmen" })}
              </AsyncButton>
            </div>
          ) : null}

          <SmartInput
            value={draft}
            onChange={setDraft}
            maxLength={TALK_WORDING_MAX_LENGTH}
            placeholder={data.defaultText}
            aria-label={t("symbols:talk.wordingLabel", { defaultValue: "Satz, den das Kind sagt" })}
          />

          <div className="flex flex-wrap items-center gap-2">
            <AsyncButton
              disabled={!changed || tooLong || draft.trim().length === 0}
              onClick={() => persist(draft, "save")}
            >
              {t("symbols:talk.wordingSave", { defaultValue: "Speichern und aufnehmen" })}
            </AsyncButton>
            {data.activeText.trim() !== data.defaultText.trim() ? (
              <AsyncButton variant="ghost" onClick={() => persist(data.defaultText, "activate")}>
                <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
                {t("symbols:talk.wordingReset", { defaultValue: "Vorgabe verwenden" })}
              </AsyncButton>
            ) : null}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {t("symbols:talk.wordingVersions", { defaultValue: "Frühere Fassungen" })}
            </p>
            <ul className="space-y-2">
              {data.versions.map((version) => (
                <li key={`${version.id}-${version.text}`} className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 text-base leading-relaxed text-slate-700">
                    {version.text}
                  </span>
                  <Pill tone={version.hasClip ? "success" : "warning"}>
                    {version.hasClip
                      ? t("symbols:talk.wordingHasClip", { defaultValue: "aufgenommen" })
                      : t("symbols:talk.wordingNoClip", { defaultValue: "noch ohne Stimme" })}
                  </Pill>
                  {version.hasClip ? (
                    playing === version.text ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={stop}
                        aria-label={t("symbols:talk.wordingStop", { defaultValue: "Stoppen" })}
                        className="min-h-11 min-w-11"
                      >
                        <Square className="h-4 w-4" aria-hidden />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => play(version)}
                        aria-label={t("symbols:talk.wordingPlay", { defaultValue: "Anhören" })}
                        className="min-h-11 min-w-11"
                      >
                        <Play className="h-4 w-4" aria-hidden />
                      </Button>
                    )
                  ) : null}
                  {version.isActive ? (
                    <Pill tone="primary">
                      {t("symbols:talk.wordingActive", { defaultValue: "aktiv" })}
                    </Pill>
                  ) : (
                    <PillButton
                      type="button"
                      tone="primary"
                      className="min-h-11"
                      onClick={() => void persist(version.text, "activate")}
                    >
                      {t("symbols:talk.wordingUse", { defaultValue: "Wieder verwenden" })}
                    </PillButton>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {props.scope === "family" && props.locale === "de" && data?.activeText ? (
        <TranslationCorrection
          className="mt-3"
          familyId={liveFamilyId}
          entityType="talk_phrase"
          entityId={props.phraseId}
          source={data.activeText}
        />
      ) : null}
    </EditorCard>
  );
}
