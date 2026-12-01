/**
 * ParentTalkerAudio — the child's talker sentence as a live voice message on
 * the parent device. Fresh sentences play aloud; if the device blocks sound,
 * the sentence is a bit late, or the parent muted the talker here, a banner
 * with the child's photo offers it instead. Presentation only.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { markTalkerLogged, recordVoiceEvent, talkerAlreadyLogged } from "@/lib/voice/voiceEventLog";
import { shouldLogTalkerDecision } from "../../../packages/core/src/voice/voiceLogNoise";

const MOUNTED_AT = Date.now();
import { Check, Play, Volume2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import type { KidMessage } from "@elija-os/core/kid/childMessages";
import { PARENT_TALKER_OFFER_MS, decideParentTalkerPlayback } from "@elija-os/core/kid/parentTalkerPlayback";
import { isWithinQuietHours } from "@elija-os/core/talk/talkDelivery";
import { berlinMinutesOfDay } from "@elija-os/core/time/berlinNow";
import { localizeKidSentence } from "@elija-os/core/talk/localizeKidSentence";
import { ParentTalkBannerShell } from "@/components/kid/ParentTalkBannerShell";
import { unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";
import { useDemoMode } from "@/lib/demo/demoMode";
import { useLocalizedContent } from "@/lib/i18n/useLocalizedContent";
import {
  isTalkerHandled,
  kidViewOpenHere,
  markTalkerHandled,
  playTalkerSentence,
  talkerAudioUnlocked,
  useParentTalkerState,
  setParentTalkerMuted,
} from "@/lib/kid/parentTalkerPlayer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getKidMessageAudioFn } from "@/server/kidMessages.functions";

type Pending = { msg: KidMessage; held: boolean };

/** Short TTL cache so banner prefetch makes the subsequent tap instant while
 * still picking up newly recorded clips shortly afterwards. */
const urlCache = new Map<string, Promise<string | readonly string[] | null>>();
const URL_CACHE_TTL_MS = 30_000;

export function useTalkerAudioResolver() {
  const fetchUrl = useServerFn(getKidMessageAudioFn);
  return useCallback(
    (id: string) => () => {
      let hit = urlCache.get(id);
      if (!hit) {
        hit = (async () => {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) return null;
          const res = await fetchUrl({ data: { accessToken, messageId: id } });
          return res.urls && res.urls.length > 0 ? res.urls : res.url;
        })().catch(() => null);
        urlCache.set(id, hit);
        void hit.then((res) => {
          if (!res) {
            if (urlCache.get(id) === hit) urlCache.delete(id);
          } else {
            setTimeout(() => {
              if (urlCache.get(id) === hit) urlCache.delete(id);
            }, URL_CACHE_TTL_MS);
          }
        });
      }
      return hit;
    },
    [fetchUrl],
  );
}

