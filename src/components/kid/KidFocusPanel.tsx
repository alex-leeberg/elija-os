/**
 * KidFocusPanel — the sentence grid of Focus Mode (see core `focusMode.ts`).
 * Same KidTile as the talker; tapping speaks through the one talker path
 * (`onSpeak` → speakTalkPhrase), so the parent chat gets it and the plan never
 * changes. In Pro mode: + tile, handle-only drag, remove — like the queue.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Plus, Search, X } from "lucide-react";
import { DndContext, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy } from "@dnd-kit/sortable";

import { TALK_BOARD } from "@elija-os/core/talk/talkBoard";
import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import { talkDynamicSentence } from "@elija-os/core/talk/talkDynamic";
import {
  FOCUS_ANCHOR_DONE, FOCUS_ANCHOR_HELP, FOCUS_PHRASES, focusPhraseText, focusWishConcept, focusWishKey, reorderFocusKeys,
} from "@elija-os/core/kid/focusMode";
import { KidTile } from "./KidTile";
import { TalkSpeakingWave } from "./TalkSpeakingWave";
import { runTalkSpeak, talkSpeakingHoldMs, talkTileVisual } from "@elija-os/core/kid/talkPlayback";
import { playControlTap, pulseElijaHaptics, unlockElijaMediaChannel } from "@/lib/audio/elijaAudio";
import { ProSortable } from "./TalkProTile";
import { Drawer, DrawerContent, DrawerTitle } from "./KidSheet";
import { TALK_NAV_BUTTON } from "./talkDrawerStyle";
import { cn } from "@/lib/utils";

export type FocusTile = {
  key: string; label: string; spoken: string; symbolKey?: string; glyph: string;
  /** "wish" = an "Ich möchte …" activity: speaks the wish and reaches the parent chat like the talker. */
  kind?: "phrase" | "wish"; imageUrl?: string | null;
};

type Sources = {
  locale: "de" | "en";
  wordings?: Record<string, string>;
  foodTiles?: ReadonlyArray<{ slotKey: string; label: string }>;
  customKeys?: readonly string[];
  /** Activities the talker offers as wishes (conceptKey → label/picture). */
  wishes?: ReadonlyArray<{ conceptKey: string; label: string; glyph?: string; imageUrl?: string | null }>;
};

export function resolveFocusTile(key: string, s: Sources): FocusTile | null {
  const wishConcept = focusWishConcept(key);
  if (wishConcept) {
    const wish = s.wishes?.find((x) => x.conceptKey === wishConcept);
    if (!wish) return null; // not in this family's activities → no tile
    return { key, label: wish.label, spoken: wish.label, glyph: wish.glyph || "🧩", kind: "wish", imageUrl: wish.imageUrl ?? null };
  }
  const focus = focusPhraseText(key, s.locale);
  if (focus) {
    const text = s.wordings?.[key] || focus;
    return { key, label: text, spoken: text, glyph: FOCUS_PHRASES[key]!.glyph };
  }
  const phrase = TALK_BOARD.flatMap((a) => a.phrases).find((p) => p.id === key);
  if (phrase) {
    const text = s.wordings?.[key] || talkPhraseText(phrase.id, s.locale) || key;
    return { key, label: text, spoken: text, symbolKey: phrase.symbolKey, glyph: phrase.glyph };
  }
  const food = s.foodTiles?.find((f) => f.slotKey === key);
  if (food) return { key, label: food.label, spoken: ((w) => (w && /^(ich|i)\b/i.test(w) ? w : talkDynamicSentence("food", w || food.label, s.locale)))(s.wordings?.[key]?.trim()), glyph: "🍽️" };
  const text = s.wordings?.[key];
  if (key.startsWith("talk.custom.") && text) return { key, label: text, spoken: text, glyph: "💬" };
  return null;
}

type Group = { id: string; keys: string[] };

function pickerGroups(s: Sources): Group[] {
  const groups: Group[] = [
    { id: "wish", keys: (s.wishes ?? []).map((x) => focusWishKey(x.conceptKey)) },
    { id: "focus", keys: Object.keys(FOCUS_PHRASES).filter((k) => k !== FOCUS_ANCHOR_DONE) },
    ...TALK_BOARD.filter((a) => a.phrases.length > 0).map((a) => ({
      id: a.id, keys: a.phrases.map((p) => p.id as string).filter((k) => k !== FOCUS_ANCHOR_HELP && k !== "people.wantParent"),
    })),
    { id: "food", keys: (s.foodTiles ?? []).map((f) => f.slotKey) },
    { id: "custom", keys: [...(s.customKeys ?? [])] },
  ];
  return groups.filter((g) => g.keys.length > 0);
}

