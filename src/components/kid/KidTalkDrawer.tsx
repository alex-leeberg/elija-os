/**
 * KidTalkDrawer — the child's speaking surface ("the bear as interpreter").
 *
 * Non-negotiable rules, taken straight from AAC practice:
 *   - a place never moves: eight areas on fixed slots, phrases in fixed order,
 *   - two levels only (area → phrase), no folders, no search, no prediction,
 *   - every tap speaks IMMEDIATELY in the child's own voice — no sentence
 *     building, no send button, no consequence,
 *   - refusing and repairing are first-class, not an afterthought,
 *   - areas that are not filled yet stay visible but inert, so the places the
 *     child learns today are still the same places tomorrow.
 *
 * It shares ONE tile with the veto screen (`KidTile`): same picture size, same
 * word underneath, same tap feel. While a sentence is spoken the tapped tile is
 * framed green with a speaker sign and the others step back, so the child sees
 * which picture is talking before the screen closes.
 *
 * The wording lives in `@elija-os/core/talk/talkUtterance` — a closed kit, so
 * every line is produced once, cached and replayed offline for free.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Copy, Loader2, MessageCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { TalkHeaderBadge } from "./TalkHeaderBadge";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { ProEye, ProExitBadge, ProSilentHint, ProSortable } from "./TalkProTile";
import { cn } from "@/lib/utils";
import { moveKeyTo, visibleForMode } from "@elija-os/core/talk/talkProEdit";

import { Button } from "@/components/ui/button";
import { AsyncButton } from "@/components/ui/async-button";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { GuidedTalkPhraseCreator } from "@/components/admin/talk/GuidedTalkPhraseCreator";
import { talkTileLabel } from "@elija-os/core/talk/talkStudio";
import { layerClass } from "@elija-os/core/ui/layers";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { deleteTalkPhraseFn } from "@/server/talkPrefs.functions";
import { notifyTalkPrefsChanged } from "@/lib/talk/useTalkBoardPrefs";
import { Drawer, DrawerContent, DrawerTitle } from "./KidSheet";
import { KidTile } from "./KidTile";
import { playControlTap, pulseElijaHaptics, unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";
import { TalkSpeakingWave } from "./TalkSpeakingWave";
import { TALK_NAV_BUTTON } from "./talkDrawerStyle";
import { tileGapClass, tileGridClass, tileGridItemClass } from "@elija-os/core/kid/tileDensity";
import { runTalkSpeak, talkSpeakingHoldMs } from "@elija-os/core/kid/talkPlayback";
import {
  TALK_BOARD,
  type TalkArea,
  type TalkAreaId,
  type TalkPhrase,
  type TalkPhraseId,
} from "@elija-os/core/talk/talkBoard";
import { applySlotPrefs } from "@elija-os/core/talk/talkSlotPrefs";
import { talkAreaSlotKey } from "@elija-os/core/talk/talkSymbols";

/** One tile on a level — fixed sentence, family list entry or own sentence. */
type BoardTile = {
  slotKey: string;
  label: string;
  symbolKey: string;
  glyph: string;
  onTap: () => void;
};

import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import type { VoiceLocale } from "@elija-os/core/voice/utterance";
import { trackEvent } from "@/lib/analytics/track";
import { useLocalizedContent } from "@/lib/i18n/useLocalizedContent";

