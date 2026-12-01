import { nightAllowsTrigger } from "@elija-os/core/kid/nightMode";
/**
 * useElijaVoice — the Kid View's speaker.
 *
 * Everything the bear can say is already produced as an mp3, downloaded once
 * and kept in the device cache, so this hook only *chooses* and *plays*.
 * Timing decisions live in `@elija-os/core/voice/speechQueue`, sentence
 * wording in `.../utterance` — this file is the thin bridge between them,
 * IndexedDB and the browser's audio element.
 *
 * Offline is a first-class case: the sentence index and the family's voice
 * switches are mirrored into `localStorage`, the audio itself into IndexedDB,
 * so a plane-mode tablet still speaks.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { TALK_SERVER_FALLBACK_MS, raceVoiceTimeout } from "@elija-os/core/kid/talkPlayback";

import {
  IDLE_SPEECH_STATE,
  decideSpeech,
  markFinished,
  type SpeechState,
  type SpeechTrigger,
} from "@elija-os/core/voice/speechQueue";
import {
  IDLE_VOICE_PLAYBACK,
  finishVoicePlayback,
  interruptVoicePlayback,
  queueVoicePlayback,
  startVoicePlayback,
  type VoicePlaybackSource,
} from "@elija-os/core/voice/playbackStatus";
import {
  buildSentence,
  buildTapUtterances,
  relationFor,
  type UtteranceKind,
  type VoiceLocale,
} from "@elija-os/core/voice/utterance";
import type { AutoLogKind } from "@elija-os/core/autolog/prompt";
import { normalizeSpokenText } from "@elija-os/core/voice/clipKey";
import { modularSegmentsFor, resolveSentenceAudio, VOICE_TAP_TIMEOUT_MS } from "@elija-os/core/voice/voiceModules";
import { talkPhrase, type TalkAreaId, type TalkPhraseId } from "@elija-os/core/talk/talkBoard";
import { talkSignalFor } from "@elija-os/core/talk/talkSignals";
import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import { supabase } from "@/integrations/supabase/client";
import {
  cancelSpeakerOwner,
  cancelWaitingSpeech,
  enqueueElijaSpeech,
  playElijaSpeech,
  playElijaDeviceVoice,
  installElijaMediaUnlock,
  unlockElijaMediaChannel,
} from "@/lib/audio/elijaAudio";
import { localClipUrl } from "@/lib/voice/clipCache";
import { reportVoice } from "@/lib/offline/offlineReadinessStore";
import { useLocalizedContent } from "@/lib/i18n/useLocalizedContent";
import { thisDevicePushEndpoint } from "@/lib/push/thisDeviceEndpoint";
import { getActiveKidCardId } from "@/lib/kid/activeCardStore";
import { recordVoiceEvent } from "@/lib/voice/voiceEventLog";
import {
  enqueueTalkOutbox,
  readTalkOutbox,
  removeTalkOutbox,
  type TalkOutboxEntry,
} from "@/lib/voice/talkOutbox";

import {
  ensureTalkClipsFn,
  ensureVoiceClipsFn,
  getVoiceManifestFn,
  saveVoiceSettingsFn,
  speakChildIntentFn,
  ensureChildSentenceFn,
  speakTalkPhraseFn,
} from "@/server/voice.functions";
import { endBearLine, startBearLine } from "@/lib/voice/bearSpotlightBus";

type VoiceSettings = {
  voiceEnabled: boolean;
  autoAnnounce: boolean;
  tapToSpeak: boolean;
  childTalker: boolean;
  childVoiceId: string;
};

const DEFAULT_SETTINGS: VoiceSettings = {
  voiceEnabled: false,
  autoAnnounce: true,
  tapToSpeak: true,
  childTalker: true,
  childVoiceId: "",
};

/** Sentence index + switches survive a reload and a dead network. */
const INDEX_STORAGE_KEY = "elija.voice.index.v1";

type ClipRef = { phraseKey: string; signedUrl: string | null };
type ClipSpeaker = "bear" | "child";