export function KidFocusPanel({
  keys,
  sources,
  pictures,
  adultMode,
  onSpeak,
  onAdd,
  onRemove,
  onReorder,
  playingNow = false,
  onEdit,
}: {
  /** Pro: opens the existing talker sentence drawer for this tile (pen button). */
  onEdit?: (tile: FocusTile) => void;
  /** The shared speaker is producing sound right now (spinner → green wave). */
  playingNow?: boolean;
  keys: readonly string[];
  sources: Sources;
  pictures?: Record<string, { url: string }>;
  adultMode: boolean;
  onSpeak: (tile: FocusTile) => unknown;
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
  onReorder: (rows: ReturnType<typeof reorderFocusKeys>) => void;
}) {
  const { t } = useTranslation(["live"]);
  const [pickerOpen, setPickerOpen] = useState(false);
  /** The tile the child tapped: spinner until sound starts, then green + wave. */
  const [tappedKey, setTappedKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const tappedRef = useRef<string | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (holdTimer.current) clearTimeout(holdTimer.current); }, []);

  const speak = async (x: FocusTile) => {
    // Same tile again while it loads/speaks: ignored, the sentence finishes once.
    if (tappedRef.current === x.key) return;
    unlockElijaMediaChannel();
    playControlTap();
    pulseElijaHaptics(12);
    tappedRef.current = x.key;
    setTappedKey(x.key);
    setFailedKey(null);
    if (holdTimer.current) clearTimeout(holdTimer.current);
    const started = Date.now();
    const outcome = await runTalkSpeak(() => onSpeak(x) as void | boolean | Promise<void | boolean>);
    if (tappedRef.current !== x.key) return; // another tile took over
    holdTimer.current = setTimeout(() => {
      if (tappedRef.current !== x.key) return;
      tappedRef.current = null;
      setTappedKey(null);
      if (outcome === "failed") setFailedKey(x.key);
    }, talkSpeakingHoldMs(Date.now() - started));
  };
  const tiles = useMemo(() => keys.map((k) => resolveFocusTile(k, sources)).filter((x): x is FocusTile => !!x), [keys, sources]);
  const editable = tiles.filter((x) => x.key !== FOCUS_ANCHOR_DONE && x.key !== FOCUS_ANCHOR_HELP);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }));
  const count = Math.max(tiles.length + (adultMode ? 1 : 0), 4);

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = editable.map((x) => x.key);
    const from = ids.indexOf(String(e.active.id));
    const to = ids.indexOf(String(e.over.id));
    if (from < 0 || to < 0) return;
    onReorder(reorderFocusKeys(ids, from, to));
  };

  const tile = (x: FocusTile) => {
    const visual = talkTileVisual(tappedKey === x.key, playingNow);
    return (
    <KidTile
      key={x.key}
      count={count}
      label={x.label}
      symbolKey={x.symbolKey}
      glyph={x.glyph}
      imageUrl={pictures?.[x.key]?.url ?? x.imageUrl ?? null}
      pictureKnown
      variant="talker"
      speaking={visual === "speaking"}
      loading={visual === "loading"}
      failed={failedKey === x.key}
      className={tappedKey && tappedKey !== x.key ? "opacity-60 transition-opacity" : "transition-opacity"}
      onClick={() => { if (!adultMode) void speak(x); }}
    />
    );
  };

  const anchors = (k: string) => tiles.filter((x) => x.key === k).map(tile);

  return (
    <div data-kid-focus-panel className="w-full">
      <TalkSpeakingWave
        active={Boolean(tappedKey) && playingNow}
        label={t("live:talk.speaking", { defaultValue: "Wird gesprochen" })}
        className="mb-2"
      />
      <div className="flex flex-wrap justify-center gap-3 md:gap-4 [&>*]:w-[calc(50%-0.375rem)] md:[&>*]:w-[calc(25%-0.75rem)]">
        {adultMode ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={editable.map((x) => x.key)} strategy={rectSortingStrategy}>
              {editable.map((x) => (
                <ProSortable key={x.key} id={x.key} handleClassName="top-[3.25rem]">
                  {tile(x)}
                  {onEdit && x.kind !== "wish" ? (
                    <button
                      type="button"
                      onClick={() => onEdit(x)}
                      aria-label={`${t("live:focus.edit")}: ${x.label}`}
                      className="absolute left-1 top-[6.5rem] z-[3] flex h-11 w-11 items-center justify-center rounded-full border-2 border-elija-adult bg-elija-void text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult"
                    >
                      <Pencil className="h-5 w-5" aria-hidden />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onRemove(x.key)}
                    aria-label={`${t("live:focus.remove")}: ${x.label}`}
                    className="absolute right-1 top-1 z-[3] flex h-11 w-11 items-center justify-center rounded-full border-2 border-elija-adult bg-elija-void text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult"
                  >
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </ProSortable>
              ))}
            </SortableContext>
          </DndContext>
        ) : editable.map(tile)}
        {anchors(FOCUS_ANCHOR_DONE)}
        {anchors(FOCUS_ANCHOR_HELP)}
        {adultMode ? (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label={t("live:focus.add")}
            className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-3xl rounded-bl-md border-2 border-dashed border-elija-adult text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult"
          >
            <Plus className="h-10 w-10" aria-hidden />
            <span className="text-base font-semibold text-elija-foreground">{t("live:focus.add")}</span>
          </button>
        ) : null}
      </div>
      {adultMode ? (
        <FocusPhrasePicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          sources={sources}
          pictures={pictures}
          taken={new Set(keys)}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      ) : null}
    </div>
  );
}