export function ParentTalkerAudio({
  messages,
  childName,
  childPhotoUrl,
  quietStartMinute = null,
  quietEndMinute = null,
}: {
  messages: KidMessage[];
  childName: string;
  childPhotoUrl: string | null;
  quietStartMinute?: number | null;
  quietEndMinute?: number | null;
}) {
  const { t, i18n } = useTranslation(["live"]);
  const { tl } = useLocalizedContent();
  const isDemo = useDemoMode();
  const { muted } = useParentTalkerState();
  const resolver = useTalkerAudioResolver();
  const [pending, setPending] = useState<Pending[]>([]);
  const [tick, setTick] = useState(0);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000);
    const onVisible = () => setTick((n) => n + 1);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    const now = Date.now();
    const visible = document.visibilityState === "visible";
    const quietHours = isWithinQuietHours(berlinMinutesOfDay(), quietStartMinute, quietEndMinute);
    const additions: Pending[] = [];
    // Oldest first, so a burst plays in the order the child spoke.
    const ordered = [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const msg of ordered) {
      if (msg.sender !== "child" || seen.current.has(msg.id)) continue;
      const decision = decideParentTalkerPlayback({
        ageMs: now - Date.parse(msg.createdAt),
        hasVoice: msg.hasVoice,
        muted,
        quietHours,
        urgent: msg.urgency === "urgent",
        sameDeviceKidView: kidViewOpenHere(),
        demo: isDemo,
        alreadyHandled: isTalkerHandled(msg.id),
        audioUnlocked: talkerAudioUnlocked(),
        visible,
      });
      if (shouldLogTalkerDecision({ messageCreatedAtMs: Date.parse(msg.createdAt), mountedAtMs: MOUNTED_AT, chatOnly: decision === "chat_only", alreadyLogged: talkerAlreadyLogged(msg.id) })) {
      markTalkerLogged(msg.id);
      recordVoiceEvent({
        origin: "child",
        kind: "talker",
        source: "child",
        trigger: "parent_decision",
        text: msg.sentence ?? null,
        outcome: decision === "autoplay" ? "queued" : decision === "chat_only" ? (muted ? "muted" : "skipped") : "queued",
        reason: decision === "chat_only" ? (kidViewOpenHere() ? "kid view on this device speaks it" : muted ? "sound off" : "chat only (quiet hours, demo or handled)") : decision,
      });
      }
      if (decision === "chat_only") {
        // The Kid View on this device already spoke it: never replay it
        // when the Kid View closes.
        if (kidViewOpenHere()) {
          markTalkerHandled([msg.id]);
          seen.current.add(msg.id);
        }
        continue;
      }
      if (decision === "banner_tap" && !visible) continue; // re-evaluated on return
      seen.current.add(msg.id);
      if (decision === "autoplay") {
        markTalkerHandled([msg.id]);
        void playTalkerSentence(msg.id, resolver(msg.id), msg.sentence ?? null).then((ok) => {
          if (!ok) setPending((list) => [...list, { msg, held: false }]);
        });
      } else {
        void resolver(msg.id)(); // prefetch, so a tap starts the sound at once
        additions.push({ msg, held: decision === "banner_held" });
      }
    }
    // Drop banners that have grown older than the live window.
    setPending((list) => {
      const fresh = list.filter(
        (p) => now - Date.parse(p.msg.createdAt) <= PARENT_TALKER_OFFER_MS && !isTalkerHandled(p.msg.id),
      );
      if (!additions.length && fresh.length === list.length) return list;
      return [...fresh, ...additions];
    });
  }, [messages, muted, isDemo, resolver, tick, quietStartMinute, quietEndMinute]);

  if (!pending.length) return null;
  const first = pending[0]!;
  const sentence = localizeKidSentence(first.msg.sentence, i18n.language, (l) => tl(l) ?? l);
  const held = pending.some((p) => p.held);
  const ids = pending.map((p) => p.msg.id);

  const playAll = () => {
    unlockElijaMediaChannel();
    markTalkerHandled(ids);
    const list = pending;
    setPending([]);
    for (const p of list) void playTalkerSentence(p.msg.id, resolver(p.msg.id), p.msg.sentence ?? null);
  };
  const acknowledge = () => {
    markTalkerHandled(ids);
    setPending([]);
  };

  return (
    <ParentTalkBannerShell
      fromBear={false}
      avatarUrl={childPhotoUrl}
      title={pending.length > 1 ? t("live:parentTalker.many", { count: pending.length, name: childName }) : childName}
    >
      <span className="block">„{sentence}“</span>
      {held ? (
        <span className="mt-1 block text-sm font-semibold text-elija-void/70">{t("live:parentTalker.heldHint")}</span>
      ) : null}
      <span className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={playAll}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-elija-void px-4 text-sm font-semibold text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"
        >
          <Play className="h-4 w-4" fill="currentColor" aria-hidden />
          {t("live:parentTalker.play")}
        </button>
        <button
          type="button"
          onClick={acknowledge}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-elija-void/30 px-4 text-sm font-semibold text-elija-void focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"
        >
          <Check className="h-4 w-4" aria-hidden />
          {t("live:parentTalker.acknowledge")}
        </button>
        {muted ? (
          <button
            type="button"
            onClick={() => setParentTalkerMuted(false)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-elija-void underline underline-offset-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"
          >
            <Volume2 className="h-4 w-4" aria-hidden />
            {t("live:parentTalker.unmuteHere")}
          </button>
        ) : null}
      </span>
    </ParentTalkBannerShell>
  );
}
