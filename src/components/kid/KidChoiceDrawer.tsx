/**
 * KidChoiceDrawer — "Ich möchte etwas anderes."
 *
 * The child's own screen after they close the active card. Design rules are
 * non-negotiable and derive from monotropism / PDA / intense-world evidence:
 *   - symbol first, text second (big picture, one short word underneath)
 *   - never more than 8 tiles per level, exactly two levels (category → activity)
 *   - no colour-only meaning, no motion, no timers, no counters, no badges
 *   - always escapable: swipe down or one big X, no consequence
 *
 * The drawer only *reads* here; the actual splice happens server-side in
 * `applyChildVetoFn` so past items and positions stay authoritative.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarDays, ChevronLeft, CirclePause, Hourglass, Loader2, MessageCircleWarning, MessageCircle, MoreHorizontal, Pencil, Plus, Search, X } from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  moveKeyTo,
  orderForMode,
  wishSlotKey,
  wishTagSlotKey,
  type TalkPrefMap,
} from "@elija-os/core/talk/talkProEdit";
import { ProExitBadge, ProEye, ProSortable } from "./TalkProTile";
import { TalkHeaderBadge } from "./TalkHeaderBadge";
import { searchToolbox } from "@/lib/planner/toolboxSearch";
import { Drawer, DrawerContent, DrawerTitle } from "./KidSheet";

import { KidTile } from "./KidTile";
import { TALK_NAV_BUTTON } from "./talkDrawerStyle";
import { KidSearchOverlay } from "./KidSearchOverlay";
import { applyWishPrefsToCategories } from "@elija-os/core/kid/wishCategoryVisibility";
import { tileGapClass, tileGridClass, tileGridItemClass } from "@elija-os/core/kid/tileDensity";
import {
  buildChoiceCategories,
  rankChoiceActivities,
  choiceCategoryLabel,
  type ChildChoiceCategory,
  type ChildChoiceConcept,
  type ChildChoiceStat,
} from "@elija-os/core/kid/childChoice";




export type KidChoiceDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  concepts: ChildChoiceConcept[];
  stats: ChildChoiceStat[];
  /** `conceptId | conceptKey → signed url`, straight from LiveState. */
  imageUrlByConcept: Map<string, string>;
  /** `tag → parent-set cover url`; the collage remains the fallback. */
  coverByTag?: Record<string, string | null>;
  /** `tag → 'collage' | 'image'` — how the category tile is painted. */
  coverModeByTag?: Record<string, string>;
  /** `tag → the exact word the parent chose for the child`. */
  labelByTag?: Record<string, string>;
  /** Categories the parent hid from the child's screen. */
  hiddenTags?: readonly string[];
  /** Concepts were already filtered by the Flow eligibility rule. */
  preselected?: boolean;
  loading?: boolean;
  busy?: boolean;
  /** The last tap did not reach the server — offer a calm second try. */
  retry?: boolean;
  onChoose: (
    conceptId: string,
    categoryTag: string,
    chosenLabel?: string,
    conceptKey?: string | null,
  ) => void | Promise<void>;
  title?: string;
  /** Adult mode: every category and every activity, nothing curated away. */
  unlimited?: boolean;
  /** Adult mode: open the parent view's create drawer (prefilled name/category). */
  onCreateNew?: (input: { label: string; tag: string | null }) => void;
  /** Flow: one flat ranked list of every given concept, no category level. */
  flat?: boolean;
  /** Talker "Ich möchte …": every category and activity, child chrome, no adult badge. */
  everything?: boolean;
  /** Corner sign per concept id (promised wishes keep their tile, never hidden). */
  badgeFor?: (conceptId: string, conceptKey?: string | null, label?: string) => import("react").ReactNode;
  /** Talker: back from the top level returns to the talker's main areas. */
  onBack?: () => void;
  /**
   * Talker "Ich möchte …" in Kid Pro: every activity and category can be hidden
   * and dragged; outside Pro hidden tiles are gone. Never edits a plan.
   */
  talkPro?: {
    enabled: boolean;
    prefs: TalkPrefMap;
    saving?: boolean;
    onSetHidden: (slotKey: string, hidden: boolean) => void;
    onReorder: (slotKeys: string[]) => void;
    /** Pro: prepare an answer (hourglass, calendar, gentle no, pause) before the child asks. */
    onWishAction?: (entry: { id: string; label: string; conceptKey?: string | null }, mode: "timer" | "day" | "gentle" | "pause" | "manage") => void;
    /** Pro: an answer already prepared for this activity → the menu offers "Ändern". */
    hasWishAnswer?: (entry: { id: string; label: string; conceptKey?: string | null }) => boolean;
  };
  /** Pro tag ✕: end Pro mode (adult insert / talker wish). */
  onExitPro?: () => void;
  /** Rendered inside another talker drawer: no own sheet, so nothing jumps. */
  embedded?: boolean;
  /** Talker: picture of this area in the header pill (instead of the title). */
  headerImageUrl?: string | null;
  /** Talker: hold the header picture 2s to start Pro mode right here. */
  onProEnter?: () => void;
};