function FocusPhrasePicker({
  open, onOpenChange, sources, pictures, taken, onAdd, onRemove,
}: {
  onRemove: (key: string) => void;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sources: Sources;
  pictures?: Record<string, { url: string }>;
  taken: Set<string>;
  onAdd: (key: string) => void;
}) {
  const { t } = useTranslation(["live"]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const groups = useMemo(() => pickerGroups(sources), [sources]);
  const q = query.trim().toLowerCase();
  const list = groups
    .filter((g) => !group || g.id === group)
    .flatMap((g) => g.keys)
    .map((k) => resolveFocusTile(k, sources))
    .filter((x): x is FocusTile => !!x)
    .filter((x) => !q || x.label.toLowerCase().includes(q));
  /* Tap toggles one sentence: green tick + haptic tap = visibly added. No
     whole-group add — a chip only filters (a "+" on chips once added dozens). */
  const toggle = (key: string) => {
    playControlTap();
    pulseElijaHaptics(taken.has(key) ? 8 : 18);
    if (taken.has(key)) onRemove(key); else onAdd(key);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="pointer-events-auto z-[260] bg-elija-void" overlayClassName="pointer-events-auto z-[255]">
        <div className="flex items-center gap-3 px-6 pt-2">
          <DrawerTitle className="min-w-0 flex-1 text-xl font-semibold text-elija-foreground">{t("live:focus.pickerTitle")}</DrawerTitle>
          <button type="button" onClick={() => onOpenChange(false)} className={TALK_NAV_BUTTON} aria-label={t("live:talk.close", { defaultValue: "Schließen" })}>
            <X className="h-9 w-9" strokeWidth={2.75} />
          </button>
        </div>
        <div className="px-6 pt-4">
          <label className="flex min-h-12 items-center gap-2 rounded-full border border-elija-line bg-elija-panel px-4">
            <Search className="h-5 w-5 text-elija-foreground/70" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("live:focus.search")}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-base text-elija-foreground outline-none placeholder:text-elija-foreground/50"
            />
          </label>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <button type="button" onClick={() => setGroup(null)} className={cn("min-h-11 shrink-0 rounded-full border px-4 text-base text-elija-foreground", !group ? "border-elija-adult bg-elija-adult/20" : "border-elija-line")}>
              {t("live:focus.groups.all")}
            </button>
            {groups.map((g) => (
              <button key={g.id} type="button" onClick={() => setGroup(g.id)} className={cn("min-h-11 shrink-0 rounded-full border px-4 text-base text-elija-foreground", group === g.id ? "border-elija-adult bg-elija-adult/20" : "border-elija-line")}>
                {t(`live:focus.groups.${g.id}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [touch-action:pan-y]">
          <div className="grid grid-cols-3 gap-4 p-6 pb-12 sm:grid-cols-5">
            {list.map((x) => (
              <KidTile key={x.key} count={10} label={x.label} symbolKey={x.symbolKey} glyph={x.glyph} imageUrl={pictures?.[x.key]?.url ?? x.imageUrl ?? null} pictureKnown variant="talker" selected={taken.has(x.key)} onClick={() => toggle(x.key)} />
            ))}
            {list.length === 0 ? <p className="col-span-full text-base text-elija-foreground/80">{t("live:focus.empty")}</p> : null}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
