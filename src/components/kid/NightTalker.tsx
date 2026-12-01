/**
 * Night talker — a few big, calm tiles the child can always say at night.
 * Same speaking path as the day talker (voice queue, parent message), so the
 * parent's phone hears every night sentence. Never changes the plan.
 * Which sentences appear is decided by `nightTalkSlotKeys` (defaults plus the
 * family's "Nachts verfügbar" marks from the Talker management).
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { playControlTap, pulseElijaHaptics, setElijaSpeechVolumeCap, unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";
import { runTalkSpeak, talkSpeakingHoldMs, talkTileVisual } from "@elija-os/core/kid/talkPlayback";
import { NIGHT_TALK_WISHES, nightTalkSlotKeys } from "@elija-os/core/kid/nightMode";
import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import { talkDynamicSentence } from "@elija-os/core/talk/talkDynamic";
import { talkTileLabel } from "@elija-os/core/talk/talkStudio";
import { TALK_BOARD } from "@elija-os/core/talk/talkBoard";
import { Drawer, DrawerContent, DrawerTitle } from "./KidSheet";
import { KidTile } from "./KidTile";
import { Moon, X } from "lucide-react";
import { TalkHeaderBadge } from "./TalkHeaderBadge";
import { TALK_NAV_BUTTON } from "./talkDrawerStyle";
import { useNightActivityPictures, WISH_LABELS } from "./useNightPictures";
import { useLiveState } from "@/lib/live/liveStateContext";

const WISH_GLYPH: Record<(typeof NIGHT_TALK_WISHES)[number], string> = {
  book: "📖",
  tv: "📺",
  ipad: "📱",
  cuddle: "🧸",
  diaper: "🧷",
};

export function NightTalker({
  open,
  onOpenChange,
  onSpeakPhrase,
  onSpeakWish,
  onSpeakCustom,
  pictures,
  slotPrefs,
  wordings,
  foodTiles,
  playingNow = false,
  onProEnter,
  proActive = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSpeakPhrase: (id: string) => unknown;
  onSpeakWish: (label: string) => unknown;
  onSpeakCustom?: (slotKey: string, text: string) => unknown;
  pictures?: Record<string, { url: string }>;
  slotPrefs?: Record<string, { nightAvailable?: boolean | null; tileLabels?: Record<string, string> } | undefined>;
  wordings?: Record<string, string>;
  /** The family's food tiles, so food marked "Nachts verfügbar" can be said at night. */
  foodTiles?: ReadonlyArray<{ slotKey: string; label: string }>;
  /** True while the shared speaker is actually playing — spinner until then. */
  playingNow?: boolean;
  /** 2 s hold on the moon header starts Pro mode (adults only). */
  onProEnter?: () => void;
  proActive?: boolean;
}) {
  const { t, i18n } = useTranslation(["live"]);
  const locale = i18n.language?.startsWith("en") ? "en" : "de";
  const { wishes } = useNightActivityPictures();
  const { liveMatrixAssets } = useLiveState();
  const allPhrases = TALK_BOARD.flatMap((a) => a.phrases);
  const tiles = nightTalkSlotKeys(slotPrefs ?? {})
    .map((key) => {
      const phrase = allPhrases.find((p) => p.id === key);
      if (phrase) {
        return {
          key,
          label: wordings?.[key] || talkPhraseText(phrase.id, locale) || key,
          symbolKey: phrase.symbolKey as string | undefined,
          glyph: phrase.glyph,
          onTap: () => onSpeakPhrase(phrase.id),
        };
      }
      const food = foodTiles?.find((f) => f.slotKey === key);
      if (food) {
        // Always a full sentence: "Wasser trinken" → "Ich möchte Wasser trinken."
        const raw = (wordings?.[key] || food.label).trim();
        const spoken = /^(ich|i)\b/i.test(raw) ? raw : talkDynamicSentence("food", raw, locale);
        return { key, label: food.label, symbolKey: undefined, glyph: "🍽️", onTap: () => onSpeakCustom?.(key, spoken) };
      }
      if (key.startsWith("talk.wish.") && !key.startsWith("talk.wish.tag.")) {
        const m = (liveMatrixAssets ?? []).find((a) => `talk.wish.${a.conceptId}` === key);
        if (!m) return null;
        return { key, label: m.label, symbolKey: undefined, glyph: m.glyph || "⭐", imageUrl: m.asset?.signedUrl ?? (m as { fallbackSignedUrl?: string | null }).fallbackSignedUrl ?? null, onTap: () => onSpeakWish(m.label) };
      }
      const text = wordings?.[key] ?? "";
      if (!key.startsWith("talk.custom.") || !text) return null;
      return { key, label: text, symbolKey: undefined, glyph: "💬", onTap: () => onSpeakCustom?.(key, text) };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .map((tile) => ({ ...tile, label: talkTileLabel(slotPrefs?.[tile.key], locale, tile.label) }));
  // Night speech is capped at half volume, whatever the tablet slider says.
  useEffect(() => {
    if (!open) return;
    setElijaSpeechVolumeCap(0.5);
    return () => setElijaSpeechVolumeCap(1);
  }, [open]);
  /* Same tap contract as the day talker: instant click + vibration, spinner
     until sound, green ring while speaking, repeat taps on the same tile ignored. */
  const [tappedKey, setTappedKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const tappedRef = useRef<string | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (holdTimer.current) clearTimeout(holdTimer.current); }, []);
  const tap = async (key: string, run: () => unknown) => {
    if (tappedRef.current === key) return;
    unlockElijaMediaChannel();
    playControlTap();
    pulseElijaHaptics(12);
    tappedRef.current = key;
    setTappedKey(key);
    setFailedKey(null);
    if (holdTimer.current) clearTimeout(holdTimer.current);
    const started = Date.now();
    const outcome = await runTalkSpeak(() => run() as void | boolean | Promise<void | boolean>);
    if (tappedRef.current !== key) return;
    holdTimer.current = setTimeout(() => {
      if (tappedRef.current !== key) return;
      tappedRef.current = null;
      setTappedKey(null);
      if (outcome === "failed") setFailedKey(key);
    }, talkSpeakingHoldMs(Date.now() - started));
  };
  const stateOf = (key: string) => {
    const visual = talkTileVisual(tappedKey === key, playingNow);
    return { speaking: visual === "speaking", loading: visual === "loading", failed: failedKey === key };
  };
  // A built-in wish the family also marked as a night activity shows once.
  const norm = (v: string) => v.trim().toLowerCase();
  const tileLabels = new Set(tiles.map((x) => norm(x.label)));
  const builtInWishes = NIGHT_TALK_WISHES.filter((w) => !tileLabels.has(norm(t(`live:kidNight.wishTile.${w}`))) && !WISH_LABELS[w].some((l) => tileLabels.has(l)));
  const count = tiles.length + builtInWishes.length;
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="pointer-events-auto z-[260] bg-elija-void" overlayClassName="pointer-events-auto z-[255]">
        <div className="flex items-center gap-3 px-6 pt-2">
          <DrawerTitle className="sr-only">{t("live:kidNight.talkTitle")}</DrawerTitle>
          <TalkHeaderBadge
            label={t("live:kidNight.talkTitle")}
            icon={<Moon className="h-7 w-7 fill-current" strokeWidth={2.25} />}
            onProEnter={proActive ? undefined : onProEnter}
            proActive={proActive}
          />
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className={`${TALK_NAV_BUTTON} pointer-events-auto touch-manipulation`}
            aria-label={t("live:talk.close", { defaultValue: "Schließen" })}
          >
            <X className="h-9 w-9" strokeWidth={2.75} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [touch-action:pan-y]">
        <div className="grid grid-cols-3 gap-4 p-6 pb-12 sm:grid-cols-5">
          {tiles.map((tile) => (
            <KidTile
              key={tile.key}
              count={count}
              label={tile.label}
              symbolKey={tile.symbolKey}
              glyph={tile.glyph}
              imageUrl={pictures?.[tile.key]?.url ?? ("imageUrl" in tile ? (tile.imageUrl ?? null) : null)}
              pictureKnown
              className="brightness-90"
              variant="talker"
              {...stateOf(tile.key)}
              onClick={() => { void tap(tile.key, tile.onTap); }}
            />
          ))}
          {builtInWishes.map((w) => (
            <KidTile
              key={w}
              count={count}
              label={t(`live:kidNight.wishTile.${w}`)}
              glyph={WISH_GLYPH[w]}
              imageUrl={wishes[w] ?? null}
              pictureKnown
              className="brightness-90"
              variant="talker"
              {...stateOf(`night.wish.${w}`)}
              onClick={() => { void tap(`night.wish.${w}`, () => onSpeakWish(t(`live:kidNight.wish.${w}`))); }}
            />
          ))}
        </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