async function token(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function cacheKey(text: string, speaker?: ClipSpeaker): string {
  const base = normalizeSpokenText(text).toLowerCase();
  return speaker ? `${speaker}:${base}` : base;
}

function readStoredIndex(locale: VoiceLocale): {
  clips: Array<{ text: string; phraseKey: string; speaker?: ClipSpeaker }>;
  settings: VoiceSettings | null;
} {
  if (typeof localStorage === "undefined") return { clips: [], settings: null };
  try {
    const raw = localStorage.getItem(`${INDEX_STORAGE_KEY}.${locale}`);
    if (!raw) return { clips: [], settings: null };
    const parsed = JSON.parse(raw) as {
      clips?: Array<{ text: string; phraseKey: string; speaker?: ClipSpeaker }>;
      settings?: VoiceSettings;
    };
    return { clips: parsed.clips ?? [], settings: parsed.settings ?? null };
  } catch {
    return { clips: [], settings: null };
  }
}

function writeStoredIndex(
  locale: VoiceLocale,
  clips: Array<{ text: string; phraseKey: string; speaker?: ClipSpeaker }>,
  settings: VoiceSettings,
) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(`${INDEX_STORAGE_KEY}.${locale}`, JSON.stringify({ clips, settings }));
  } catch {
    /* storage full or private mode — the online path still works */
  }
}

