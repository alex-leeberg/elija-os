/**
 * NightPhrasesEditor — the bedtime twin of FocusPhrasesEditor. Same full-screen
 * Pro stage, but the tiles are the night talker's sentences: they read and
 * write only `talk_slot_prefs.night_available` through `useTalkBoardPrefs`
 * (resolved by `nightTalkSlotKeys`), so Kid View night talker, settings preview
 * and this editor always show the same set. Silent: tiles never speak.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Lock, Moon, Pencil, Plus, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { useServerFn } from "@tanstack/react-start";

import { NIGHT_TALK_WISHES, nightTalkSlotKeys } from "@elija-os/core/kid/nightMode";
import { TALK_BOARD } from "@elija-os/core/talk/talkBoard";
import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import { useTalkBoardPrefs } from "@/lib/talk/useTalkBoardPrefs";
import { getTalkSymbolMapFn } from "@/server/talkSymbols.functions";
import { getTalkDynamicTilesFn } from "@/server/talkDynamic.functions";
import { getTalkWordingMapFn } from "@/server/talkWording.functions";
import { TalkSymbolsDrawer } from "@/components/admin/talk/TalkSymbolsDrawer";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { KidTile } from "@/components/kid/KidTile";
import { cn } from "@/lib/utils";

type Wish = { conceptId: string; label: string; glyph?: string; imageUrl?: string | null };
type Tile = {
  key: string;
  label: string;
  symbolKey?: string;
  glyph?: string;
  imageUrl?: string | null;
  group: "phrase" | "food" | "wish";
  editable: boolean;
};

type Group = Tile["group"];
const WISH_GLYPH: Record<(typeof NIGHT_TALK_WISHES)[number], string> = {
  book: "📖", tv: "📺", ipad: "📱", cuddle: "🧸", diaper: "🧷",
};
const WISH_LABELS: Record<(typeof NIGHT_TALK_WISHES)[number], string[]> = {
  book: ["buch lesen", "buch", "read a book", "book"],
  tv: ["fernsehen", "tv", "watch tv"],
  ipad: ["ipad zeit", "ipad-zeit", "ipad", "ipad time"],
  cuddle: ["kuscheln", "cuddle", "cuddling"],
  diaper: ["wickeln", "windel", "windel wechseln", "diaper", "change diaper"],
};

export function NightPhrasesEditor({
  wishes,
  label,
  imageUrl,
}: {
  wishes: readonly Wish[];
  label: string;
  imageUrl?: string | null;
}) {
  const { t, i18n } = useTranslation(["planner", "live"]);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const locale: "de" | "en" = i18n.language?.startsWith("en") ? "en" : "de";
  const board = useTalkBoardPrefs({ failedMessage: t("live:focus.failed") });
  const [pictures, setPictures] = useState<Record<string, { url: string }>>({});
  const fetchTalkSymbols = useServerFn(getTalkSymbolMapFn);
  const fetchDynamic = useServerFn(getTalkDynamicTilesFn);
  const fetchWordings = useServerFn(getTalkWordingMapFn);
  const [food, setFood] = useState<Array<{ slotKey: string; label: string }>>([]);
  const [wordings, setWordings] = useState<Record<string, string>>({});
  const [editKey, setEditKey] = useState<string | null>(null);
  const [tab, setTab] = useState<Group>("phrase");
  const [compact, setCompact] = useState(false);
  const onScroll = useCallback((e: React.UIEvent<HTMLElement>) => {
    const y = e.currentTarget.scrollTop;
    /* The stage scrolls away normally; only an overlay header appears, so
       layout height never changes and scroll position cannot bounce. */
    setCompact((c) => (c ? y > 160 : y > 220));
  }, []);
  useEffect(() => {
    if (!open) {
      setCompact(false);
      setAdding(false);
    }
  }, [open]);

  /* Same Vaul scroll-lock isolation as the Focus editor. */
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const isolate = (event: Event) => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && root.contains(event.target))
        event.stopPropagation();
    };
    const opts = { capture: true } as const;
    window.addEventListener("touchstart", isolate, opts);
    window.addEventListener("touchmove", isolate, opts);
    window.addEventListener("wheel", isolate, opts);
    return () => {
      window.removeEventListener("touchstart", isolate, opts);
      window.removeEventListener("touchmove", isolate, opts);
      window.removeEventListener("wheel", isolate, opts);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      const accessToken = await getFreshAccessToken().catch(() => null);
      if (!accessToken || cancelled) return;
      try {
        const result = (await fetchTalkSymbols({ data: { accessToken } })) as unknown as {
          pictures?: Record<string, { url: string }>;
        };
        if (!cancelled) setPictures(result?.pictures ?? {});
      } catch {
        /* pictograms stay */
      }
      try {
        const res = (await fetchDynamic({ data: { accessToken } })) as {
          food?: Array<{ slotKey: string; label: string }>;
        };
        if (!cancelled) setFood(res?.food ?? []);
      } catch {
        /* no food tiles */
      }
      try {
        const res = (await fetchWordings({ data: { accessToken, locale } })) as unknown as {
          wordings?: Record<string, string>;
        };
        if (!cancelled) setWordings(res?.wordings ?? {});
      } catch {
        /* built-in wording stays */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, fetchTalkSymbols, fetchDynamic, fetchWordings, locale]);

  const catalog = useMemo(() => {
    const map = new Map<string, Tile>();
    for (const area of TALK_BOARD) {
      for (const p of area.phrases) {
        map.set(p.id, {
          key: p.id,
          label: wordings[p.id] || talkPhraseText(p.id, locale) || p.id,
          symbolKey: p.symbolKey,
          glyph: p.glyph,
          group: "phrase",
          editable: true,
        });
      }
    }
    for (const c of board.customTiles) {
      const text = wordings[c.slotKey];
      if (!text) continue;
      map.set(c.slotKey, { key: c.slotKey, label: text, glyph: "💬", group: "phrase", editable: true });
    }
    for (const f of food) {
      map.set(f.slotKey, { key: f.slotKey, label: f.label, glyph: "🍽️", group: "food", editable: true });
    }
    for (const w of wishes) {
      map.set(`talk.wish.${w.conceptId}`, {
        key: `talk.wish.${w.conceptId}`,
        label: w.label,
        glyph: w.glyph || "⭐",
        imageUrl: w.imageUrl ?? null,
        group: "wish",
        editable: false,
      });
    }
    return map;
  }, [locale, wishes, wordings, food, board.customTiles]);

  const activeKeys = useMemo(
    () =>
      nightTalkSlotKeys(
        board.slotPrefs as Record<string, { nightAvailable?: boolean | null }>,
      ).filter((k) => catalog.has(k)),
    [board.slotPrefs, catalog],
  );
  const active = activeKeys.map((k) => catalog.get(k)!);
  /* The night talker always offers these five wishes (same dedupe as NightTalker). */
  const fixedWishes = useMemo(() => {
    const norm = (v: string) => v.trim().toLowerCase();
    const labels = new Set(active.map((x) => norm(x.label)));
    return NIGHT_TALK_WISHES.filter((w) => !labels.has(norm(t(`live:kidNight.wishTile.${w}`))) && !WISH_LABELS[w].some((l) => labels.has(l))).map((w) => {
      const hit = wishes.find((x) => WISH_LABELS[w].includes(norm(x.label)));
      return { key: `night.wish.${w}`, label: t(`live:kidNight.wishTile.${w}`), glyph: WISH_GLYPH[w], imageUrl: hit?.imageUrl ?? null };
    });
  }, [active, wishes, t]);
  const candidates = [...catalog.values()].filter(
    (tile) => tile.group === tab && !activeKeys.includes(tile.key),
  );
  const total = active.length + fixedWishes.length;

  const renderTile = (tile: Tile, onClick: () => void, badge: React.ReactNode, count: number) => (
    <div key={tile.key} className="flex flex-col items-center gap-2">
    <KidTile
      count={count}
      label={tile.label}
      symbolKey={tile.symbolKey}
      glyph={tile.glyph}
      imageUrl={pictures[tile.key]?.url ?? tile.imageUrl ?? null}
      pictureKnown
      variant="talker"
      badge={badge}
      onClick={onClick}
    />
    {tile.editable ? (
      <button
        type="button"
        onClick={() => setEditKey(tile.key)}
        aria-label={t("planner:conceptEditor.night.edit", { label: tile.label })}
        className="grid h-11 w-11 place-items-center rounded-full bg-elija-foreground/15 text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground/60"
      >
        <Pencil className="h-4 w-4" aria-hidden />
      </button>
    ) : null}
    </div>
  );

  return (
    <>
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="elija-night-moon flex min-h-12 w-full items-center gap-3 rounded-2xl rounded-bl-md bg-elija-void px-3 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.99]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-elija-night-ink/20 text-elija-night-ink">
            <Moon className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 truncate text-base font-semibold text-elija-foreground">
            {t("planner:conceptEditor.night.button")}
            <span className="font-normal text-elija-foreground/90">
              {" "}
              · {t("planner:conceptEditor.focus.countShort", { count: total })}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-elija-foreground" aria-hidden />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          ref={rootRef}
          className="fixed inset-0 z-[200] bg-elija-void text-elija-foreground outline-none"
          aria-describedby={undefined}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <Dialog.Title className="sr-only">{t("planner:conceptEditor.night.button")}</Dialog.Title>
          <div
            aria-hidden
            className="pointer-events-none fixed z-[210] border-4 border-elija-night-ink/50"
            style={{
              top: "max(2px, env(safe-area-inset-top))",
              right: "max(2px, env(safe-area-inset-right))",
              bottom: "max(2px, env(safe-area-inset-bottom))",
              left: "max(2px, env(safe-area-inset-left))",
            }}
          />
          <Dialog.Close asChild>
            <button
              type="button"
              className="fixed z-[211] flex min-h-11 items-center gap-2 rounded-bl-2xl bg-elija-night-ink px-4 text-sm font-semibold uppercase tracking-[0.18em] text-elija-void focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground/60"
              style={{
                top: "max(2px, env(safe-area-inset-top))",
                right: "max(2px, env(safe-area-inset-right))",
              }}
              aria-label={t("planner:conceptEditor.focus.close")}
            >
              {t("live:talk.pro.badge", { defaultValue: "Pro" })}
              <span aria-hidden className="h-4 w-px bg-elija-void/40" />
              <X className="h-4 w-4" strokeWidth={2.25} aria-hidden />
            </button>
          </Dialog.Close>
          <section
            className="h-dvh max-h-dvh overflow-y-auto overscroll-contain [overflow-anchor:none] [-webkit-overflow-scrolling:touch] md:grid md:grid-cols-[3fr_2fr] md:overflow-hidden"
            onScroll={onScroll}
          >
            {/* Small header overlay: appears after the stage scrolled away;
                never part of the layout flow, so scrolling stays stable. */}
            <div
              aria-hidden={!compact}
              className={cn(
                "fixed inset-x-0 top-0 z-30 flex items-center gap-3 bg-elija-void px-4 pb-2 pr-32 pt-[calc(env(safe-area-inset-top)+0.5rem)] shadow-elija-soft transition-opacity duration-200 md:hidden",
                compact ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-white">
                {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <p className="flex min-w-0 items-center gap-2 truncate text-lg font-semibold text-elija-foreground">
                <Moon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{label}</span>
              </p>
            </div>
            <div className="flex flex-col items-center p-4 pb-3 pt-[calc(env(safe-area-inset-top)+3.5rem)] md:h-dvh md:justify-center md:p-10">
              <div className="aspect-square w-full max-w-[min(100%,38dvh)] overflow-hidden rounded-[2rem] bg-white shadow-elija-soft md:max-w-[460px]">
                {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <p className="mt-3 flex items-center gap-2 text-center text-2xl font-semibold text-elija-foreground">
                <Moon className="h-5 w-5 shrink-0" aria-hidden />
                {label}
              </p>
            </div>
            <div className="relative w-full px-4 pb-[calc(env(safe-area-inset-bottom)+2rem)] md:max-h-dvh md:overflow-y-auto md:py-10 md:pr-6">
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {active.map((tile) =>
                  renderTile(
                    tile,
                    () => {
                      void board.setNight(tile.key, false);
                    },
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-elija-adult text-elija-foreground">
                      <X className="h-4 w-4" aria-hidden />
                    </span>,
                    total,
                  ),
                )}
                {fixedWishes.map((w) => (
                  <KidTile
                    key={w.key}
                    count={total}
                    label={w.label}
                    glyph={w.glyph}
                    imageUrl={w.imageUrl}
                    pictureKnown
                    variant="talker"
                    badge={
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-elija-foreground/20 text-elija-foreground">
                        <Lock className="h-4 w-4" aria-hidden />
                      </span>
                    }
                    onClick={() => {}}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  aria-expanded={adding}
                  className="flex aspect-square min-h-11 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-elija-foreground/40 text-base font-semibold text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground/60"
                >
                  <Plus className="h-8 w-8" aria-hidden />
                  {t("planner:conceptEditor.night.add")}
                </button>
              </div>
              {fixedWishes.length ? (
                <p className="mt-4 flex items-center gap-2 text-base text-elija-foreground/90">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden />
                  {t("planner:conceptEditor.night.fixedHint")}
                </p>
              ) : null}
            </div>
          </section>
          <Drawer open={adding} onOpenChange={setAdding}>
            <DrawerContent
              className="pointer-events-auto z-[260] max-h-[88dvh] bg-elija-void text-elija-foreground"
              overlayClassName="pointer-events-auto z-[255]"
            >
              <div className="px-4 pt-2">
                <DrawerTitle className="text-xl font-semibold text-elija-foreground">
                  {t("planner:conceptEditor.night.add")}
                </DrawerTitle>
                <p className="mt-1 text-base text-elija-foreground/90">{t("planner:conceptEditor.night.addHint")}</p>
                <div role="tablist" className="mt-3 flex gap-2">
                  {(["phrase", "food", "wish"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      role="tab"
                      aria-selected={tab === g}
                      onClick={() => setTab(g)}
                      className={cn(
                        "min-h-11 flex-1 rounded-full px-3 text-base font-semibold text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground/60",
                        tab === g ? "bg-elija-foreground/25" : "bg-elija-foreground/10",
                      )}
                    >
                      {t(`planner:conceptEditor.night.tab.${g}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
                {candidates.length ? (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                    {candidates.map((tile) => (
                      <KidTile
                        key={tile.key}
                        count={candidates.length}
                        label={tile.label}
                        symbolKey={tile.symbolKey}
                        glyph={tile.glyph}
                        imageUrl={pictures[tile.key]?.url ?? tile.imageUrl ?? null}
                        pictureKnown
                        variant="talker"
                        badge={
                          <span className="grid h-8 w-8 place-items-center rounded-full bg-elija-foreground/20 text-elija-foreground">
                            <Plus className="h-4 w-4" aria-hidden />
                          </span>
                        }
                        onClick={() => {
                          void board.setNight(tile.key, true);
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-base text-elija-foreground/90">{t("planner:conceptEditor.night.empty")}</p>
                )}
              </div>
            </DrawerContent>
          </Drawer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <TalkSymbolsDrawer
      open={editKey !== null}
      editKey={editKey}
      onOpenChange={(o) => {
        if (!o) {
          setEditKey(null);
          void board.reload?.();
        }
      }}
    />
    </>
  );
}