export type KidTalkDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Speak one fixed phrase and tell the parents. */
  onSpeak: (
    id: TalkPhraseId,
    options?: { notifyParents?: boolean },
  ) => void | boolean | Promise<void | boolean>;
  /** "Nochmal bitte." — repeat the last spoken line. */
  onRepeatLast: () => void | boolean;
  /** Curated pictures per place (family override → founder standard). */
  pictures?: Record<string, { url: string; altText: string }>;
  /** False while the picture lookup is still running (no glyph flicker). */
  picturesKnown?: boolean;
  /**
   * The family's own formulation per place. What the child reads must be what
   * the talker speaks, so the fixed sentence is only the fallback.
   */
  wordings?: Record<string, string>;
  /**
   * Food, people and topic are filled from the family's own lists. Order is
   * derived by the server, so a place stays where the child learned it.
   */
  dynamicTiles?: Partial<Record<"food" | "people" | "topic", DynamicTile[]>>;
  /** The list could not be loaded — say so calmly instead of showing nothing. */
  dynamicFailed?: boolean;
  /** Speak "Ich will <Etikett>." and tell the parents. */
  /** Area "Ich möchte …": open every activity by category — speaks only, never plans. */
  onOpenWish?: () => void;
  /** Renders the wish level inside THIS drawer (same sheet, no jump). */
  renderWish?: (nav: { back: () => void; close: () => void }) => import("react").ReactNode;
  onSpeakWish?: (input: {
    area: "food" | "people" | "topic";
    key: string;
    label: string;
  }) => void | boolean | Promise<void | boolean>;
  /**
   * Hidden / reordered places, already resolved for this family. Hiding never
   * deletes anything — the child simply does not see the tile right now.
   */
  slotPrefs?: Record<string, { isHidden: boolean; sortIndex: number | null; compactTiles?: boolean | null; tileLabels?: Record<string, string> }>;
  /** The family's own talker sentences, inside an existing area. */
  customTiles?: Array<{ slotKey: string; areaId: TalkAreaId }>;
  /** Speak one own sentence (same path as a fixed one, no free text). */
  onSpeakCustom?: (slotKey: string, text: string) => void | boolean | Promise<void | boolean>;
  /** Kid Pro mode: hide/show and drag, never edit texts. */
  proMode?: boolean;
  proSaving?: boolean;
  onProSetHidden?: (slotKey: string, hidden: boolean) => void;
  onProReorder?: (slotKeys: string[]) => void;
  onProAddPhrase?: (areaId: TalkAreaId, text: string) => void | Promise<void>;
  /** End Pro mode; the drawer stays open in the child's normal view. */
  onProExit?: () => void;
  /** Hold the header picture 2s: start Pro mode right here. */
  onProEnter?: () => void;
  /** Shared speaker is producing sound: tapped tile turns from spinner to green. */
  playingNow?: boolean;
};

export type DynamicTile = { key: string; label: string; slotKey: string };