export function useElijaVoice(options?: { suppressed?: boolean; bearSilent?: boolean; surface?: "kid" | "parent" }) {
  const { i18n } = useTranslation();
  /** Pro mode: the bear stays silent; stored settings never change. */
  const suppressedRef = useRef(Boolean(options?.suppressed));
  suppressedRef.current = Boolean(options?.suppressed);
  /** Night: bear silent, talker still speaks. */
  const bearSilentRef = useRef(Boolean(options?.bearSilent));
  bearSilentRef.current = Boolean(options?.bearSilent);
  const locale: VoiceLocale = i18n.language?.startsWith("en") ? "en" : "de";
  const { tl } = useLocalizedContent();

  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  /** spoken text → clip reference (phrase key + fresh signed link). */
  const refs = useRef<Map<string, ClipRef>>(new Map());
  /** spoken text → object URL of the locally cached blob. */
  const local = useRef<Map<string, string>>(new Map());
  const speech = useRef<SpeechState>(IDLE_SPEECH_STATE);
  const [playback, setPlayback] = useState(IDLE_VOICE_PLAYBACK);
  const playbackRef = useRef(IDLE_VOICE_PLAYBACK);
  /** The bear sentence that is audibly playing right now (for the Kid View spotlight). */
  const [bearLine, setBearLine] = useState<string | null>(null);
  const owner = useRef<object>({});
  const surface = options?.surface ?? "kid";
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const mountedRef = useRef(true);
  /** The last talker line, so "Nochmal bitte." can repeat it. */
  const lastTalkText = useRef<string | null>(null);

  /** Resolve one sentence to a playable local URL, downloading it once. */
  const resolveUrl = useCallback(async (text: string, speaker?: ClipSpeaker): Promise<string | null> => {
    const key =
      speaker && refs.current.has(cacheKey(text, speaker))
        ? cacheKey(text, speaker)
        : cacheKey(text);
    const existing = local.current.get(key);
    if (existing) return existing;
    const ref = refs.current.get(key);
    if (!ref) return null;
    const url = await localClipUrl(ref.phraseKey, ref.signedUrl);
    if (url) local.current.set(key, url);
    return url;
  }, []);

  const hasClip = useCallback((text: string, speaker: ClipSpeaker): boolean => {
    return refs.current.has(cacheKey(text, speaker)) || refs.current.has(cacheKey(text));
  }, []);

  /** New cached blocks survive reloads just like the initial manifest. */
  const registerClips = useCallback((clips: readonly { text: string; speaker: ClipSpeaker; phraseKey: string; url: string | null }[]) => {
    for (const clip of clips) refs.current.set(cacheKey(clip.text, clip.speaker), { phraseKey: clip.phraseKey, signedUrl: clip.url });
    writeStoredIndex(locale, [...refs.current].map(([key, ref]) => {
      const speaker: ClipSpeaker = key.startsWith("bear:") ? "bear" : "child";
      return { text: key.replace(/^(bear|child):/, ""), speaker, phraseKey: ref.phraseKey };
    }), settingsRef.current);
  }, [locale]);

  /**
   * Resolve a sentence to one or more playable local URLs:
   * 1. Direct full-sentence clip if cached (backward compatibility),
   * 2. Modular `[carrier, label]` chain via `modularSegmentsFor`.
   */
  const resolvePlayableUrls = useCallback(
    async (
      text: string,
      speaker: ClipSpeaker,
      modular?: { kind: UtteranceKind; label: string | null },
    ): Promise<string[] | null> => {
      return resolveSentenceAudio(text, modular ? { ...modular, locale } : undefined,
        (part) => resolveUrl(part, speaker));
    },
    [locale, resolveUrl],
  );

  /** Offline boot: rebuild the index from storage before any network call. */
  useEffect(() => {
    const stored = readStoredIndex(locale);
    if (stored.clips.length > 0) {
      const map = new Map<string, ClipRef>();
      for (const clip of stored.clips) {
        map.set(cacheKey(clip.text, clip.speaker), { phraseKey: clip.phraseKey, signedUrl: null });
      }
      refs.current = map;
      setReady(true);
    }
    if (stored.settings) setSettings(stored.settings);
  }, [locale]);

  const loadManifest = useCallback(async () => {
    const accessToken = await token();
    if (!accessToken) return;
    try {
      const res = await getVoiceManifestFn({ data: { accessToken, locale } });
      const next = new Map<string, ClipRef>();
      for (const clip of res.clips) {
        next.set(cacheKey(clip.text, clip.speaker), { phraseKey: clip.phraseKey, signedUrl: clip.url });
      }
      refs.current = next;
      local.current = new Map();
      const nextSettings: VoiceSettings = {
        voiceEnabled: res.settings.voiceEnabled,
        autoAnnounce: res.settings.autoAnnounce,
        tapToSpeak: res.settings.tapToSpeak,
        childTalker: res.settings.childTalker,
        childVoiceId: res.settings.childVoiceId,
      };
      setSettings(nextSettings);
      setReady(true);
      writeStoredIndex(
        locale,
        res.clips.map((clip) => ({ text: clip.text, phraseKey: clip.phraseKey, speaker: clip.speaker })),
        nextSettings,
      );
      // Warm the device cache in the background so the first tap is instant
      // and a later loss of network changes nothing.
      if (nextSettings.voiceEnabled || nextSettings.childTalker) {
        void (async () => {
          // Flugmodus-Garantie: every clip is counted, so the divider line
          // only turns solid once all bear and talker sentences are stored.
          const total = res.clips.length;
          let done = 0;
          reportVoice({ done, total });
          for (const clip of res.clips) {
            if (await resolveUrl(clip.text, clip.speaker)) done += 1;
            if (done % 10 === 0 || done === total) reportVoice({ done, total });
          }
          reportVoice({ done, total });
        })();
      } else {
        reportVoice({ done: 0, total: 0 }); // voice off: nothing to store
      }
    } catch {
      /* voice stays silent — never break the Kid View over audio */
    }
  }, [locale, resolveUrl]);

  useEffect(() => {
    void loadManifest();
    const refresh = () => { void loadManifest(); };
    window.addEventListener("elija:talk-studio-changed", refresh);
    return () => window.removeEventListener("elija:talk-studio-changed", refresh);
  }, [loadManifest]);

  const stopSpeaking = useCallback(() => {
    cancelSpeakerOwner(owner.current);
    speech.current = markFinished(speech.current, Date.now());
    const interrupted = interruptVoicePlayback(playbackRef.current);
    playbackRef.current = interrupted;
    setPlayback(interrupted);
    setBearLine(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const currentOwner = owner.current;
    return () => { mountedRef.current = false; cancelSpeakerOwner(currentOwner); };
  }, []);
  useEffect(() => {
    if (options?.suppressed) stopSpeaking();
  }, [options?.suppressed, stopSpeaking]);

  const playLine = useCallback(
    (
      text: string,
      trigger: SpeechTrigger,
      source: VoicePlaybackSource = "system",
      opts?: { bear?: boolean; target?: string | null; modular?: { kind: UtteranceKind; label: string | null } },
    ): boolean => {
      const childVoice = !opts?.bear && (trigger === "talker" || trigger === "childTap");
      let spotId = 0;
      const event = { kind: childVoice ? "talker" : "bear", source, trigger, text, itemId: getActiveKidCardId() };
      const allowed = (): "allowed" | "muted" | "skipped" => {
        if (!mountedRef.current || suppressedRef.current) return "skipped";
        if (!nightAllowsTrigger(bearSilentRef.current, trigger)) return "muted";
        if (surface === "parent" && (!childVoice || document.documentElement.classList.contains("kid-parent-hidden"))) return "skipped";
        if (surface === "parent" && window.localStorage.getItem("elija.parentTalker.muted") === "1") return "muted";
        if (!childVoice && !settingsRef.current.voiceEnabled) return "muted";
        return "allowed";
      };
      const permission = allowed();
      if (permission !== "allowed") { recordVoiceEvent({ ...event, outcome: permission, reason: "view or voice setting" }); return false; }
      // No recording yet (not produced, credit empty, offline before warm-up):
      // the device voice speaks it — a child is never left in silence.
      const speaker: ClipSpeaker = childVoice ? "child" : "bear";
      const hasRecording =
        hasClip(text, speaker) ||
        Boolean(
          opts?.modular &&
            modularSegmentsFor(opts.modular.kind, opts.modular.label, locale)?.every((seg) =>
              hasClip(seg, speaker),
            ),
        );
      const deviceLang = locale === "de" ? "de-DE" : "en";
      const decision = decideSpeech(trigger, speech.current, Date.now());
      if (!decision.play) return false;
      const queued = queueVoicePlayback(playbackRef.current, source);
      playbackRef.current = queued;
      setPlayback(queued);
      const playbackToken = queued.token;
      void enqueueElijaSpeech({
        owner: owner.current, kind: childVoice ? "talker" : "bear", interrupt: trigger === "childTap", allowed, event,
        play: async (signal) => {
          const onStart = () => {
            const playing = startVoicePlayback(playbackRef.current, playbackToken);
            playbackRef.current = playing;
            if (mountedRef.current) setPlayback(playing);
            if (mountedRef.current && !childVoice) {
              setBearLine(text);
              if (surface === "kid") spotId = startBearLine(text, opts?.target ?? null);
            }
          };
          // A clip that is neither on the device nor reachable within 3.0 s
          // must not hold the child's tap: the device voice speaks instead.
          const urls = hasRecording
            ? await Promise.race([
                resolvePlayableUrls(text, speaker, opts?.modular),
                new Promise<null>((r) => setTimeout(() => r(null), VOICE_TAP_TIMEOUT_MS)),
              ])
            : null;
          if (!urls || urls.length === 0) {
            if (decision.delayMs) await new Promise((r) => setTimeout(r, decision.delayMs));
            if (signal.aborted) return "interrupted";
            if (allowed() !== "allowed") return "skipped";
            onStart();
            return playElijaDeviceVoice(signal, text, deviceLang);
          }
          return playElijaSpeech(signal, async () => urls, { delayMs: decision.delayMs, allowed, onStart });
        },
      }).then(() => {
        if (mountedRef.current && !childVoice) setBearLine((cur) => (cur === text ? null : cur));
        if (spotId) endBearLine(spotId);
        speech.current = markFinished(speech.current, Date.now());
        const finished = finishVoicePlayback(playbackRef.current, playbackToken);
        playbackRef.current = finished;
        if (mountedRef.current) setPlayback(finished);
      });
      return true;
    }, [hasClip, locale, resolvePlayableUrls, surface],
  );

  /** Last safety net: no recording reachable → the device voice says it, so the child is never silent. */
  const speakWithDeviceVoice = useCallback((text: string): boolean => {
    if (suppressedRef.current || !mountedRef.current) return false;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
    void enqueueElijaSpeech({
      owner: owner.current, kind: "talker", interrupt: true,
      allowed: () => !mountedRef.current || suppressedRef.current ? "skipped" : "allowed",
      event: { kind: "talker", source: "child", trigger: "device_voice", text, itemId: getActiveKidCardId() },
      play: (signal) => playElijaDeviceVoice(signal, text, locale === "de" ? "de-DE" : "en"),
    });
    return true;
  }, [locale]);

  const speakKind = useCallback(
    (kind: UtteranceKind, label: string | null, trigger: SpeechTrigger): boolean => {
      const localized = tl(label);
      const text = buildSentence(kind, localized, locale);
      return text ? playLine(text, trigger, "system", { modular: { kind, label: localized } }) : false;
    },
    [locale, playLine, tl],
  );


  /**
   * Unlock audio on the very first touch, exactly like the Kid View's other
   * sounds: iPad Safari drops any sound that was not started from a gesture,
   * which used to swallow the first announcement after opening the view.
   */
  const prime = useCallback(() => {
    unlockElijaMediaChannel();
  }, []);

  /* Safari only counts a lifted finger / click / key as a sound gesture, and
     re-locks after a tab switch — the shared speaker re-arms on its own. */
  useEffect(() => {
    installElijaMediaUnlock();
  }, []);

  /** "Garten ist fertig." — 1s after the completion sound. */
  const announceDone = useCallback(
    (label: string | null) => {
      // R4: a waiting "Jetzt X." for the card that just finished is stale.
      const stale = buildSentence("now", label, locale);
      if (stale) cancelWaitingSpeech("bear", stale, "R4 stale: card already finished");
      if (!settings.autoAnnounce) return;
      speakKind("done", label, "done");
    },
    [settings.autoAnnounce, speakKind, locale],
  );

  /** "Jetzt Auto fahren." — 3s after the previous line. */
  const announceNow = useCallback(
    (label: string | null) => {
      if (!settings.autoAnnounce) return;
      speakKind("now", label, "announce");
    },
    [settings.autoAnnounce, speakKind],
  );

  /** "Alles fertig. Gut gemacht." — the last card of the day was checked off. */
  const announceDayDone = useCallback(() => {
    if (!settings.autoAnnounce) return;
    speakKind("dayDone", null, "announce");
  }, [settings.autoAnnounce, speakKind]);

  /** "Noch zwei Minuten Garten." — the transition warning. */
  const announceSoon = useCallback(
    (label: string | null) => {
      if (!settings.autoAnnounce) return;
      speakKind("soonWarning", label, "announce");
    },
    [settings.autoAnnounce, speakKind],
  );

  /** The lines that belong to no label ("Was hast du gegessen?"), produced once. */
  const ensureGlobalLines = useCallback(async () => {
    const accessToken = await token();
    if (!accessToken) return;
    try {
      await ensureVoiceClipsFn({ data: { accessToken, locale, labels: [] } });
      await loadManifest();
    } catch {
      /* silence is an acceptable degradation */
    }
  }, [loadManifest, locale]);

  /**
   * The bear asks the question of the moment. In the child's view this is the
   * child's own screen, so it is NOT tied to the announcement switch and does
   * not wait: it speaks straight away and steps in front of any announcement.
   * If the sentence has no sound yet, it is produced once and then spoken.
   */
  const announceAutoLogQuestion = useCallback(
    async (kind: AutoLogKind) => {
      const utteranceKind = `ask${kind[0]?.toUpperCase()}${kind.slice(1)}` as UtteranceKind;
      // Queued behind "… ist fertig." — the question never cuts it off.
      if (speakKind(utteranceKind, null, "ask")) return true;
      await ensureGlobalLines();
      return speakKind(utteranceKind, null, "ask");
    },
    [ensureGlobalLines, speakKind],
  );


  /** "Es ist noch Schlafenszeit." — the child taps during night mode. */
  const speakNightStill = useCallback((source: VoicePlaybackSource = "system") => {
    if (!settings.tapToSpeak) return;
    const text = buildSentence("nightStill", null, locale);
    // A child tap passes the night filter; it stays the bear (spotlight + lips).
    if (text) playLine(text, "childTap", source, { bear: true, target: ".elija-night-card" });
  }, [locale, playLine, settings.tapToSpeak]);

  /** Tap on a card: always anchor in the present, then name the tapped one. */
  const speakTap = useCallback(
    (input: {
      activeLabel: string | null;
      targetLabel?: string | null;
      activeIndex: number;
      targetIndex: number;
      /** CSS selector of the tapped card, lit while its line plays. */
      targetSelector?: string | null;
    }, source: VoicePlaybackSource = "system") => {
      if (!settings.tapToSpeak) return;
      const relation = relationFor(input.activeIndex, input.targetIndex);
      const lines = buildTapUtterances(
        { activeLabel: input.activeLabel, targetLabel: input.targetLabel, relation },
        locale,
      );
      lines.forEach((line, index) =>
        // Both lines are the bear's: "Jetzt X" lights the Now card, "Später Y" the tapped card.
        playLine(line.text, index === 0 ? "tap" : "talker", source, {
          bear: true,
          target: index === 0 ? "[data-kid-card-lane] [data-kid-card-face]" : input.targetSelector ?? null,
          modular: {
            kind: line.kind,
            label: index === 0 ? input.activeLabel ?? null : input.targetLabel ?? null,
          },
        }),
      );
    },
    [locale, playLine, settings.tapToSpeak],
  );

  /**
   * The child's own voice + a push to every parent. Returns whether a sentence
   * was actually heard, so the tile can invite another tap instead of pretending.
   */
  const speakChildIntent = useCallback(
    async (
      kind: "refuse" | "pause" | "continue" | "help" | "delay" | "want" | "ate" | "notAte" | "drank" | "notDrank" | "tookMedicine" | "notTookMedicine",
      label: string,
      notifyParents = true,
      opts?: { plannedDayItemId?: string | null },
    ): Promise<boolean> => {
      if (!settings.childTalker) return true;
      const text = buildSentence(kind, label, locale);
      let spoken = text
        ? playLine(text, "childTap", "system", { modular: { kind, label } })
        : false;
      if (!notifyParents) {
        /* Eating / medicine answers: no parent message, but the sentence
           still needs its sound — produce it once, then say it. */
        if (spoken || !text) return spoken;
        if (kind !== "ate" && kind !== "notAte" && kind !== "drank" && kind !== "notDrank" && kind !== "tookMedicine" && kind !== "notTookMedicine") {
          return spoken;
        }
        const accessToken = await token();
        if (!accessToken) return false;
        try {
          const race = await raceVoiceTimeout(
            ensureChildSentenceFn({ data: { accessToken, kind, label, locale } }),
            TALK_SERVER_FALLBACK_MS,
          );
          const res = race.timedOut ? { clips: [] } : race.value;
          registerClips(res.clips);
          if (res.clips.length) spoken = playLine(text, "childTap", "system", { modular: { kind, label } });
        } catch {
          /* the child's screen never shows a voice error */
        }
        if (!spoken && text) spoken = speakWithDeviceVoice(text);
        return spoken;
      }
      const accessToken = await token();
      if (!accessToken) return spoken;
      try {
        // The parent message keeps running in the background; only the
        // child's ear stops waiting after 3.5 s and hears the device voice.
        const pending = speakChildIntentFn({
          data: {
            accessToken,
            kind,
            label,
            locale,
            // The tablet the child is holding must not buzz with the child's
            // own message — exclude this device from the parent fan-out.
            excludePushEndpoint: await thisDevicePushEndpoint(),
            // Anchor the sentence to the card that was open while it spoke, so
            // the live plan files it exactly there.
            plannedDayItemId:
              opts?.plannedDayItemId ?? getActiveKidCardId() ?? null,
          },
        });
        const race = await raceVoiceTimeout(pending, spoken ? 60_000 : TALK_SERVER_FALLBACK_MS);
        if (race.timedOut) {
          pending.catch(() => {});
          if (!spoken && text) spoken = speakWithDeviceVoice(text);
          return spoken;
        }
        const res = race.value;
        registerClips(res.clips);
        if (!spoken && res.clips.length && text) spoken = playLine(text, "childTap", "system", { modular: { kind, label } });
      } catch {
        /* the child's screen never shows a voice error */
      }
      if (!spoken && text) spoken = speakWithDeviceVoice(text);
      return spoken;
    },
    [locale, playLine, registerClips, settings.childTalker, speakWithDeviceVoice],
  );



  /**
   * The talker: one fixed phrase, spoken in the child's own voice, plus a
   * message to every parent. Playback is free and works offline; a missing
   * clip is produced once through the server and then cached like all others.
   */
  const speakTalkPhrase = useCallback(
    async (
      phraseId: TalkPhraseId,
      options: {
        notifyParents?: boolean;
        overrideText?: string;
        source?: VoicePlaybackSource;
      } = {},
    ): Promise<boolean> => {
      // `overrideText` only ever carries a wording the FAMILY stored in their
      // settings (the child's own button). It is used for instant local
      // playback; the server re-reads the stored sentence itself, so no free
      // text can enter the talker through this door.
      const text = options.overrideText?.trim() || talkPhraseText(phraseId, locale);
      if (!text) return false;
      lastTalkText.current = text;
      let spoken = playLine(text, "childTap", options.source ?? "talker");
      /* Outside German the child speaks only with its own recorded voice.
         Without one, the device voice reads the sentence (free, respects mute). */
      if (!spoken && locale !== "de" && !suppressedRef.current) {
        spoken = true;
        void enqueueElijaSpeech({
          owner: owner.current, kind: "talker", interrupt: true,
          allowed: () => !mountedRef.current || suppressedRef.current ? "skipped" : "allowed",
          event: { kind: "talker", source: "child", trigger: "device_voice", text, itemId: getActiveKidCardId() },
          play: (signal) => playElijaDeviceVoice(signal, text, locale),
        });
      }
      if (options.notifyParents === false) return spoken;
      /* Fixed places carry their area in the board. An own sentence or a
         family-fed tile (food, people, theme) does not — it still has to reach
         the parents, so the area falls back to the one in its place key. */
      const phrase = talkPhrase(phraseId);
      const areaOfKey = /^talk\.(food|people|topic)\./.exec(String(phraseId))?.[1];
      const area = phrase?.area ?? ((areaOfKey ?? "topic") as TalkAreaId);
      const event: TalkOutboxEntry = {
        eventId: crypto.randomUUID(),
        phraseId,
        locale,
        // Which activity card was open on the child's screen right now.
        plannedDayItemId: getActiveKidCardId(),
        urgency: talkSignalFor(phraseId, area).urgency,
        createdAt: new Date().toISOString(),
      };
      if (typeof localStorage !== "undefined") enqueueTalkOutbox(localStorage, event);
      const accessToken = await token();
      if (!accessToken) return spoken;
      try {
        const pending = speakTalkPhraseFn({
          data: {
            accessToken,
            phraseId,
            locale,
            eventId: event.eventId,
            plannedDayItemId: event.plannedDayItemId ?? null,
            excludePushEndpoint: await thisDevicePushEndpoint(),
          },
        });
        const race = await raceVoiceTimeout(pending, spoken ? 60_000 : TALK_SERVER_FALLBACK_MS);
        if (race.timedOut) {
          // Slow server: the child hears the device voice now; the message
          // still reaches the parents and leaves the outbox when it lands.
          pending
            .then(() => { if (typeof localStorage !== "undefined") removeTalkOutbox(localStorage, event.eventId); })
            .catch(() => {});
          if (!spoken) spoken = speakWithDeviceVoice(text);
          return spoken;
        }
        const res = race.value;
        if (res.clip) {
          const key = cacheKey(res.clip.text, res.clip.speaker ?? "child");
          if (!refs.current.has(key)) {
            refs.current.set(key, { phraseKey: res.clip.phraseKey, signedUrl: res.clip.url });
          }
          // The sound exists now — a first silent attempt is repaired here.
          if (!spoken) spoken = playLine(res.clip.text, "childTap", options.source ?? "talker");
        }
        if (typeof localStorage !== "undefined") removeTalkOutbox(localStorage, event.eventId);
      } catch {
        /* Kept in the outbox; reconnect retries without disturbing the child. */
      }
      if (!spoken) spoken = speakWithDeviceVoice(text);
      return spoken;
    },
    [locale, playLine, speakWithDeviceVoice],
  );

  const flushTalkOutbox = useCallback(async () => {
    if (typeof localStorage === "undefined") return;
    const accessToken = await token();
    if (!accessToken) return;
    for (const entry of readTalkOutbox(localStorage)) {
      try {
        await speakTalkPhraseFn({
          data: {
            accessToken,
            phraseId: entry.phraseId,
            locale: entry.locale,
            eventId: entry.eventId,
            plannedDayItemId: entry.plannedDayItemId ?? null,
            excludePushEndpoint: await thisDevicePushEndpoint(),
          },
        });
        removeTalkOutbox(localStorage, entry.eventId);
      } catch {
        return;
      }
    }
  }, []);

  useEffect(() => {
    void flushTalkOutbox();
    window.addEventListener("online", flushTalkOutbox);
    return () => window.removeEventListener("online", flushTalkOutbox);
  }, [flushTalkOutbox]);

  /** "Nochmal bitte." — say the last talker line again. */
  const repeatLastTalk = useCallback(() => {
    const text = lastTalkText.current;
    return text ? playLine(text, "childTap") : false;
  }, [playLine]);

  /**
   * Pre-warm: produce the "Ich möchte X" sounds for today's activities in the
   * background (one at a time, max 8, only missing ones), so a wish tap plays
   * instantly instead of waiting 2–4 s for the server.
   */
  const prewarmedRef = useRef(new Set<string>());
  const prewarmWishes = useCallback(async (labels: readonly string[]) => {
    if (!settings.childTalker) return;
    const todo = [...new Set(labels.map((l) => l.trim()).filter(Boolean))]
      .map((label) => ({ label, text: buildSentence("want", label, locale) }))
      .filter((x): x is { label: string; text: string } => {
        if (!x.text || prewarmedRef.current.has(`${locale}:${x.text}`)) return false;
        if (hasClip(x.text, "child") || modularSegmentsFor("want", x.label, locale)?.every((part) => hasClip(part, "child"))) return false;
        return true;
      })
      .slice(0, 8);
    if (todo.length === 0) return;
    const accessToken = await token();
    if (!accessToken) return;
    for (const { label, text } of todo) {
      prewarmedRef.current.add(`${locale}:${text}`);
      try {
        const res = await ensureChildSentenceFn({ data: { accessToken, kind: "want", label, locale } });
        registerClips(res.clips);
        for (const clip of res.clips) {
          await resolveUrl(clip.text, clip.speaker);
        }
        if (!res.clips.length) prewarmedRef.current.delete(`${locale}:${text}`);
      } catch {
        prewarmedRef.current.delete(`${locale}:${text}`);
        /* the tap path still produces it on demand */
      }
    }
  }, [hasClip, locale, registerClips, resolveUrl, settings.childTalker]);

  /** Produce the whole talker pack once, so the first tap is instant. */
  const ensureTalkPack = useCallback(async () => {
    const accessToken = await token();
    if (!accessToken) return;
    try {
      await ensureTalkClipsFn({ data: { accessToken, locale } });
      await loadManifest();
    } catch {
      /* silence is an acceptable degradation */
    }
  }, [loadManifest, locale]);

  /** Produce any missing clip pack for today's labels (1 🐟 per new label). */
  const ensureLabels = useCallback(
    async (labels: string[]) => {
      if (!settings.voiceEnabled) return;
      const missing = labels
        .map((label) => normalizeSpokenText(tl(label) ?? label))
        .filter((label) => {
          if (!label) return false;
          const clean = label.replace(/[.!?]+$/g, "").trim();
          if (clean && hasClip(clean, "bear")) return false;
          const legacy = buildSentence("now", label, locale);
          return !(legacy && hasClip(legacy, "bear"));
        });
      if (missing.length === 0) return;
      const accessToken = await token();
      if (!accessToken) return;
      try {
        await ensureVoiceClipsFn({ data: { accessToken, locale, labels: missing.slice(0, 40) } });
        await loadManifest();
      } catch {
        /* silence is an acceptable degradation */
      }
    },
    [hasClip, loadManifest, locale, settings.voiceEnabled, tl],
  );

  /** The subtle speaker button in the Kid View toggles the whole feature. */
  const toggleEnabled = useCallback(async () => {
    const next = !settings.voiceEnabled;
    prime();
    setSettings((prev) => ({ ...prev, voiceEnabled: next }));
    const accessToken = await token();
    if (!accessToken) return;
    try {
      await saveVoiceSettingsFn({ data: { accessToken, voiceEnabled: next } });
      if (next) await loadManifest();
    } catch {
      setSettings((prev) => ({ ...prev, voiceEnabled: !next }));
    }
  }, [loadManifest, prime, settings.voiceEnabled]);

  /**
   * Parent → Kid View: play one message and report honestly what happened.
   * "blocked" means the browser refused sound (no touch yet on this tablet).
   */
  /**
   * Starts synchronously (no await before `play()`), so a call from inside a
   * tap handler keeps Safari's gesture permission.
   */
  const playParentUrl = useCallback(
    (input: string | readonly string[], opts?: { onEnd?: () => void; text?: string; kind?: "bear" | "audio" }): Promise<"played" | "blocked" | "failed"> => {
      const allowed = (): "allowed" | "muted" | "skipped" => {
        if (!mountedRef.current || suppressedRef.current) return "skipped";
        if (surface === "parent") return "skipped";
        return settingsRef.current.voiceEnabled ? "allowed" : "muted";
      };
      return enqueueElijaSpeech({
        owner: owner.current, kind: opts?.kind === "bear" ? "bear" : "parent_audio", allowed,
        event: { kind: opts?.kind === "bear" ? "parent_bear" : "parent_audio", source: "parent", trigger: "parent_message", text: opts?.text ?? null },
        play: (signal) => playElijaSpeech(signal, async () => input, {
          allowed,
          // Bear announcements light the Kid View spotlight like his own lines.
          onStart: () => { if (mountedRef.current && opts?.kind === "bear" && opts.text) setBearLine(opts.text); },
        }),
      }).then((result) => {
        if (mountedRef.current && opts?.kind === "bear" && opts.text) {
          const said = opts.text;
          setBearLine((cur) => (cur === said ? null : cur));
        }
        opts?.onEnd?.();
        return result === "played" || result === "blocked" ? result : "failed";
      });
    }, [surface],
  );

  /** The bear clip for a parent announcement, resolved ahead of any tap. */
  const resolveParentBear = useCallback((text: string) => resolveUrl(text, "bear"), [resolveUrl]);

  const playParentBear = useCallback(
    async (text: string): Promise<"played" | "blocked" | "failed" | "unavailable"> => {
      const url = await resolveUrl(text, "bear");
      if (!url) return "unavailable";
      return playParentUrl(url);
    },
    [playParentUrl, resolveUrl],
  );

  return useMemo(
    () => ({
      enabled: settings.voiceEnabled,
      ready,
      playback,
      bearLine,
      prime,
      announceDone,
      announceNow,
      announceDayDone,
      announceSoon,
      announceAutoLogQuestion,
      stopSpeaking,
      speakNightStill,
      speakTap,
      speakChildIntent,
      speakTalkPhrase,
      repeatLastTalk,
      ensureTalkPack,
      prewarmWishes,
      ensureLabels,
      toggleEnabled,
      playParentUrl,
      playParentBear,
      resolveParentBear,
    }),
    [
      announceDayDone,
      announceDone,
      announceNow,
      announceSoon,
      announceAutoLogQuestion,
      stopSpeaking,
      ensureLabels,
      ensureTalkPack,
      prewarmWishes,
      prime,
      repeatLastTalk,
      speakTalkPhrase,
      ready,
      playback,
      bearLine,
      settings.voiceEnabled,
      speakChildIntent,
      speakNightStill,
      speakTap,
      toggleEnabled,
      playParentUrl,
      playParentBear,
      resolveParentBear,
    ],
  );
}

