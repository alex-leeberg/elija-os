/**
 * TalkWishProGrid — Plan → Talker, area "Ich möchte …" in the light skin.
 *
 * Same tile as every other talker place (BoardTile geometry): one white card,
 * square picture, label underneath, round drag handle top-left, eye top-right,
 * moon underneath. It rides the same live hide/order/night source as the rest
 * of the talker (and the child's Pro mode), so changes appear at once. It never
 * touches a plan.
 */
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { ChevronLeft, Eye, EyeOff, GripVertical, Moon } from "lucide-react";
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
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SurfaceCard } from "@/components/admin/symbols/ui/SurfaceCard";
import { getChildChoiceCatalogueFn } from "@/lib/kid/childChoiceRpc.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useLiveState } from "@/lib/live/liveStateContext";
import {
  buildChoiceCategories,
  choiceCategoryLabel,
  type ChildChoiceConcept,
  type ChildChoiceStat,
} from "@elija-os/core/kid/childChoice";
import {
  moveKeyTo,
  orderForMode,
  wishSlotKey,
  wishTagSlotKey,
  type TalkPrefMap,
} from "@elija-os/core/talk/talkProEdit";

type Catalogue = {
  concepts: ChildChoiceConcept[];
  stats: ChildChoiceStat[];
  labelByTag?: Record<string, string>;
};

type Tile = { key: string; label: string; imageUrl: string | null; tag?: string };

export function TalkWishProGrid({
  prefs,
  onSetHidden,
  onReorder,
  onSetNight,
}: {
  prefs: TalkPrefMap & Record<string, { nightAvailable?: boolean | null } | undefined>;
  onSetHidden: (slotKey: string, hidden: boolean) => void;
  onReorder: (slotKeys: string[]) => void;
  onSetNight?: (slotKey: string, available: boolean) => void;
}) {
  const { t } = useTranslation(["symbols", "live", "planner"]);
  const load = useServerFn(getChildChoiceCatalogueFn);
  const { liveMatrixAssets } = useLiveState();
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [failed, setFailed] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const result = (await load({ data: { accessToken } })) as unknown as Catalogue;
        if (!cancelled) setCatalogue(result);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  /* Same picture the child sees (active theme, then theme fallback). */
  const imageUrlByConcept = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of liveMatrixAssets ?? []) {
      const url = m.asset?.signedUrl ?? (m as { fallbackSignedUrl?: string | null }).fallbackSignedUrl;
      if (!url) continue;
      if (m.conceptId) map.set(m.conceptId, url);
      if (m.conceptKey) map.set(m.conceptKey, url);
    }
    return map;
  }, [liveMatrixAssets]);

  /* Same options as the child's "Ich möchte …" screen, so both show one board. */
  const categories = useMemo(
    () =>
      catalogue
        ? buildChoiceCategories(
            catalogue.concepts.map((c) => ({
              ...c,
              imageUrl: c.imageUrl ?? imageUrlByConcept.get(c.id) ?? null,
            })),
            catalogue.stats,
            {
              ...(catalogue.labelByTag ? { labelByTag: catalogue.labelByTag } : {}),
              preselected: true,
              allTags: true,
              includeBlocked: true,
              maxActivities: Number.POSITIVE_INFINITY,
              maxCategories: Number.POSITIVE_INFINITY,
            },
          )
        : [],
    [catalogue, imageUrlByConcept],
  );
  const andWord = t("planner:kidChoice.and", { defaultValue: "und" });
  const active = categories.find((c) => c.tag === activeTag) ?? null;

  const tiles: Tile[] = orderForMode(
    active
      ? active.activities.map((a) => ({ key: wishSlotKey(a.id), label: a.label, imageUrl: a.imageUrl ?? null }))
      : categories.map((c) => ({
          key: wishTagSlotKey(c.tag),
          label: c.label ?? choiceCategoryLabel(c.tag, { andWord }),
          imageUrl: c.coverImageUrl ?? (c.cover.kind === "collage" ? (c.cover.urls[0] ?? null) : null),
          tag: c.tag,
        })),
    prefs,
    (tile) => tile.key,
    true,
  );
  const keys = tiles.map((tile) => tile.key);
  const onDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;
    onReorder(moveKeyTo(keys, String(event.active.id), String(event.over.id)));
  };

  if (failed) {
    return (
      <SurfaceCard>
        <p className="text-base leading-relaxed text-slate-700">
          {t("live:talk.areaUnavailable", { defaultValue: "Das lädt gerade nicht. Versuch es später nochmal." })}
        </p>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-3">
      {active ? (
        <Button
          type="button"
          variant="ghost"
          onClick={() => setActiveTag(null)}
          className="min-h-11 px-3 text-base font-semibold text-white hover:text-white"
        >
          <ChevronLeft className="mr-1 h-4 w-4" aria-hidden />
          {active.label ?? choiceCategoryLabel(active.tag, { andWord })}
        </Button>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {catalogue === null
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={`wish-skeleton-${i}`} className="flex flex-col gap-2 rounded-3xl border-2 border-slate-200 bg-white p-3">
                <Skeleton className="aspect-square w-full rounded-2xl" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ))
          : null}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={keys} strategy={rectSortingStrategy}>
            {tiles.map((tile) => {
              const hidden = prefs[tile.key]?.isHidden === true;
              const night = prefs[tile.key]?.nightAvailable === true;
              return (
                <WishTile
                  key={tile.key}
                  tile={tile}
                  hidden={hidden}
                  hiddenLabel={t("symbols:talk.hiddenBadge", { defaultValue: "Ausgeblendet" })}
                  toggleLabel={
                    hidden
                      ? t("symbols:talk.show", { defaultValue: "Im Talker zeigen" })
                      : t("symbols:talk.hide", { defaultValue: "Vom Talker ausblenden" })
                  }
                  dragLabel={t("live:talk.pro.drag", { defaultValue: "Verschieben" })}
                  onToggle={() => onSetHidden(tile.key, !hidden)}
                  onOpen={tile.tag ? () => setActiveTag(tile.tag ?? null) : undefined}
                  night={night}
                  nightLabel={t("symbols:talkNight.label")}
                  onToggleNight={!tile.tag && onSetNight ? () => onSetNight(tile.key, !night) : undefined}
                />
              );
            })}
          </SortableContext>
        </DndContext>
      </div>
      {catalogue && tiles.length === 0 ? (
        <SurfaceCard>
          <p className="text-base leading-relaxed text-slate-700">
            {t("planner:kidChoice.empty", { defaultValue: "Gerade gibt es keine Auswahl." })}
          </p>
        </SurfaceCard>
      ) : null}
    </div>
  );
}