/** Last tile in every adult grid: looks like an activity card, opens the parent create drawer. */
function KidCreateTile({ className, onClick }: { className?: string; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-start gap-2 rounded-3xl border-2 border-dashed border-elija-adult bg-elija-panel p-3 text-center focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult/70 ${className ?? ""}`}
    >
      <span className="flex aspect-square w-full items-center justify-center rounded-2xl bg-elija-adult/15">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-elija-adult">
          <Plus className="h-8 w-8 text-elija-foreground" strokeWidth={2.5} aria-hidden />
        </span>
      </span>
      <span className="text-lg font-semibold leading-tight text-elija-foreground">
        {t("planner:builder.createActivity")}
      </span>
    </button>
  );
}

/* The tile itself lives in `KidTile` — the same one the talker uses. */



export default function KidChoiceDrawer({
  open,
  onOpenChange,
  concepts,
  stats,
  imageUrlByConcept,
  coverByTag,
  coverModeByTag,
  labelByTag,
  hiddenTags,
  preselected,
  loading,
  busy,
  retry,
  onChoose,
  title,
  unlimited = false,
  onExitPro,
  onCreateNew,
  flat = false,
  everything = false,
  badgeFor,
  onBack,
  talkPro,
  embedded = false,
  headerImageUrl,
  onProEnter,
}: KidChoiceDrawerProps) {
  const { t } = useTranslation();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const proOn = talkPro?.enabled === true;
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [wishMenuFor, setWishMenuFor] = useState<string | null>(null);
  /* Menu opens towards the free side of the screen, so it is never off-screen. */
  const [wishMenuUp, setWishMenuUp] = useState(false);
  const [wishMenuLeft, setWishMenuLeft] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  /* The child always starts at the top. The kid view also closes this screen
     from the outside (after a choice), so the reset hangs on `open` itself
     instead of only on the drawer's own close handler. */
  useEffect(() => {
    if (!open) {
      setActiveTag(null);
      setSearchOpen(false);
      setQuery("");
    }
  }, [open]);


  const withImages = useMemo<ChildChoiceConcept[]>(
    () =>
      concepts.map((concept) => ({
        ...concept,
        imageUrl: concept.imageUrl ?? imageUrlByConcept.get(concept.id) ?? null,
      })),
    [concepts, imageUrlByConcept],
  );

  const builtCategories: ChildChoiceCategory[] = useMemo(
    () =>
      buildChoiceCategories(withImages, stats, {
        /* Talker wish: always a collage so the child sees "this is a group". */
        ...(coverByTag && !everything ? { coverByTag } : {}),
        ...(coverModeByTag && !everything ? { coverModeByTag } : {}),
        ...(labelByTag ? { labelByTag } : {}),
        ...(hiddenTags && !unlimited && !everything ? { hiddenTags } : {}),
        ...(preselected || unlimited || everything ? { preselected: true } : {}),
        ...(unlimited || everything
          ? {
              allTags: true,
              includeBlocked: true,
              maxActivities: Number.POSITIVE_INFINITY,
              maxCategories: Number.POSITIVE_INFINITY,
            }
          : {}),
      }),
    [withImages, stats, coverByTag, coverModeByTag, labelByTag, hiddenTags, preselected, unlimited, everything],
  );
  /* Hidden talker wishes must vanish from the category cover too, not only
     inside the category — otherwise the child sees a picture they can't find. */
  const categories: ChildChoiceCategory[] = useMemo(
    () =>
      talkPro
        ? applyWishPrefsToCategories(builtCategories, talkPro.prefs, {
            proMode: proOn,
            ...(coverByTag && !everything ? { coverByTag } : {}),
            ...(coverModeByTag && !everything ? { coverModeByTag } : {}),
          })
        : builtCategories,
    [builtCategories, talkPro, proOn, coverByTag, coverModeByTag, everything],
  );
  const flatList = useMemo(
    () => (flat ? rankChoiceActivities(withImages, stats, Number.POSITIVE_INFINITY) : []),
    [flat, withImages, stats],
  );
  const activeCategory = categories.find((c) => c.tag === activeTag) ?? null;
  const searching = unlimited && searchOpen && query.trim().length > 0;
  /* Same ranked, typo-tolerant search as the parent toolbox. */
  const searchResults = useMemo(
    () =>
      searching
        ? searchToolbox({ concepts: withImages, routines: [] as Array<{ name: string }>, query }).concepts
        : [],
    [searching, withImages, query],
  );
  // Technical tags ("regulation & safe spaces") never reach the child: short,
  // capitalised, connector-free words only.
  const andWord = t("planner:kidChoice.and", { defaultValue: "und" });
  // A curated child label always wins; otherwise the technical tag is shortened.
  const categoryLabel = (category: ChildChoiceCategory) =>
    category.label ?? choiceCategoryLabel(category.tag, { andWord });


  const showSearch = unlimited && open && searchOpen;
  useEffect(() => {
    if (!open) {
      setSearchOpen(false);
      setQuery("");
    }
  }, [open]);

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
  };

  const searchContent = !searching ? (
    onCreateNew ? (
      <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3">
        <KidCreateTile onClick={() => onCreateNew({ label: "", tag: null })} />
      </div>
    ) : null
  ) : (
            searchResults.length === 0 ? (
              <div className="flex flex-col items-center gap-5 py-10 text-center">
                <p className="text-xl text-elija-foreground">
                  {t("live:adultMode.noResults", { defaultValue: "Nichts gefunden" })}
                </p>
                {onCreateNew ? (
                  <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3">
                    <KidCreateTile onClick={() => onCreateNew({ label: query.trim(), tag: null })} />
                  </div>
                ) : null}
              </div>
            ) : (
              (() => {
                const count = searchResults.length + (onCreateNew ? 1 : 0);
                return (
                  <div className={`grid ${tileGridClass(count)} ${tileGapClass(count)}`}>
                    {searchResults.map((entry, index) => (
                      <KidTile
                        key={entry.id}
                        count={count}
                        label={entry.label}
                        imageUrl={entry.imageUrl}
                        badge={badgeFor?.(entry.id, entry.conceptKey, entry.label)}
                        onClick={() => void onChoose(entry.id, "", entry.label, entry.conceptKey)}
                        disabled={busy}
                        className={tileGridItemClass(count, index)}
                      />
                    ))}
                    {onCreateNew ? (
                      <KidCreateTile
                        className={tileGridItemClass(count, count - 1)}
                        onClick={() => onCreateNew({ label: query.trim(), tag: null })}
                      />
                    ) : null}
                  </div>
                );
              })()
            )
  );

  const panel = (
    <>
        {/* Two separate escapes, never one button with two meanings: back to
            the categories on the left, close the whole screen on the right. */}
        <div className="flex items-center gap-3 px-5 pt-2">
          {unlimited && !activeCategory ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSearchOpen(true);
              }}
              aria-pressed={searchOpen}
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border bg-elija-panel focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult/70 ${
                searchOpen ? "border-2 border-elija-adult" : "border-elija-line"
              }`}
              aria-label={t("live:adultMode.search", { defaultValue: "Suchen" })}
            >
              <Search className="h-7 w-7" />
            </button>
          ) : null}
          {everything ? (
            <TalkHeaderBadge
              label={activeCategory ? categoryLabel(activeCategory) : title ?? t("planner:kidChoice.title", { defaultValue: "Was möchtest du machen?" })}
              imageUrl={activeCategory ? activeCategory.coverImageUrl ?? activeCategory.activities[0]?.imageUrl ?? null : headerImageUrl ?? null}
              icon={<MessageCircle className="h-7 w-7" strokeWidth={2.5} />}
              onBack={activeCategory ? () => setActiveTag(null) : onBack}
              onProEnter={proOn ? undefined : onProEnter}
              proActive={proOn}
            />
          ) : null}
          {!everything && activeCategory ? (
            <button
              type="button"
              onClick={() => (activeCategory ? setActiveTag(null) : onBack?.())}
              className={everything ? TALK_NAV_BUTTON : "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-elija-line bg-elija-panel focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"}
              aria-label={t("planner:kidChoice.back", { defaultValue: "Zurück" })}
            >
              <ChevronLeft className="h-9 w-9" strokeWidth={2.75} />
            </button>
          ) : null}
          {unlimited || proOn ? <ProExitBadge onExit={onExitPro} /> : null}
          <DrawerTitle className={everything ? "sr-only" : `min-w-0 flex-1 font-semibold text-elija-foreground sm:text-3xl ${unlimited ? "line-clamp-2 text-xl leading-tight" : "truncate text-2xl"}`}>
            {activeCategory
              ? categoryLabel(activeCategory)
              : title ?? t("planner:kidChoice.title", { defaultValue: "Was möchtest du machen?" })}
          </DrawerTitle>
          {everything ? <span className="min-w-0 flex-1" /> : null}
          {proOn && talkPro?.saving ? (
            <Loader2
              className="h-5 w-5 animate-spin text-elija-adult"
              aria-label={t("live:talk.pro.saving", { defaultValue: "Wird gespeichert" })}
            />
          ) : null}
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className={everything ? TALK_NAV_BUTTON : "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-elija-line bg-elija-panel focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"}
            aria-label={t("planner:kidChoice.close", { defaultValue: "Schließen" })}
          >
            <X className="h-9 w-9" strokeWidth={2.75} />
          </button>
        </div>


        {retry ? (
          <p className="mx-5 mt-4 rounded-2xl border border-elija-line bg-elija-panel px-4 py-3 text-lg leading-relaxed text-elija-foreground">
            {t("planner:kidChoice.retry", { defaultValue: "Tippe noch einmal." })}
          </p>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10 pt-5">
          {loading ? (
            <div
              className={`grid ${tileGridClass(4)} ${tileGapClass(4)}`}
              aria-busy="true"
              aria-label={t("planner:kidChoice.loading", { defaultValue: "Wird geladen …" })}
            >
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="aspect-[4/5] animate-pulse rounded-3xl border border-elija-line bg-elija-panel" />
              ))}
            </div>
          ) : (flat ? flatList.length === 0 : categories.length === 0) ? (
            <p className="py-10 text-center text-xl text-elija-foreground/70">
              {t("planner:kidChoice.empty", { defaultValue: "Gerade gibt es keine Auswahl." })}
            </p>
          ) : (
            (() => {
              const rawEntries: Array<ChildChoiceCategory | ChildChoiceCategory["activities"][number]> =
                flat ? flatList : activeCategory ? activeCategory.activities : categories;
              const keyOf = (entry: (typeof rawEntries)[number]) =>
                "tag" in entry ? wishTagSlotKey(entry.tag) : wishSlotKey(entry.id);
              const entries = talkPro ? orderForMode(rawEntries, talkPro.prefs, keyOf, proOn) : rawEntries;
              const withCreate = unlimited && Boolean(onCreateNew);
              const count = entries.length + (withCreate ? 1 : 0);
              const hiddenOf = (key: string) => talkPro?.prefs[key]?.isHidden === true;
              const renderTile = (entry: (typeof entries)[number], index: number, inPro: boolean) => {
                const key = keyOf(entry);
                const toggle = () => talkPro?.onSetHidden(key, !hiddenOf(key));
                return "tag" in entry ? (
                  <KidTile
                    key={entry.tag}
                    count={count}
                    label={categoryLabel(entry)}
                    imageUrl={entry.coverImageUrl}
                    {...(entry.cover.kind === "collage" ? { collageUrls: entry.cover.urls } : {})}
                    onClick={() => setActiveTag(entry.tag)}
                    disabled={busy}
                    className={inPro ? undefined : tileGridItemClass(count, index)}
                  />
                ) : (
                  <KidTile
                    key={entry.id}
                    count={count}
                    label={entry.label}
                    imageUrl={entry.imageUrl}
                    badge={inPro ? undefined : badgeFor?.(entry.id, entry.conceptKey, entry.label)}
                    onClick={() =>
                      inPro
                        ? toggle()
                        : void onChoose(entry.id, activeCategory?.tag ?? entry.tags[0] ?? "", entry.label, entry.conceptKey)
                    }
                    disabled={busy}
                    className={inPro ? undefined : tileGridItemClass(count, index)}
                  />
                );
              };
              if (proOn && talkPro) {
                const keys = entries.map(keyOf);
                const onDragEnd = (event: DragEndEvent) => {
                  if (!event.over || event.active.id === event.over.id) return;
                  talkPro.onReorder(moveKeyTo(keys, String(event.active.id), String(event.over.id)));
                };
                const eyeLabel = (hidden: boolean) =>
                  hidden
                    ? t("live:talk.pro.show", { defaultValue: "Einblenden" })
                    : t("live:talk.pro.hide", { defaultValue: "Ausblenden" });
                return (
                  <div className={`grid ${tileGridClass(count)} ${tileGapClass(count)}`}>
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                      <SortableContext items={keys} strategy={rectSortingStrategy}>
                        {entries.map((entry, index) => {
                          const key = keyOf(entry);
                          return (
                            <ProSortable key={key} id={key} className={tileGridItemClass(count, index)}>
                              <ProEye
                                hidden={hiddenOf(key)}
                                label={eyeLabel(hiddenOf(key))}
                                onToggle={() => talkPro.onSetHidden(key, !hiddenOf(key))}
                              >
                                {renderTile(entry, index, true)}
                              </ProEye>
                              {!("tag" in entry) && talkPro.onWishAction ? (() => {
                                const e = { id: entry.id, label: entry.label, conceptKey: entry.conceptKey };
                                const menuOpen = wishMenuFor === key;
                                const pick = (m: "timer" | "day" | "gentle" | "pause" | "manage") => { setWishMenuFor(null); talkPro.onWishAction?.(e, m); };
                                const rows = [
                                  ...(talkPro.hasWishAnswer?.(e) ? [{ m: "manage" as const, I: Pencil, cls: "promise-card-future", label: t("live:promise.parent.manage") }] : []),
                                  { m: "timer" as const, I: Hourglass, cls: "promise-card-later", label: t("live:promise.parent.later") },
                                  { m: "day" as const, I: CalendarDays, cls: "promise-card-future", label: t("live:promise.parent.future") },
                                  { m: "gentle" as const, I: MessageCircleWarning, cls: "talk-pill-replace", label: t("live:promise.parent.replace") },
                                  { m: "pause" as const, I: CirclePause, cls: "promise-card-pause", label: t("live:promise.parent.pauseAction") },
                                ];
                                return (
                                  <>
                                    <button
                                      type="button"
                                      data-pro-wish-action
                                      aria-expanded={menuOpen}
                                      aria-label={t("live:talk.pro.wishAction", { label: entry.label })}
                                      onPointerDown={(event) => event.stopPropagation()}
                                      onClick={(event) => { event.stopPropagation(); const r = event.currentTarget.getBoundingClientRect(); const vh = window.visualViewport?.height ?? window.innerHeight; setWishMenuUp(vh - r.bottom < rows.length * 62 + 24 && r.top > vh - r.bottom); setWishMenuLeft(r.right < 292); setWishMenuFor(menuOpen ? null : key); }}
                                      className="absolute bottom-14 right-1 z-[4] flex h-12 w-12 items-center justify-center rounded-full border-2 border-elija-foreground bg-elija-adult text-elija-void shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground"
                                    >
                                      <MoreHorizontal className="h-6 w-6" aria-hidden />
                                    </button>
                                    {menuOpen ? (
                                      <>
                                        <span className="fixed inset-0 z-[40]" aria-hidden onClick={(event) => { event.stopPropagation(); setWishMenuFor(null); }} />
                                        <span role="menu" className={`talk-menu-glass absolute ${wishMenuLeft ? "left-0" : "right-0"} z-[41] flex ${wishMenuUp ? "bottom-[6.75rem]" : "top-full -mt-12"} w-max min-w-[17rem] max-w-[calc(100vw-1.5rem)] flex-col gap-1.5 rounded-[1.75rem] p-2`}>
                                          {rows.map(({ m, I, cls, label }) => (
                                            <button key={m} type="button" role="menuitem" onClick={(event) => { event.stopPropagation(); pick(m); }} className="focus-ring flex min-h-14 items-center gap-3 rounded-2xl px-2 pr-4 text-left text-lg font-semibold text-elija-foreground hover:bg-elija-foreground/10">
                                              <span className={`${cls} flex h-11 w-11 shrink-0 items-center justify-center rounded-xl`}><I className="h-6 w-6" aria-hidden /></span>
                                              {label}
                                            </button>
                                          ))}
                                        </span>
                                      </>
                                    ) : null}
                                  </>
                                );
                              })() : null}
                            </ProSortable>
                          );
                        })}
                      </SortableContext>
                    </DndContext>
                  </div>
                );
              }
              return (
                <div className={`grid ${tileGridClass(count)} ${tileGapClass(count)}`}>
                  {entries.map((entry, index) => renderTile(entry, index, false))}
                  {withCreate && onCreateNew ? (
                    <KidCreateTile
                      className={tileGridItemClass(count, count - 1)}
                      onClick={() => onCreateNew({ label: "", tag: activeCategory?.tag ?? null })}
                    />
                  ) : null}
                </div>
              );
            })()
          )}
        </div>

    </>
  );

  return (
    <>
    {showSearch ? (
      <KidSearchOverlay
        query={query}
        onQueryChange={setQuery}
        onClose={closeSearch}
        placeholder={t("live:adultMode.searchPlaceholder", { defaultValue: "Aktivität suchen …" })}
        label={t("live:adultMode.search", { defaultValue: "Suchen" })}
        closeLabel={t("planner:kidChoice.close", { defaultValue: "Schließen" })}
      >
        {searchContent}
      </KidSearchOverlay>
    ) : null}
    {embedded ? (
      <div className="flex min-h-0 flex-1 flex-col">{panel}</div>
    ) : (
    <Drawer
        open={open && !showSearch}
        shouldScaleBackground={false}
        onOpenChange={(next) => {
          if (!next) setActiveTag(null);
          onOpenChange(next);
        }}
      >
        {/* The embedded Kid View sits at z-[100] inside /admin/live, so the
            default z-50 drawer would open BEHIND the child's screen. Both the
            overlay and the sheet are lifted above it — scoped to this drawer. */}
        <DrawerContent
          overlayClassName="z-[130]"
          className={`z-[131] flex max-h-[88dvh] flex-col bg-elija-void text-elija-foreground ${
            proOn ? "border-4 border-elija-adult" : unlimited ? "border-2 border-elija-adult" : "border-elija-line"
          }`}
        >
  {panel}
        </DrawerContent>
      </Drawer>
    )}
    </>
  );
}
