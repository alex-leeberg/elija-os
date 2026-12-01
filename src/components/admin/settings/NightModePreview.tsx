/** Fullscreen, read-only preview of a Kid View night screen. Never saves. */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getTalkDynamicTilesFn } from "@/server/talkDynamic.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { NightModeScene } from "@/components/kid/NightModeScene";
import { NightTalker } from "@/components/kid/NightTalker";
import { previewElijaDeviceVoice, unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";
import { useElijaVoice } from "@/lib/voice/useElijaVoice";
import { buildSentence } from "@elija-os/core/voice/utterance";
import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import { useNightActivityPictures, useTalkPicturesOnce } from "@/components/kid/useNightPictures";
import { useTalkBoardPrefs } from "@/lib/talk/useTalkBoardPrefs";
import { LightCloseButton } from "@/components/ui/light-close-button";

export function NightModePreview({
  type,
  onClose,
}: {
  type: "amber-lava" | "sand-pendulum";
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation(["settings", "live"]);
  const [talkOpen, setTalkOpen] = useState(false);
  const { bedtime } = useNightActivityPictures();
  const talkPictures = useTalkPicturesOnce(true);
  const talkBoard = useTalkBoardPrefs();
  const fetchDynamic = useServerFn(getTalkDynamicTilesFn);
  const [foodTiles, setFoodTiles] = useState<Array<{ slotKey: string; label: string }>>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      try {
        const result = (await fetchDynamic({ data: { accessToken } })) as { food?: Array<{ slotKey: string; label: string }> };
        if (!cancelled) setFoodTiles(result?.food ?? []);
      } catch {
        /* preview without food tiles */
      }
    })();
    return () => { cancelled = true; };
  }, [fetchDynamic]);
  const locale = i18n.language?.startsWith("en") ? "en" : "de";
  // Same voice path as the real night talker, but never a parent message.
  const voice = useElijaVoice();
  const say = (text: string | null | undefined) => {
    if (text) void previewElijaDeviceVoice(text, locale);
  };
  const sayPhrase = async (id: string, text?: string) => {
    unlockElijaMediaChannel();
    const spoken = await voice.speakTalkPhrase(id as never, { overrideText: text, notifyParents: false });
    if (!spoken) say(text ?? talkPhraseText(id as never, locale));
  };
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("settings:nightMode.previewTitle")}
      className="pointer-events-auto fixed inset-0 z-[200]"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <NightModeScene
        type={type}
        preview
        card={bedtime ?? { label: t("settings:nightMode.previewCard"), imageUrl: null }}
        onTalk={() => setTalkOpen(true)}
        talkLabel={t("settings:nightMode.previewTalk")}
        onCardTap={() => say(buildSentence("nightStill", null, locale))}
      />
      <NightTalker
        open={talkOpen}
        onOpenChange={setTalkOpen}
        onSpeakPhrase={(id) => sayPhrase(id)}
        playingNow={voice.playback.phase === "playing"}
        onSpeakWish={(label) => { unlockElijaMediaChannel(); say(label); }}
        onSpeakCustom={(key, text) => sayPhrase(key, text)}
        pictures={talkPictures}
        slotPrefs={talkBoard.slotPrefs}
        foodTiles={foodTiles}
      />
      <div
        className="absolute left-1/2 z-30 -translate-x-1/2 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-slate-800"
        style={{ top: "calc(1rem + env(safe-area-inset-top))" }}
      >
        {t("settings:nightMode.previewOnly")}
      </div>
      <div className="absolute right-4 z-30" style={{ top: "calc(1rem + env(safe-area-inset-top))" }}>
        <LightCloseButton label={t("settings:nightMode.previewClose")} onClick={onClose} autoFocus />
      </div>
    </div>,
    document.body,
  );
}