export default function KidTalkDrawer({
  open,
  onOpenChange,
  onSpeak,
  onRepeatLast,
  pictures,
  picturesKnown = true,
  wordings,
  dynamicTiles,
  dynamicFailed,
  onSpeakWish,
  onOpenWish,
  renderWish,
  slotPrefs,
  customTiles,
  onSpeakCustom,
  proMode = false,
  proSaving = false,
  onProSetHidden,
  onProReorder,
  onProAddPhrase,
  onProExit,
  onProEnter,
  playingNow,
}: KidTalkDrawerProps) {
  const [proHint, setProHint] = useState<{ key: string; label: string; imageUrl: string | null } | null>(null);
  useEffect(() => {
    if (!proHint) return;
    const id = setTimeout(() => setProHint(null), 4500);
    return () => clearTimeout(id);
  }, [proHint]);
  useEffect(() => {
    if (!proMode || !open) setProHint(null);
  }, [proMode, open]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [editMenu, setEditMenu] = useState<BoardTile | null>(null);
  const [studio, setStudio] = useState<{ slotKey?: string; areaId: TalkAreaId; text?: string; duplicate?: boolean } | null>(null);

  const { t, i18n } = useTranslation(["live", "symbols", "common"]);
  const { tc } = useLocalizedContent();
  const locale: VoiceLocale = i18n.language?.startsWith("en") ? "en" : "de";
  const [areaId, setAreaId] = useState<TalkAreaId | null>(null);
  const [wishOpen, setWishOpen] = useState(false);
  /** The place that is speaking right now — the only visual state here. */
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  /** The place whose sentence did not come out, so the child may tap again. */
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const area: TalkArea | null = TALK_BOARD.find((entry) => entry.id === areaId) ?? null;

  /* Always start at the top: the kid view closes this screen from the outside
     too, so the reset hangs on `open`, not only on the drawer's handler. */
  useEffect(() => {
    if (open) return;
    setAreaId(null);
    setWishOpen(false);
    setSpeakingKey(null);
    setFailedKey(null);
  }, [open]);


  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const reducedMotion =
    typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

  /**
   * Speak and show it — and then STAY. The child came here to talk, so one
   * sentence must not end the conversation: the board keeps standing until the
   * child closes it, and the next picture can be tapped straight away.
   *
   * The call runs against a hard time limit: if the voice never answers, the
   * board unlocks anyway and the tile shows that the sentence did not come out,
   * instead of freezing.
   */
  async function speakAndShow(key: string, run: () => void | boolean | Promise<void | boolean>) {
    unlockElijaMediaChannel();
    playControlTap();
    pulseElijaHaptics(12);
    setSpeakingKey(key);
    setFailedKey(null);
    const started = Date.now();
    const outcome = await runTalkSpeak(run);
    const hold = talkSpeakingHoldMs(Date.now() - started, reducedMotion);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setSpeakingKey(null);
      // A sentence without sound must be visible, so the child taps again.
      if (outcome === "failed") setFailedKey(key);
    }, hold);
  }


  const areaLabel = (id: TalkAreaId) =>
    t(`live:talk.area.${id}`, { defaultValue: TALK_AREA_FALLBACK[id] });

  function tapPhrase(phrase: TalkPhrase) {
    trackEvent("kid_talk_phrase_spoken", { phrase: phrase.id, area: phrase.area });
    if (phrase.action === "repeatLast") {
      void speakAndShow(phrase.id, () => onRepeatLast());
      return;
    }
    if (phrase.action === "louder") {
      void speakAndShow(phrase.id, () => onSpeak(phrase.id, { notifyParents: false }));
      return;
    }
    void speakAndShow(phrase.id, () => onSpeak(phrase.id));
  }

  const dynamicList =
    area && area.kind === "dynamic"
      ? (dynamicTiles?.[area.id as "food" | "people" | "topic"] ?? [])
      : null;

  /* One tile model for fixed sentences, family lists and own sentences, so the
     family's hide/order wish applies to all of them the same way. */
  const areaTiles: BoardTile[] | null = area
    ? applySlotPrefs(
        [
          ...(dynamicList
            ? dynamicList.map((tile) => ({
                slotKey: tile.slotKey,
                label: tc("talk_phrase", tile.slotKey, wordings?.[tile.slotKey] ?? tile.label),
                symbolKey: area.symbolKey,
                glyph: area.glyph,
                onTap: () => {
                  trackEvent("kid_talk_phrase_spoken", { phrase: tile.slotKey, area: area.id });
                  void speakAndShow(tile.slotKey, () =>
                    onSpeakWish?.({
                      area: area.id as "food" | "people" | "topic",
                      key: tile.key,
                      label: wordings?.[tile.slotKey] ?? tile.label,
                    }),
                  );
                },
              }))
            : area.phrases.map((phrase) => ({
                slotKey: phrase.id as string,
                label: wordings?.[phrase.id]
                  ? tc("talk_phrase", phrase.id, wordings[phrase.id])
                  : (talkPhraseText(phrase.id, locale) ?? ""),
                symbolKey: phrase.symbolKey,
                glyph: phrase.glyph,
                onTap: () => tapPhrase(phrase),
              }))),
          // An own sentence only exists through its wording — no wording, no tile.
          ...(customTiles ?? [])
            .filter((tile) => tile.areaId === area.id && (wordings?.[tile.slotKey] ?? "") !== "")
            .map((tile) => ({
              slotKey: tile.slotKey,
              label: tc("talk_phrase", tile.slotKey, wordings?.[tile.slotKey] ?? ""),
              symbolKey: area.symbolKey,
              glyph: area.glyph,
              onTap: () => {
                trackEvent("kid_talk_phrase_spoken", { phrase: tile.slotKey, area: area.id });
                void speakAndShow(tile.slotKey, () =>
                  onSpeakCustom?.(tile.slotKey, wordings?.[tile.slotKey] ?? ""),
                );
              },
            })),
        ],
        new Map(
          Object.entries(slotPrefs ?? {}).map(([key, pref]) => [
            key,
            proMode ? { ...pref, isHidden: false } : pref,
          ]),
        ),
        (tile) => tile.slotKey,
      ).map((tile) => ({ ...tile, label: talkTileLabel(slotPrefs?.[tile.slotKey], locale, tile.label) }))
    : null;

  const isHidden = (key: string) => slotPrefs?.[key]?.isHidden === true;
  const boardAreas = visibleForMode(
    TALK_BOARD.filter((entry) => entry.kind !== "choice" || Boolean(onOpenWish) || Boolean(renderWish)),
    slotPrefs ?? {},
    (entry) => talkAreaSlotKey(entry.id),
    proMode,
  );
  const canAdd = proMode && area !== null;
  void onProAddPhrase;
  const count = (areaTiles ? areaTiles.length : boardAreas.length) + (canAdd ? 1 : 0);
  const onDragEnd = (event: DragEndEvent) => {
    if (!areaTiles || !event.over || event.active.id === event.over.id) return;
    const keys = areaTiles.map((tile) => tile.slotKey);
    onProReorder?.(moveKeyTo(keys, String(event.active.id), String(event.over.id)));
  };
  const eyeLabel = (hidden: boolean) =>
    hidden
      ? t("live:talk.pro.show", { defaultValue: "Einblenden" })
      : t("live:talk.pro.hide", { defaultValue: "Ausblenden" });
  /* Parents may switch ONE category to small tiles (e.g. food); default stays 2/4. */
  const compact = Boolean(area && slotPrefs?.[talkAreaSlotKey(area.id)]?.compactTiles === true);
  const gridClass = `grid ${tileGridClass(count, compact)} ${tileGapClass(count, compact)}`;
  /* While one sentence is speaking, NO tile reacts — not even the tapped one,
     so a second tap can never start the same sentence twice. */
  const tileState = (key: string) => ({
    // Without playback info (older hosts) the tile shows speaking at once.
    speaking: speakingKey === key && playingNow !== false,
    loading: speakingKey === key && playingNow === false,
    dimmed: Boolean(speakingKey) && speakingKey !== key,
    busy: Boolean(speakingKey),
    failed: failedKey === key,
  });



  return (
    <>
    <Drawer
      open={open}
      shouldScaleBackground={false}
      onOpenChange={(next) => {
        if (!next) {
          setAreaId(null);
          setSpeakingKey(null);
        }
        onOpenChange(next);
      }}
    >
      <DrawerContent
        overlayClassName="z-[130]"
        className={cn(
          "z-[131] max-h-[88dvh] border-elija-line bg-elija-void text-elija-foreground",
          proMode && "border-4 border-elija-adult",
        )}
      >
        {wishOpen && renderWish ? (
          <>
            {(proMode || customTiles?.some((tile) => tile.areaId === "wish")) ? <Button variant="secondary" className="mx-5 min-h-11 shrink-0" onClick={() => { setWishOpen(false); setAreaId("wish"); }}>{t("symbols:talkStudio.ownSentences")}</Button> : null}
            {renderWish({ back: () => setWishOpen(false), close: () => onOpenChange(false) })}
          </>
        ) : (
        <>
        <div className="flex items-center gap-3 px-5 pt-2">
          <TalkHeaderBadge
            label={area ? areaLabel(area.id) : t("live:talk.title", { defaultValue: "Was möchtest du sagen?" })}
            imageUrl={area ? pictures?.[talkAreaSlotKey(area.id)]?.url ?? null : null}
            icon={<MessageCircle className="h-8 w-8" strokeWidth={2} fill="currentColor" aria-hidden />}
            onBack={area ? () => setAreaId(null) : undefined}
            onProEnter={proMode ? undefined : onProEnter}
            proActive={proMode}
          />
          {proMode ? <ProExitBadge onExit={onProExit} /> : null}
          <DrawerTitle className="sr-only">
            {area
              ? areaLabel(area.id)
              : t("live:talk.title", { defaultValue: "Was möchtest du sagen?" })}
          </DrawerTitle>
          <span className="min-w-0 flex-1" />
          {proMode && proSaving ? (
            <Loader2
              className="h-5 w-5 animate-spin text-elija-adult"
              aria-label={t("live:talk.pro.saving", { defaultValue: "Wird gespeichert" })}
            />
          ) : null}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className={TALK_NAV_BUTTON}
            aria-label={t("live:talk.close", { defaultValue: "Schließen" })}
          >
            <X className="h-9 w-9" strokeWidth={2.75} />
          </button>
        </div>

        <TalkSpeakingWave
          active={Boolean(speakingKey)}
          label={t("live:talk.speaking", { defaultValue: "Wird gesprochen" })}
          className="pt-3"
        />

        <div className="overflow-y-auto px-5 pb-10 pt-4">
          <div className={gridClass}>
            {areaTiles
              ? proMode
                ? (
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                      <SortableContext items={areaTiles.map((tile) => tile.slotKey)} strategy={rectSortingStrategy}>
                        {areaTiles.map((tile, index) => (
                          <ProSortable key={tile.slotKey} id={tile.slotKey} className={tileGridItemClass(count, index, compact)}>
                            <ProEye
                              hidden={isHidden(tile.slotKey)}
                              label={eyeLabel(isHidden(tile.slotKey))}
                              onToggle={() => onProSetHidden?.(tile.slotKey, !isHidden(tile.slotKey))}
                            >
                              <KidTile
                                count={count}
                    compact={compact}
                                label={tile.label}
                                symbolKey={tile.symbolKey}
                                glyph={tile.glyph}
                                imageUrl={pictures?.[tile.slotKey]?.url ?? null}
                                pictureKnown={picturesKnown}
                                variant="talker"
                                onClick={() => setEditMenu(tile)}
                              />
                            </ProEye>
                          </ProSortable>
                        ))}
                      </SortableContext>
                    </DndContext>
                  )
                : areaTiles.map((tile, index) => (
                  <KidTile
                    key={tile.slotKey}
                    count={count}
                    compact={compact}
                    label={tile.label}
                    symbolKey={tile.symbolKey}
                    glyph={tile.glyph}
                    imageUrl={pictures?.[tile.slotKey]?.url ?? null}
                    pictureKnown={picturesKnown}
                    {...tileState(tile.slotKey)}
                    variant="talker"
                    className={tileGridItemClass(count, index, compact)}
                    onClick={tile.onTap}
                  />
                ))

              : boardAreas.map((entry, index) => (
                  <ProEye
                    key={entry.id}
                    enabled={proMode}
                    hidden={isHidden(talkAreaSlotKey(entry.id))}
                    label={eyeLabel(isHidden(talkAreaSlotKey(entry.id)))}
                    onToggle={() => onProSetHidden?.(talkAreaSlotKey(entry.id), !isHidden(talkAreaSlotKey(entry.id)))}
                    className={tileGridItemClass(count, index, compact)}
                  >
                  <KidTile
                    key={entry.id}
                    count={count}
                    compact={compact}
                    label={areaLabel(entry.id)}
                    symbolKey={entry.symbolKey}
                    glyph={entry.glyph}
                    imageUrl={pictures?.[talkAreaSlotKey(entry.id)]?.url ?? null}
                    pictureKnown={picturesKnown}
                    locked={entry.kind === "locked"}
                    className={tileGridItemClass(count, index, compact)}
                    onClick={() => {
                      trackEvent("kid_talk_area_opened", { area: entry.id });
                      if (entry.kind === "choice") {
                        onOpenWish?.();
                        if (renderWish) setWishOpen(true);
                        return;
                      }
                      setAreaId(entry.id);
                    }}
                  />
                  </ProEye>
                ))}
            {canAdd ? (
              <button
                type="button"
                onClick={() => { if (area) setStudio({ areaId: area.id }); }}
                className="flex h-full min-h-11 w-full flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-elija-adult bg-elija-adult/10 text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult"
              >
                <Plus className="h-10 w-10 text-elija-adult" strokeWidth={2.5} aria-hidden />
                <span className="text-lg font-semibold text-elija-foreground">
                  {t("live:talk.pro.add", { defaultValue: "Neuer Satz" })}
                </span>
              </button>
            ) : null}
          </div>
          {dynamicList && dynamicList.length === 0 && !proMode ? (
            <p className="px-1 pt-6 text-lg leading-relaxed text-elija-foreground/80">
              {dynamicFailed
                ? t("live:talk.areaUnavailable", {
                    defaultValue: "Das lädt gerade nicht. Versuch es später nochmal.",
                  })
                : t("live:talk.emptyArea", {
                    defaultValue: "Hier ist noch nichts. Deine Eltern füllen diesen Platz.",
                  })}
            </p>
          ) : null}
        </div>
        {proMode && proHint ? (
          <div key={proHint.key} className="pointer-events-none absolute inset-x-4 bottom-6 z-[5] animate-in fade-in slide-in-from-bottom-2">
            <ProSilentHint label={proHint.label} imageUrl={proHint.imageUrl} onExit={onProExit} />
          </div>
        ) : null}
        </>
        )}
      </DrawerContent>
    </Drawer>
    <LightDrawerShell open={Boolean(editMenu)} onOpenChange={(next) => { if (!next) setEditMenu(null); }} title={editMenu?.label ?? t("symbols:talkStudio.edit")} icon={MessageCircle} contentClassName={layerClass("talkStudioPicker", "content")} overlayClassName={layerClass("talkStudioPicker", "overlay")}>
      <Button variant="secondary" className="min-h-14 w-full justify-start" onClick={() => { if (!editMenu || !area) return; setStudio({ slotKey: editMenu.slotKey, areaId: area.id, text: wordings?.[editMenu.slotKey] ?? editMenu.label }); setEditMenu(null); }}><Pencil className="mr-3 h-5 w-5" />{t("symbols:talkStudio.edit")}</Button>
      <Button variant="secondary" className="min-h-14 w-full justify-start" onClick={() => { if (!editMenu || !area) return; setStudio({ slotKey: editMenu.slotKey, areaId: area.id, text: wordings?.[editMenu.slotKey] ?? editMenu.label, duplicate: true }); setEditMenu(null); }}><Copy className="mr-3 h-5 w-5" />{t("symbols:talkStudio.duplicateShort")}</Button>
      {editMenu?.slotKey.startsWith("talk.custom.") ? <AsyncButton variant="ghost" className="min-h-14 w-full justify-start" onClick={async () => { const accessToken = await getFreshAccessToken(); if (!accessToken || !editMenu) return; await deleteTalkPhraseFn({ data: { accessToken, phraseKey: editMenu.slotKey.slice(12), scope: "family" } }); notifyTalkPrefsChanged(); window.dispatchEvent(new Event("elija:talk-studio-changed")); setEditMenu(null); }}><Trash2 className="mr-3 h-5 w-5" />{t("common:delete")}</AsyncButton> : null}
    </LightDrawerShell>
    {studio ? <GuidedTalkPhraseCreator key={`${studio.slotKey ?? "new"}:${studio.duplicate ?? false}`} open initialSlotKey={studio.slotKey ?? null} initialArea={studio.areaId} fallbackText={studio.text ?? ""} initialDuplicate={studio.duplicate ?? false} onClose={() => setStudio(null)} onDone={() => { setStudio(null); setEditMenu(null); }} /> : null}
    </>
  );
}

/** German fallbacks so the surface never shows a raw key. */
const TALK_AREA_FALLBACK: Record<TalkAreaId, string> = {
  feeling: "Mir geht es …",
  body: "Mein Körper",
  food: "Ich möchte essen",
  wish: "Ich möchte …",
  people: "Menschen",
  topic: "Mein Thema",
  wrong: "Etwas stimmt nicht",
  repair: "Nochmal / anders",
};