function WishTile({
  tile,
  hidden,
  hiddenLabel,
  toggleLabel,
  dragLabel,
  onToggle,
  onOpen,
  night,
  nightLabel,
  onToggleNight,
}: {
  tile: Tile;
  hidden: boolean;
  hiddenLabel: string;
  toggleLabel: string;
  dragLabel: string;
  onToggle: () => void;
  onOpen?: () => void;
  night: boolean;
  nightLabel: string;
  onToggleNight?: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: tile.key,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative h-full min-w-0 ${isDragging ? "z-10 scale-105 opacity-90" : ""}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={dragLabel}
        className="focus-ring absolute left-1 top-1 z-[3] grid h-11 w-11 cursor-grab touch-none place-items-center rounded-full border-2 border-slate-800 bg-white text-slate-900 shadow active:cursor-grabbing"
      >
        <GripVertical className="h-5 w-5" aria-hidden />
      </button>
      <div className="relative flex h-full w-full min-w-0 flex-col gap-2 rounded-3xl border-2 border-slate-200 bg-white p-3 text-center shadow-[0_10px_30px_-18px_rgba(15,23,42,0.45)]">
        <button
          type="button"
          onClick={onOpen ?? onToggle}
          className="focus-ring flex w-full flex-col items-center gap-2 rounded-2xl text-center"
        >
          <span
            className={`relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-slate-100 transition ${hidden ? "opacity-35 grayscale" : ""}`}
          >
            {tile.imageUrl ? (
              <img src={tile.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : null}
          </span>
          <span className="line-clamp-2 w-full break-words text-lg font-semibold leading-tight text-slate-900">
            {tile.label}
          </span>
          {hidden ? (
            <span className="block w-full truncate text-xs font-semibold uppercase tracking-wide text-slate-600">
              {hiddenLabel}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-pressed={hidden}
          title={toggleLabel}
          className="focus-ring absolute right-1 top-1 z-[3] grid h-11 w-11 place-items-center rounded-full border-2 border-slate-800 bg-white text-slate-900 shadow"
        >
          {hidden ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
        </button>
        {onToggleNight ? (
          <div className="mt-auto flex items-center justify-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={night}
              aria-label={nightLabel}
              title={nightLabel}
              onClick={onToggleNight}
              className={`focus-ring grid h-11 w-11 place-items-center rounded-full border-2 ${night ? "border-indigo-300 bg-indigo-100 text-indigo-900" : "border-slate-200 bg-white text-slate-600"}`}
            >
              <Moon className="h-4 w-4" aria-hidden fill={night ? "currentColor" : "none"} />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
