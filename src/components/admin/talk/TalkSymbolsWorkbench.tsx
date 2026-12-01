/**
 * TalkSymbolsWorkbench — curation of the pictures on the speaking surface.
 *
 * It mirrors the child's board instead of listing 30+ rows: first the eight
 * areas as a grid, then the places inside one area — the same two levels the
 * child sees, only editable. A chip bar jumps straight into an area, filters
 * the places that still have no picture, or searches across everything.
 *
 * Editing happens in a drawer, in the same shape as the activity detail editor.
 * Every place ships with a ready-made picture brief, so "Mit KI erstellen" is
 * usable from the first second.
 *
 * Founder rows can be saved as a standard for every family; a parent only ever
 * writes their own family override. Removing an override falls back to the
 * standard, then to the pictogram.
 */
import { requestContentTranslation } from "@/lib/i18n/requestTranslation";
import { notifyTalkPrefsChanged, useTalkBoardPrefs } from "@/lib/talk/useTalkBoardPrefs";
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
import { moveKeyTo, orderForMode } from "@elija-os/core/talk/talkProEdit";
import { TalkWishProGrid } from "./TalkWishProGrid";
import { GuidedTalkPhraseCreator } from "./GuidedTalkPhraseCreator";
import { buildTalkImagePrompt } from "@elija-os/core/talk/talkImagePrompt";
import { talkTileLabel } from "@elija-os/core/talk/talkStudio";
import { NIGHT_TALK_PHRASES } from "@elija-os/core/kid/nightMode";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
  Check,
  GripVertical,
  Pencil,
  Eye,
  EyeOff,
  Moon,
  Plus,
  Trash2,

  ChevronLeft,
  Copy,
  Image as ImageIcon,
  ImageOff,
  LoaderCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { SmartInput } from "@/components/ui/smart-input";
import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { EditorCard } from "@/components/admin/symbols/editor/EditorCard";
import { FounderOnlyCard } from "@/components/admin/symbols/editor/FounderOnlyCard";

import { SurfaceCard } from "@/components/admin/symbols/ui/SurfaceCard";
import { Pill, PillButton } from "@/components/admin/symbols/ui/Pill";
import { UploadContentTypeDrawer } from "@/components/admin/symbols/UploadContentTypeDrawer";
import { layerClass } from "@elija-os/core/ui/layers";
import {
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerNestedRoot,
  DrawerTitle,
} from "@/components/ui/drawer";
import { PremiumActionButton } from "@/components/wallet/PremiumActionButton";
import { ImageModelPicker } from "@/components/admin/symbols/ImageModelPicker";
import { DEFAULT_IMAGE_MODEL_KEY, resolveImageModel } from "@elija-os/core/symbols/imageModels";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { TalkWordingCard } from "@/components/admin/talk/TalkWordingCard";
import { getTalkWordingMapFn } from "@/server/talkWording.functions";
import { interceptSandboxBlocked } from "@/lib/demo/sandboxBlockedIntercept";


import { IMAGE_ACCEPT_ATTRIBUTE } from "@elija-os/core/images/compressImage";
import {
  normalizeRenderStyle,
} from "@elija-os/core/symbols/renderStyle";

import { talkSlots, type TalkSymbolScope } from "@elija-os/core/talk/talkSymbols";
import { TALK_PAUSE_ACTIONS, TALK_PAUSE_AREA } from "@elija-os/core/talk/talkPauseActions";
import {
  deleteTalkPhraseFn,
  reorderTalkSlotsFn,
  setTalkSlotEnergyFn,
  setTalkSlotVisibilityFn,
} from "@/server/talkPrefs.functions";
import {
  deleteSpecialInterestFn,
  updateSpecialInterestFn,
} from "@/server/specialInterests.functions";


import { talkSlotDescription } from "@elija-os/core/talk/talkSlotDescriptions";
import type { TalkAreaId, TalkPhraseId } from "@elija-os/core/talk/talkBoard";
import { talkPhraseText } from "@elija-os/core/talk/talkUtterance";
import { focusPhraseText } from "@elija-os/core/kid/focusMode";
import { useImageUpload } from "@/lib/images/useImageUpload";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  assignTalkSymbolFn,
  createTalkSymbolUploadFn,
  deleteTalkSymbolFn,
  generateTalkSymbolFn,
  listTalkSymbolsFn,
  saveTalkSymbolFn,
  setTalkThemeFn,
} from "@/server/talkSymbols.functions";
import {
  getTalkVoiceStatusFn,
  recordTalkSentenceFn,
  repairTalkVoiceFn,
} from "@/server/voice.functions";



type Entry = {
  key: string;
  kind: "area" | "phrase" | "dynamic" | "custom" | "pause";
  areaId: string;
  symbolKey: string;
  glyph: string;
  /** Set for the family-fed places (food, people, topic). */
  label?: string | null;
  activeScope: TalkSymbolScope | null;
  activeUrl: string | null;
  altText: string | null;
  hasFamilyPicture: boolean;
  hasGlobalPicture: boolean;
  /** What lies in each drawer — shown side by side so nothing stays hidden. */
  familyUrl?: string | null;
  globalUrl?: string | null;
  /** Per theme (`"all"` = for every theme) what lies in the two drawers. */
  themePictures?: Record<
    string,
    {
      familyUrl: string | null;
      globalUrl: string | null;
      familyPath?: string | null;
      globalPath?: string | null;
    }
  >;
  /** Theme of the picture the child sees; null = a picture for every theme. */
  activeSetId?: string | null;
  activeMatchesTheme?: boolean;
  /** Hidden from the child's talker — nothing is deleted by this. */
  isHidden?: boolean;
  sortIndex?: number | null;
  /** Only for own sentences: the key behind `talk.custom.<key>`. */
  phraseKey?: string | null;
  /** Signed energy points this sentence books when the child taps it. */
  energyPoints?: number;
  energyDefault?: number;
  energyIsCustom?: boolean;

};


type Style = {
  label: string | null;
  designPrompt: string | null;
  designType: string | null;
  hardConstraints: string | null;
};

/** One picture world the talker may be pre-curated for. */
type Theme = {
  setId: string;
  name: string;
  visibility: "official" | "community" | "private";
  isActive: boolean;
  designPrompt: string | null;
  designType: string | null;
  hardConstraints: string | null;
};

type State = {
  isFounder: boolean;
  entries: Entry[];
  style?: Style;
  themes?: Theme[];
  activeSetId?: string | null;
  generalSetId?: string | null;
  talkThemeSetId?: string | null;
  followsGeneralTheme?: boolean;
};

type VoiceState = "ready" | "missing" | "building";
type VoiceStatus = {
  fixed: Record<string, VoiceState>;
  dynamic: Record<string, VoiceState>;
  /** The family's own sentences — they must never stay silent either. */
  custom?: Record<string, VoiceState>;
  total: number;
};



export function TalkSymbolsWorkbench({
  initialEditKey = null,
  onEditClosed,
  aboveOverlay = false,
}: {
  /** Another door: open straight into one sentence's existing edit drawer. */
  initialEditKey?: string | null;
  onEditClosed?: () => void;
  /** Stack drawers above a full-screen overlay (Focus editor door). */
  aboveOverlay?: boolean;
} = {}) {
  const { t, i18n } = useTranslation(["symbols", "live", "common"]);
  const locale = i18n.language?.startsWith("en") ? "en" : "de";
  const load = useServerFn(listTalkSymbolsFn);
  const createUpload = useServerFn(createTalkSymbolUploadFn);
  const saveSymbol = useServerFn(saveTalkSymbolFn);
  const removeSymbol = useServerFn(deleteTalkSymbolFn);
  const generate = useServerFn(generateTalkSymbolFn);
  const [imageModelKey, setImageModelKey] = useState<string>(DEFAULT_IMAGE_MODEL_KEY);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("elija.imageModel");
      if (stored) setImageModelKey(resolveImageModel(stored).key);
    } catch {
      /* storage blocked: keep default */
    }
  }, []);
  const chosenImageModel = resolveImageModel(imageModelKey);
  const repairVoice = useServerFn(repairTalkVoiceFn);
  const recordSentence = useServerFn(recordTalkSentenceFn);
  const assignSymbol = useServerFn(assignTalkSymbolFn);
  const saveTalkTheme = useServerFn(setTalkThemeFn);

  const imageUpload = useImageUpload();
  /* Talker Pro: hide/order change the screen on tap and reach the child live. */
  const board = useTalkBoardPrefs({
    failedMessage: t("live:adultMode.failed", { defaultValue: "Hat nicht geklappt. Bitte noch einmal." }),
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const [state, setState] = useState<State | null>(null);
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});
  
  /** Founder only: the scope chosen for ONE place, overriding the default. */
  const [scopeByKey, setScopeByKey] = useState<Record<string, TalkSymbolScope>>({});
  const [openArea, setOpenArea] = useState<string | null>(null);
  const [missingOnly, setMissingOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [freeKey, setFreeKey] = useState<string | null>(null);
  const [editKey, setEditKey] = useState<string | null>(initialEditKey);
  const [topicNames, setTopicNames] = useState<Record<string, string>>({});
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus | null>(null);
  const [voiceBuilding, setVoiceBuilding] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<{ entry: Entry; file: File } | null>(null);
  /**
   * Which picture world is being curated for ONE place. `"all"` is the picture
   * that counts in every world — the sensible default, because most places look
   * the same everywhere. Nothing here is mandatory: a world may stay empty.
   */
  const [themeByKey, setThemeByKey] = useState<Record<string, string>>({});
  /** Which place is currently picking an existing picture to reuse. */
  const [assignFor, setAssignFor] = useState<string | null>(null);

  /**
   * A place always starts on the family's own picture. The reach is decided per
   * place in its editor, so nothing can slip into the global standard by a
   * setting made once at the top of the list.
   */
  const defaultScope: TalkSymbolScope = "family";
  const scopeOf = (key: string): TalkSymbolScope => scopeByKey[key] ?? defaultScope;
  const ALL_THEMES = "all";
  const themeOf = (key: string): string => themeByKey[key] ?? ALL_THEMES;
  /** `null` = "for every theme"; that is what the server stores. */
  const themeIdOf = (key: string): string | null => {
    const value = themeOf(key);
    return value === ALL_THEMES ? null : value;
  };
  const themes = state?.themes ?? [];
  const activeTalkTheme = themes.find((theme) => theme.setId === state?.activeSetId) ?? null;
  const generalTheme = themes.find((theme) => theme.setId === state?.generalSetId) ?? null;
  const themeMeta = (themeKey: string): Theme | null =>
    themes.find((theme) => theme.setId === themeKey) ?? null;
  /** The picture lying in the chosen drawer of the chosen world. */
  const themeUrlOf = (entry: Entry, themeKey: string, scope: TalkSymbolScope): string | null => {
    const bucket = entry.themePictures?.[themeKey];
    if (!bucket) return null;
    return scope === "family" ? bucket.familyUrl : bucket.globalUrl;
  };
  /**
   * What a world REALLY holds, no matter which drawer is being edited: an own
   * picture of the family wins, otherwise the standard shows. Without this the
   * list said "Noch kein Bild" although a standard picture was right there.
   */
  const themeShown = (
    entry: Entry,
    themeKey: string,
  ): { url: string; scope: TalkSymbolScope } | null => {
    const bucket = entry.themePictures?.[themeKey];
    if (!bucket) return null;
    if (bucket.familyUrl) return { url: bucket.familyUrl, scope: "family" };
    if (bucket.globalUrl) return { url: bucket.globalUrl, scope: "global" };
    return null;
  };
  const hasThemePicture = (entry: Entry): boolean =>
    Boolean(themeUrlOf(entry, themeOf(entry.key), scopeOf(entry.key)));
  /** Every picture this place already has — the pool for assigning one again. */
  const existingPictures = (
    entry: Entry,
  ): Array<{ themeKey: string; scope: TalkSymbolScope; url: string; name: string }> => {
    const out: Array<{ themeKey: string; scope: TalkSymbolScope; url: string; name: string }> = [];
    const nameOf = (themeKey: string) =>
      themeKey === ALL_THEMES
        ? t("symbols:talk.themeAll", { defaultValue: "Für alle Bildwelten" })
        : (themeMeta(themeKey)?.name ?? themeKey);
    for (const [themeKey, bucket] of Object.entries(entry.themePictures ?? {})) {
      if (bucket.familyUrl) {
        out.push({ themeKey, scope: "family", url: bucket.familyUrl, name: nameOf(themeKey) });
      }
      if (bucket.globalUrl) {
        out.push({ themeKey, scope: "global", url: bucket.globalUrl, name: nameOf(themeKey) });
      }
    }
    return out;
  };


  const refresh = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const result = (await load({ data: { accessToken } })) as unknown as State;
    setState(result);
  }, [load]);

  /* Voice readiness is a separate, cheap read: it only looks up which clips
     exist, so opening this page never spends anything. */
  const readVoice = useServerFn(getTalkVoiceStatusFn);
  const refreshVoice = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const result = (await readVoice({ data: { accessToken, locale } })) as unknown as VoiceStatus;
      setVoiceStatus(result);
    } catch {
      setVoiceStatus(null);
    }
  }, [readVoice, locale]);

  /* The family's own formulations, so the board reads exactly like the child's
     tiles. Read-only: nothing is recorded here. */
  const [wordingMap, setWordingMap] = useState<Record<string, string>>({});
  const readWordings = useServerFn(getTalkWordingMapFn);
  const refreshWordings = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const result = (await readWordings({ data: { accessToken, locale } })) as unknown as {
        wordings?: Record<string, string>;
      };
      setWordingMap(result?.wordings ?? {});
    } catch {
      setWordingMap({});
    }
  }, [readWordings, locale]);
  /* ONE reload for the whole board: list, voice readiness and formulations run
     at the same time, so a change never costs two waits in a row. */
  const reloadAll = useCallback(async () => {
    await Promise.all([refresh(), refreshVoice(), refreshWordings()]);
  }, [refresh, refreshVoice, refreshWordings]);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  /**
   * The server already returns every place in board order — the fixed ones and
   * the family-fed ones (food, people, topic). Falling back to `talkSlots()`
   * only keeps the board visible while the first read is still running.
   */
  const entries = useMemo<Entry[]>(() => {
    if (state?.entries?.length) return state.entries;
    const fixed = talkSlots().map((slot) => ({
      key: slot.key,
      kind: slot.kind,
      areaId: slot.areaId,
      symbolKey: slot.symbolKey,
      glyph: slot.glyph,
      label: null,
      activeScope: null,
      activeUrl: null,
      altText: null,
      hasFamilyPicture: false,
      hasGlobalPicture: false,
    }));
    return [
      ...fixed,
      ...TALK_PAUSE_ACTIONS.map((action) => ({
        key: action.key,
        kind: "pause" as const,
        areaId: TALK_PAUSE_AREA,
        symbolKey: action.symbolKey,
        glyph: action.glyph,
        label: null,
        activeScope: null,
        activeUrl: null,
        altText: null,
        hasFamilyPicture: false,
        hasGlobalPicture: false,
      })),
    ];
  }, [state]);

  const areaLabel = (id: TalkAreaId | string) => t(`live:talk.area.${id}`, { defaultValue: id });

  const slotLabel = useCallback(
    (entry: Entry) => {
      if (entry.kind === "area") return areaLabel(entry.areaId);
      const ownLabel = talkTileLabel(board.slotPrefs[entry.key], locale, "");
      if (ownLabel) return ownLabel;
      if (entry.kind === "pause") {
        return t(`symbols:talk.pauseAction.${entry.key.slice("talk.pause.".length)}`, {
          defaultValue: entry.key,
        });
      }
      // The family's own formulation wins for list places, too.
      if (entry.kind === "dynamic") {
        // The day's own questions carry the same words the child hears.
        if (entry.key.startsWith("talk.autolog.")) {
          const kind = entry.key.slice("talk.autolog.".length);
          return t(`live:autolog.chip.${kind}`, { defaultValue: entry.label ?? kind });
        }
        return wordingMap[entry.key] ?? entry.label ?? entry.key;
      }
      // The family's own formulation wins, exactly as on the child's tile.
      return (
        wordingMap[entry.key] ??
        talkPhraseText(entry.key as TalkPhraseId, locale) ??
        (entry.key.startsWith("focus.") ? focusPhraseText(entry.key, locale) : null) ??
        entry.label ??
        entry.key
      );
    },
    // areaLabel is a thin t() wrapper; t is stable per language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, i18n.language, wordingMap, board.slotPrefs],
  );

  const areaEntries = useMemo(() => {
    const areas = entries.filter((e) => e.kind === "area");
    // The category tile deliberately borrows the Flow picture (first action).
    const pause = entries.find((e) => e.key === "talk.pause.flow");
    return pause
      ? [...areas, { ...pause, key: "talk.pause.area", kind: "area" as const }]
      : areas;
  }, [entries]);
  /* The live preference wins over the last server read, so a tap shows at once. */
  const hiddenOf = useCallback(
    (entry: Entry) => board.slotPrefs[entry.key]?.isHidden ?? entry.isHidden === true,
    [board.slotPrefs],
  );
  const placesOf = useCallback(
    (areaId: string) =>
      orderForMode(
        entries.filter((e) => e.areaId === areaId && e.kind !== "area"),
        board.slotPrefs,
        (e) => e.key,
        true,
      ),
    [entries, board.slotPrefs],
  );
  const missingCount = useMemo(() => entries.filter((e) => !e.activeUrl).length, [entries]);

  /* The full prompt, built the SAME way the server builds it, so what a parent
     copies into another tool cannot drift from what "Hier erstellen" sends. The
     look comes from the world being curated, not from the one switched on. */
  const [copied, setCopied] = useState(false);
  const styleFor = (entry: Entry): Style => {
    const chosen = themeMeta(themeOf(entry.key));
    if (chosen) {
      return {
        label: chosen.name,
        designPrompt: chosen.designPrompt,
        designType: chosen.designType,
        hardConstraints: chosen.hardConstraints,
      };
    }
    return (
      state?.style ?? { label: null, designPrompt: null, designType: null, hardConstraints: null }
    );
  };
  const promptFor = (entry: Entry) => {
    const style = styleFor(entry);
    return buildTalkImagePrompt({
      designPrompt: style.designPrompt ?? "",
      description: descriptionOf(entry).trim(),
      designType: normalizeRenderStyle(style.designType),
      hardConstraints: style.hardConstraints ?? null,
    });
  };


  async function copyPrompt(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }


  const needle = query.trim().toLowerCase();
  const visible = useMemo<Entry[]>(() => {
    if (needle.length > 0) {
      return entries.filter(
        (e) =>
          slotLabel(e).toLowerCase().includes(needle) ||
          areaLabel(e.areaId).toLowerCase().includes(needle),
      );
    }
    if (missingOnly) return entries.filter((e) => !e.activeUrl);
    if (openArea) {
      const area = areaEntries.find((e) => e.kind === "area" && e.areaId === openArea);
      return [...(area ? [area] : []), ...placesOf(openArea)];
    }
    return areaEntries;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needle, missingOnly, openArea, entries, areaEntries, placesOf, slotLabel]);

  const isBoardLevel = needle.length === 0 && !missingOnly && !openArea;
  const editing = editKey ? (entries.find((e) => e.key === editKey) ?? null) : null;

  const descriptionOf = (entry: Entry) =>
    descriptions[entry.key] ??
    entry.altText ??
    talkSlotDescription(entry.key, locale, entry.label ?? null);

  async function withToken<T>(run: (accessToken: string) => Promise<T>): Promise<void> {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) {
      toast.error(t("common:errors.sessionExpired", { defaultValue: "Sitzung abgelaufen" }));
      return;
    }
    const result = (await run(accessToken)) as unknown as State | undefined;
    if (result && Array.isArray((result as State).entries)) setState(result as State);
    else await refresh();
  }

  async function chooseTalkTheme(symbolSetId: string | null) {
    await withToken((accessToken) => saveTalkTheme({ data: { accessToken, symbolSetId } }));
  }

  async function handleUpload(
    slotKey: string,
    description: string,
    file: File | undefined,
    contentType: "ai_based" | "personal_photo",
  ) {
    if (!file) return;
    const scope = scopeOf(slotKey);
    await withToken(async (accessToken) => {
      let storagePath = "";
      const optimized = await imageUpload.upload({
        file,
        preset: "symbol",
        bucket: "symbol-assets",
        visibility: "private",
        requestTicket: async ({ fileName }) => {
          const ticket = (await createUpload({
            data: { accessToken, slotKey, scope, fileName },
          })) as unknown as { storagePath: string; token: string };
          storagePath = ticket.storagePath;
          return { storagePath: ticket.storagePath, token: ticket.token };
        },
      });
      if (!optimized) return undefined;
      return saveSymbol({
        data: {
          accessToken,
          slotKey,
          scope,
          symbolSetId: themeIdOf(slotKey),
          storagePath,
          altText: description.trim() || slotKey,
          contentType,
        },
      });

    });
    // Name what was actually saved: "for all families" must be visible.
    toast.success(
      t(scope === "global" ? "symbols:talk.savedGlobal" : "symbols:talk.savedFamily"),
    );

  }

  const [recordingKey, setRecordingKey] = useState<string | null>(null);
  const voiceStateOf = (entry: Entry): VoiceState | null => {
    if (recordingKey === entry.key) return "building";
    if (voiceBuilding && entry.kind !== "area") return "building";
    if (entry.kind === "phrase") return voiceStatus?.fixed[entry.key] ?? null;
    if (entry.kind === "dynamic") return voiceStatus?.dynamic[entry.key] ?? null;
    if (entry.kind === "custom") return voiceStatus?.custom?.[entry.key] ?? null;
    return null;
  };

  /** Record exactly this sentence — the only voice action a parent needs here. */
  async function recordOne(entry: Entry) {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) {
      toast.error(t("common:errors.sessionExpired", { defaultValue: "Sitzung abgelaufen" }));
      return;
    }
    setRecordingKey(entry.key);
    try {
      const result = (await recordSentence({
        data: { accessToken, locale, slotKey: entry.key },
      })) as unknown as VoiceStatus;
      setVoiceStatus(result);
      toast.success(
        t("symbols:talk.voiceRecordedOne", { defaultValue: "Stimme ist aufgenommen." }),
      );
    } catch (error) {
      // In the public demo the bear drawer explains this instead of an error.
      if (interceptSandboxBlocked(error)) return;
      if (error instanceof Error && error.message.includes("talk-sentence-unknown")) {
        toast.error(t("symbols:talk.voiceUnknown"));
        return;
      }
      throw error;
    } finally {
      setRecordingKey(null);
    }
  }


  async function repairMissingVoice() {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) {
      toast.error(t("common:errors.sessionExpired", { defaultValue: "Sitzung abgelaufen" }));
      return;
    }
    setVoiceBuilding(true);
    try {
      const result = (await repairVoice({ data: { accessToken, locale } })) as unknown as VoiceStatus;
      setVoiceStatus(result);
      toast.success(t("symbols:talk.voiceRepairDone"));
    } catch (error) {
      // In the public demo the bear drawer explains this instead of an error.
      if (!interceptSandboxBlocked(error)) throw error;

    } finally {
      setVoiceBuilding(false);
    }
  }


  /* Hiding, sorting, adding and deleting a talker sentence. Hiding never
     deletes: picture, sentence and recording stay, and a hidden food still
     counts in the food diary. */
  const setSlotEnergy = useServerFn(setTalkSlotEnergyFn);
  const setEnergy = useCallback(
    async (entry: Entry, points: number) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      try {
        await setSlotEnergy({
          data: { accessToken, slotKey: entry.key, points, scope: scopeOf(entry.key) },
        });
        await refresh();
      } catch {
        toast.error(
          t("symbols:talk.energySaveFailed", {
            defaultValue: "Die Wirkung konnte nicht gespeichert werden.",
          }),
        );
      }
    },
    [setSlotEnergy, refresh, scopeOf, t],
  );

  const setVisibility = useServerFn(setTalkSlotVisibilityFn);
  const reorderSlots = useServerFn(reorderTalkSlotsFn);
  const removePhrase = useServerFn(deleteTalkPhraseFn);
  const updateInterest = useServerFn(updateSpecialInterestFn);
  const deleteInterest = useServerFn(deleteSpecialInterestFn);

  async function runTalkWrite(run: (accessToken: string) => Promise<unknown>) {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) {
      toast.error(t("common:errors.sessionExpired", { defaultValue: "Sitzung abgelaufen" }));
      return;
    }
    try {
      await run(accessToken);
      notifyTalkPrefsChanged();
      await reloadAll();
    } catch (error) {
      // In the public demo the bear drawer explains this instead of an error.
      if (!interceptSandboxBlocked(error)) throw error;
    }
  }

  /* Founder standard edits keep the server path; the family's own board is instant. */
  const toggleHidden = (entry: Entry) =>
    scopeOf(entry.key) === "global"
      ? runTalkWrite((accessToken) =>
          setVisibility({
            data: { accessToken, slotKey: entry.key, scope: "global", hidden: !hiddenOf(entry) },
          }),
        )
      : board.setHidden(entry.key, !hiddenOf(entry));

  const onPlaceDragEnd = (event: DragEndEvent) => {
    if (!openArea || !event.over || event.active.id === event.over.id) return;
    const keys = placesOf(openArea).map((place) => place.key);
    void board.setOrder(moveKeyTo(keys, String(event.active.id), String(event.over.id)));
  };
  void reorderSlots;

  /* A theme is a place like any other: it is renamed and removed in its own
     editor, not in a second list with a different shape. Removing is soft, so
     the history stays and nothing vanishes under the child's finger. */
  const topicSlugOf = (entry: Entry) =>
    entry.areaId === "topic" && entry.key.startsWith("talk.topic.")
      ? entry.key.slice("talk.topic.".length)
      : null;

  const renameTopic = (entry: Entry, tag: string) => {
    const slug = topicSlugOf(entry);
    if (!slug) return Promise.resolve();
    return runTalkWrite((accessToken) =>
      updateInterest({ data: { accessToken, slug, tag } }),
    );
  };

  const deleteTopic = (entry: Entry) => {
    const slug = topicSlugOf(entry);
    if (!slug) return Promise.resolve();
    return runTalkWrite((accessToken) => deleteInterest({ data: { accessToken, slug } }));
  };

  const deleteCustom = (entry: Entry) =>
    runTalkWrite((accessToken) =>
      removePhrase({
        data: { accessToken, phraseKey: entry.phraseKey ?? "", scope: scopeOf(entry.key) },
      }),
    );



  return (

    <div className="space-y-4 pb-6">
      {/* Slim header strip: title + talker picture world in one calm row,
          instead of two large notice boxes. */}
      <div className="rounded-3xl border border-slate-300 bg-white/90 p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-slate-800" aria-hidden />
          <h2 className="min-w-0 flex-1 truncate text-lg font-bold text-slate-900">{t("symbols:talk.title")}</h2>
          {board.saving ? (
            <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-slate-700" aria-label={t("live:talk.pro.saving", { defaultValue: "Wird gespeichert" })} />
          ) : null}
        </div>
        <div className="hide-scrollbar mt-2 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-600">{t("symbols:talk.talkerThemeTitle")}</span>
          <AsyncButton size="sm" className="shrink-0" variant={state?.followsGeneralTheme ? "default" : "secondary"} onClick={() => chooseTalkTheme(null)}>
            {t("symbols:talk.followAppTheme")}
          </AsyncButton>
          {themes.map((theme) => (
            <AsyncButton
              key={theme.setId}
              size="sm"
              className="shrink-0"
              variant={!state?.followsGeneralTheme && state?.activeSetId === theme.setId ? "default" : "secondary"}
              onClick={() => chooseTalkTheme(theme.setId)}
            >
              {theme.name}
            </AsyncButton>
          ))}
        </div>
      </div>

      {/* Search + filter chips — the same rhythm as the activity library. */}
      <div className="space-y-2">
        <SurfaceCard className="flex items-center gap-2 px-3 py-0" tone="slateStrong">
          <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("symbols:talk.searchPlaceholder", { defaultValue: "Platz suchen" })}
            aria-label={t("symbols:talk.searchPlaceholder", { defaultValue: "Platz suchen" })}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-slate-800 outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("common:actions.clear", { defaultValue: "Leeren" })}
              className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </SurfaceCard>

        <div className="hide-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto whitespace-nowrap pb-1">
          <PillButton
            tone="deep"
            active={isBoardLevel}
            onClick={() => {
              setOpenArea(null);
              setMissingOnly(false);
              setQuery("");
            }}
          >
            {t("symbols:talk.filterAll", { defaultValue: "Alle Bereiche" })}
          </PillButton>
          <PillButton
            tone="deep"
            active={missingOnly}
            onClick={() => {
              setMissingOnly((prev) => !prev);
              setOpenArea(null);
              setQuery("");
            }}
          >
            <ImageOff className="mr-1 inline h-4 w-4" aria-hidden />
            {t("symbols:talk.filterMissing", { defaultValue: "Ohne Bild" })}
            <Count>{missingCount}</Count>
          </PillButton>
          {/* Whole-package action: it belongs to the board, not to one sentence. */}
          <PillButton tone="deep" onClick={() => void repairMissingVoice()}>
            {voiceBuilding ? (
              <LoaderCircle className="mr-1 inline h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Volume2 className="mr-1 inline h-4 w-4" aria-hidden />
            )}
            {t("symbols:talk.voiceRepair")}
          </PillButton>
          {areaEntries.map((area) => (
            <PillButton
              key={area.areaId}
              tone="deep"
              active={openArea === area.areaId && !missingOnly && needle.length === 0}
              onClick={() => {
                setOpenArea(area.areaId);
                setMissingOnly(false);
                setQuery("");
              }}
            >
              {areaLabel(area.areaId)}
              <Count>{placesOf(area.areaId).length}</Count>
            </PillButton>
          ))}
        </div>
      </div>

      {openArea && needle.length === 0 && !missingOnly ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpenArea(null)}
            className="min-h-11 px-3 text-base font-semibold text-white hover:text-white"
          >
            <ChevronLeft className="mr-1 h-4 w-4" aria-hidden />
            {t("symbols:talk.backToBoard", { defaultValue: "Alle Bereiche" })}
          </Button>
          {/* The path sits on the dark panel: light text, never slate. */}
          <p className="min-w-0 truncate text-base font-semibold text-white">
            {areaLabel(openArea)}
          </p>
          {board.saving ? (
            <LoaderCircle
              className="h-4 w-4 shrink-0 animate-spin text-white"
              aria-label={t("live:talk.pro.saving", { defaultValue: "Wird gespeichert" })}
            />
          ) : null}
          {(() => {
            const compactOn = board.slotPrefs[`area.${openArea}`]?.compactTiles === true;
            return (
              <button
                type="button"
                role="switch"
                aria-checked={compactOn}
                onClick={() => void board.setAreaCompact(openArea as TalkAreaId, !compactOn)}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 text-base font-semibold text-white"
              >
                <span className={`relative h-6 w-10 rounded-full transition ${compactOn ? "bg-emerald-400" : "bg-white/30"}`} aria-hidden>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${compactOn ? "left-[18px]" : "left-0.5"}`} />
                </span>
                {t("symbols:talk.compactTiles", { defaultValue: "Kleine Kacheln" })}
              </button>
            );
          })()}
          <AddTalkPhraseButton areaId={openArea} scope={defaultScope} onDone={async () => {
            await reloadAll();
          }} />
        </div>
      ) : null}


      {/* The board, mirrored: eight areas, then the places inside one area.
          While the first read runs, a scaffold stands in — an empty area reads
          like a bug, a scaffold reads like loading. */}
      <div className={`grid w-full min-w-0 max-w-full grid-cols-2 gap-3 overflow-x-hidden p-1 ${openArea && board.slotPrefs[`area.${openArea}`]?.compactTiles === true ? "sm:grid-cols-5 md:grid-cols-6" : "lg:grid-cols-4"}`}>
        {state === null && visible.length === 0
          ? Array.from({ length: 8 }).map((_, i) => (
              <SurfaceCard key={`talk-skeleton-${i}`} className="flex flex-col gap-2 p-3">
                <Skeleton className="aspect-square w-full rounded-2xl" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </SurfaceCard>
            ))
          : null}
        {(() => {
          const sortable = Boolean(openArea) && needle.length === 0 && !missingOnly;
          const tiles = visible.map((entry) => {
            const isPlace = entry.kind !== "area" && entry.kind !== "pause";
            const canHide = entry.key !== "talk.pause.area" && entry.kind !== "pause";
            const tile = (
              <BoardTile
                key={entry.key}
                entry={entry}
                title={slotLabel(entry)}
                caption={
                  entry.kind === "area" && isBoardLevel
                    ? t("symbols:talk.areaTile")
                    : entry.activeScope === "family"
                      ? t("symbols:talk.scopeFamily")
                      : entry.activeScope === "global"
                        ? t("symbols:talk.scopeGlobal")
                        : t("symbols:talk.scopePictogram")
                }
                onOpen={() => {
                  if (entry.kind === "area" && isBoardLevel) {
                    setOpenArea(entry.areaId);
                    return;
                  }
                  setEditKey(entry.key);
                }}
                onEdit={entry.key === "talk.pause.area" ? undefined : () => setEditKey(entry.key)}
                editLabel={t("symbols:talk.guidedEdit", { defaultValue: "Satz bearbeiten" })}
                hidden={hiddenOf(entry)}
                hiddenLabel={t("symbols:talk.hiddenBadge", { defaultValue: "Ausgeblendet" })}
                onToggleHidden={canHide ? () => void toggleHidden(entry) : undefined}
                toggleHiddenLabel={
                  hiddenOf(entry)
                    ? t("symbols:talk.show", { defaultValue: "Im Talker zeigen" })
                    : t("symbols:talk.hide", { defaultValue: "Vom Talker ausblenden" })
                }
                night={
                  entry.kind === "phrase" || entry.kind === "custom" || (entry.kind === "dynamic" && entry.areaId === "food")
                    ? (board.slotPrefs[entry.key]?.nightAvailable ??
                      (NIGHT_TALK_PHRASES as readonly string[]).includes(entry.key))
                    : undefined
                }
                nightLabel={t("symbols:talkNight.label")}
                onToggleNight={
                  entry.kind === "phrase" || entry.kind === "custom" || (entry.kind === "dynamic" && entry.areaId === "food")
                    ? () =>
                        void board.setNight(
                          entry.key,
                          !(board.slotPrefs[entry.key]?.nightAvailable ??
                            (NIGHT_TALK_PHRASES as readonly string[]).includes(entry.key)),
                        )
                    : undefined
                }
                onDelete={
                  entry.kind === "custom"
                    ? () => void deleteCustom(entry)
                    : topicSlugOf(entry)
                      ? () => void deleteTopic(entry)
                      : undefined
                }
                deleteLabel={
                  topicSlugOf(entry)
                    ? t("symbols:talk.deleteTopic", { defaultValue: "Thema entfernen" })
                    : t("symbols:talk.deletePhrase", { defaultValue: "Talker-Satz löschen" })
                }
              />
            );
            return sortable && isPlace ? (
              <SortablePlace key={entry.key} id={entry.key}>
                {tile}
              </SortablePlace>
            ) : (
              tile
            );
          });
          return sortable ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onPlaceDragEnd}>
              <SortableContext
                items={visible.filter((e) => e.kind !== "area" && e.kind !== "pause").map((e) => e.key)}
                strategy={rectSortingStrategy}
              >
                {tiles}
              </SortableContext>
            </DndContext>
          ) : (
            tiles
          );
        })()}
      </div>

      {openArea === "wish" && needle.length === 0 && !missingOnly ? (
        <>
        <h3 className="mt-6 text-base font-semibold text-slate-800">{t("symbols:talk.wishGridTitle")}</h3>
        <TalkWishProGrid
          prefs={board.slotPrefs}
          onSetHidden={(key, hidden) => void board.setHidden(key, hidden)}
          onReorder={(keys) => void board.setOrder(keys)}
          onSetNight={(key, available) => void board.setNight(key, available)}
        />
        </>
      ) : null}

      {visible.length === 0 ? (
        <SurfaceCard>
          <p className="text-base leading-relaxed text-slate-700">
            {t("symbols:talk.emptyResult", {
              defaultValue: "Hier gibt es gerade keinen Platz. Andere Auswahl probieren.",
            })}
          </p>
        </SurfaceCard>
      ) : null}



      {editing && editing.kind !== "area" && editing.kind !== "pause" && freeKey !== editing.key ? (
        <GuidedTalkPhraseCreator key={editing.key} open initialSlotKey={editing.key} initialArea={editing.areaId as TalkAreaId} fallbackText={editing.label ?? slotLabel(editing)} scope={scopeOf(editing.key)} onClose={() => { setEditKey(null); setFreeKey(null); onEditClosed?.(); }} onDone={reloadAll} onFreeMode={() => setFreeKey(editing.key)} />
      ) : null}
      <AdminConfigDrawer
        open={Boolean(editing && (editing.kind === "area" || editing.kind === "pause" || freeKey === editing.key))}
        nested
        contentClassName={aboveOverlay ? "pointer-events-auto z-[270]" : undefined}
        overlayClassName={aboveOverlay ? "pointer-events-auto z-[265]" : undefined}
        onOpenChange={(next) => { if (!next) { setEditKey(null); onEditClosed?.(); } }}
        title={editing ? slotLabel(editing) : t("symbols:talk.title")}
        description={editing ? areaLabel(editing.areaId) : undefined}
        tone="deep"
      >
          {editing ? (
              <div className="space-y-4">
                <EditorCard
                  icon={<ImageIcon className="h-4 w-4" aria-hidden />}
                  title={slotLabel(editing)}
                  hint={editing.activeScope === "family"
                    ? t("symbols:talk.scopeFamily")
                    : editing.activeScope === "global"
                      ? t("symbols:talk.scopeGlobal")
                      : t("symbols:talk.scopePictogram")}
                  tone="blue"
                >
                  <div className="flex items-center gap-3">
                  {editing.activeUrl ? (
                    <img
                      src={editing.activeUrl}
                      alt={editing.altText ?? ""}
                      loading="eager"
                      decoding="async"
                      className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                    />
                  ) : (
                    <UniversalIcon
                      source={{
                        kind: "routine",
                        symbol: editing.symbolKey,
                        fallbackGlyph: editing.glyph,
                      }}
                      size="lg"
                      className="shrink-0 text-slate-700"
                    />
                  )}
                  </div>
                </EditorCard>

                {editing.kind !== "area" && editing.kind !== "pause" ? (
                  <EditorCard
                    icon={<ImageIcon className="h-4 w-4" aria-hidden />}
                    title={t("symbols:talk.energyTitle", {
                      defaultValue: "Wirkung auf die Energie",
                    })}
                    hint={t("symbols:talk.energyHint", {
                      defaultValue:
                        "So viel zieht dieser Satz ab oder gibt dazu, wenn das Kind ihn sagt.",
                    })}
                    tone="blue"
                  >
                    <div className="flex flex-wrap gap-2">
                      {[-30, -18, -9, 0, 9, 18, 30].map((points) => (
                        <button
                          key={points}
                          type="button"
                          aria-pressed={(editing.energyPoints ?? 0) === points}
                          onClick={() => void setEnergy(editing, points)}
                          className={`focus-ring min-h-11 min-w-11 rounded-2xl border px-3 text-base font-semibold ${
                            (editing.energyPoints ?? 0) === points
                              ? "border-primary bg-primary/10 text-slate-900"
                              : "border-slate-300 bg-background text-slate-700"
                          }`}
                        >
                          {points === 0
                            ? t("symbols:talk.energyNone", { defaultValue: "nichts" })
                            : `${points > 0 ? "+" : "−"}${Math.abs(points)} %`}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-slate-700">
                      {editing.energyIsCustom
                        ? t("symbols:talk.energyCustom", {
                            defaultValue: "Eigene Einstellung dieser Familie.",
                          })
                        : t("symbols:talk.energyDefault", {
                            defaultValue: "Standardwert von Elija OS.",
                          })}
                    </p>
                  </EditorCard>
                ) : null}

                {/* Founder only: is THIS picture ours, or the standard every
                    family starts with? Decided per place, not once for all.
                    Both drawers are shown, so it is never a guess which picture
                    lies where — and which one the child actually sees. */}
                {state?.isFounder ? (
                  <FounderOnlyCard title={t("symbols:talk.scopeChoiceLabel")}>
                    <div className="flex flex-wrap gap-3">
                      {(["family", "global"] as const).map((value) => {
                        const url = themeUrlOf(editing, themeOf(editing.key), value);
                        const shown =
                          editing.activeScope === value
                          && (editing.activeSetId ?? ALL_THEMES) === themeOf(editing.key);

                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={scopeOf(editing.key) === value}
                            onClick={() =>
                              setScopeByKey((prev) => ({ ...prev, [editing.key]: value }))
                            }
                            className={`focus-ring flex min-h-11 items-center gap-3 rounded-2xl border p-2 text-left ${
                              scopeOf(editing.key) === value
                                ? "border-primary bg-primary/10"
                                : "border-slate-300 bg-background"
                            }`}
                          >
                            {url ? (
                              <img
                                src={url}
                                alt=""
                                className="h-12 w-12 shrink-0 rounded-xl object-cover"
                              />
                            ) : (
                              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted text-xs font-semibold uppercase text-slate-600">
                                {t("symbols:talk.scopeEmptyShort", { defaultValue: "leer" })}
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block text-base font-semibold text-slate-800">
                                {value === "global"
                                  ? t("symbols:talk.scopeChoiceGlobal")
                                  : t("symbols:talk.scopeChoiceFamily")}
                              </span>
                              <span className="block text-sm text-slate-700">
                                {url
                                  ? shown
                                    ? t("symbols:talk.scopeShownToChild", {
                                        defaultValue: "Das sieht das Kind",
                                      })
                                    : t("symbols:talk.scopeStored", {
                                        defaultValue: "Bild vorhanden",
                                      })
                                  : t("symbols:talk.scopeEmpty", {
                                      defaultValue: "Noch kein Bild",
                                    })}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-base leading-relaxed text-slate-700">
                      {scopeOf(editing.key) === "global"
                        ? t("symbols:talk.scopeChoiceGlobalHint")
                        : t("symbols:talk.scopeChoiceFamilyHint")}
                    </p>
                    {/* The family picture always wins. Without saying so, a new
                        standard looks like "nothing happened". */}
                    {scopeOf(editing.key) === "global"
                    && themeUrlOf(editing, themeOf(editing.key), "family") ? (
                      <div className="space-y-2">
                        <p className="text-base leading-relaxed text-slate-700">
                          {t("symbols:talk.scopeFamilyWinsHint", {
                            defaultValue:
                              "Für diesen Platz liegt ein eigenes Familienbild darüber. Das Kind sieht den Standard erst, wenn das eigene Bild entfernt ist.",
                          })}
                        </p>
                        <AsyncButton
                          variant="secondary"
                          onClick={async () => {
                            await withToken((accessToken) =>
                              removeSymbol({
                                data: {
                                  accessToken,
                                  slotKey: editing.key,
                                  scope: "family",
                                  symbolSetId: themeIdOf(editing.key),
                                },
                              }),
                            );
                          }}

                          successToast={t("symbols:talk.familyRemoved", {
                            defaultValue: "Eigenes Bild entfernt — der Standard wirkt wieder.",
                          })}
                        >
                          <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
                          {t("symbols:talk.removeFamilyPicture", {
                            defaultValue: "Eigenes Bild entfernen",
                          })}
                        </AsyncButton>
                      </div>
                    ) : null}
                  </FounderOnlyCard>
                ) : null}


                {/* A theme keeps its place when it is renamed: the short word on
                    the tile changes, the picture, sentence, voice and position
                    stay exactly where the child learned them. */}
                {topicSlugOf(editing) ? (
                  <EditorCard
                    icon={<ImageIcon className="h-4 w-4" aria-hidden />}
                    title={t("symbols:talk.topicNameLabel", { defaultValue: "Name des Themas" })}
                    hint={t("symbols:talk.topicNameHint", {
                      defaultValue:
                        "Das kurze Wort auf der Kachel. Der Platz bleibt beim Umbenennen gleich. Der gesprochene Satz und die Aufnahme bleiben erhalten – ändere sie oben, wenn sie zum neuen Namen passen sollen.",
                    })}
                    tone="blue"
                  >
                    <SmartInput
                      value={topicNames[editing.key] ?? editing.label ?? ""}
                      onChange={(next) =>
                        setTopicNames((prev) => ({ ...prev, [editing.key]: next }))
                      }
                      maxLength={60}
                      aria-label={t("symbols:talk.topicNameLabel", {
                        defaultValue: "Name des Themas",
                      })}
                    />
                    <AsyncButton
                      onClick={() =>
                        renameTopic(editing, (topicNames[editing.key] ?? editing.label ?? "").trim())
                      }
                      successToast={t("symbols:talk.topicRenamed", {
                        defaultValue: "Name gespeichert.",
                      })}
                    >
                      {t("symbols:talk.topicRename", { defaultValue: "Name speichern" })}
                    </AsyncButton>
                  </EditorCard>
                ) : null}

                {/* The sentence itself — the family's own words for this place. */}
                {editing.kind !== "area" && editing.kind !== "pause" ? (
                  <TalkWordingCard
                    phraseId={editing.key}
                    locale={locale}
                    scope={scopeOf(editing.key)}
                    fallbackText={editing.label ?? null}
                    onChanged={() => void refreshWordings()}
                    voiceState={
                      voiceStateOf(editing) === "ready"
                        ? "ready"
                        : voiceStateOf(editing) === "building"
                          ? "building"
                          : null
                    }
                    onRecord={() => recordOne(editing)}
                  />
                ) : null}

                {/* Which picture world is being curated. One picture per world,
                    none of them mandatory: the talker always shows SOME picture
                    (this world, else "for every world", else another world), so
                    switching the child's world can never empty a place. */}
                <EditorCard
                  icon={<ImageIcon className="h-4 w-4" aria-hidden />}
                  title={t("symbols:talk.themeTitle", { defaultValue: "Bild pro Bildwelt" })}
                  hint={t("symbols:talk.themeHint", {
                    defaultValue:
                      "Wähle die Bildwelt, für die du hier ein Bild hinterlegst. „Für alle Bildwelten“ gilt überall.",
                  })}
                  tone="blue"
                >
                  <div className="flex flex-wrap gap-3">
                    {[
                      { key: ALL_THEMES, name: t("symbols:talk.themeAll", { defaultValue: "Für alle Bildwelten" }), isActive: false },
                      ...themes.map((theme) => ({
                        key: theme.setId,
                        name: theme.name,
                        isActive: theme.isActive,
                      })),
                    ].map((option) => {
                      const shown = themeShown(editing, option.key);
                      const url = shown?.url ?? null;
                      const chosen = themeOf(editing.key) === option.key;
                      return (
                        <button
                          key={option.key}
                          type="button"
                          aria-pressed={chosen}
                          onClick={() =>
                            setThemeByKey((prev) => ({ ...prev, [editing.key]: option.key }))
                          }
                          className={`focus-ring flex min-h-11 items-center gap-3 rounded-2xl border p-2 text-left ${
                            chosen ? "border-primary bg-primary/10" : "border-slate-300 bg-background"
                          }`}
                        >
                          {url ? (
                            <img
                              src={url}
                              alt=""
                              loading="eager"
                              decoding="async"
                              className="h-12 w-12 shrink-0 rounded-xl object-cover"
                            />
                          ) : (
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted text-xs font-semibold uppercase text-slate-600">
                              {t("symbols:talk.scopeEmptyShort", { defaultValue: "leer" })}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block text-base font-semibold text-slate-800">
                              {option.name}
                            </span>
                            <span className="block text-sm text-slate-700">
                              {shown
                                ? shown.scope === "family"
                                  ? t("symbols:talk.originFamily", {
                                      defaultValue: "Eigenes Bild",
                                    })
                                  : t("symbols:talk.originGlobal", {
                                      defaultValue: "Standardbild",
                                    })
                                : t("symbols:talk.scopeEmpty", { defaultValue: "Noch kein Bild" })}
                              {state?.activeSetId === option.key
                                ? ` · ${t("symbols:talk.themeActiveTalker")}`
                                : state?.generalSetId === option.key
                                  ? ` · ${t("symbols:talk.themeActiveApp")}`
                                  : shown
                                    ? ` · ${t("symbols:talk.themeStoredInactive")}`
                                    : ""}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-base leading-relaxed text-slate-700">
                    {t("symbols:talk.themeOverrideHint", {
                      theme: activeTalkTheme?.name ?? "—",
                    })}
                  </p>

                  {/* A picture that already exists can simply be filed for the
                      chosen world too — no upload, no AI, no credits. */}
                  {existingPictures(editing).length > 0 ? (
                    <PillButton tone="deep" onClick={() => setAssignFor(editing.key)}>
                      <ImageIcon className="mr-1 inline h-4 w-4" aria-hidden />
                      {t("symbols:talk.assignExisting", {
                        defaultValue: "Vorhandenes Bild übernehmen",
                      })}
                    </PillButton>
                  ) : null}
                </EditorCard>

                {/* Part 1 of the prompt: what this picture SHOWS. */}

                <EditorCard
                  icon={<ImageIcon className="h-4 w-4" aria-hidden />}
                  title={t("symbols:talk.descriptionLabel")}
                  hint={t("symbols:talk.descriptionPlaceholder")}
                  tone="blue"
                >
                  <SmartInput
                    value={descriptionOf(editing)}
                    onChange={(next) =>
                      setDescriptions((prev) => ({ ...prev, [editing.key]: next }))
                    }
                    placeholder={t("symbols:talk.descriptionPlaceholder")}
                    aria-label={t("symbols:talk.descriptionLabel")}
                  />
                  {/* Part 2: the look of the world being curated — exactly like
                      the activity image workshop. */}
                  <p className="text-base leading-relaxed text-slate-700">
                    {t("symbols:talk.styleFrom", {
                      defaultValue: "Look: {{style}}",
                      style:
                        styleFor(editing).label ??
                        t("symbols:talk.styleDefault", { defaultValue: "aktiver Bildstil" }),
                    })}
                  </p>
                </EditorCard>


                {/* Door 1 — make it here. */}
                <EditorCard
                  icon={<img src="/elija-logo.png" alt="" className="h-5 w-5 rounded-full" />}
                  title={t("symbols:talk.doorInAppTitle", { defaultValue: "Hier erstellen" })}
                  tone="violet"
                >
                  <PremiumActionButton
                    action="symbol_generation"
                    priceFish={chosenImageModel.priceFish}
                    tier={chosenImageModel.tier}
                    disabled={descriptionOf(editing).trim().length < 3}
                    onClick={async () => {
                      await withToken((accessToken) =>
                        generate({
                          data: {
                            accessToken,
                            slotKey: editing.key,
                            scope: scopeOf(editing.key),
                            symbolSetId: themeIdOf(editing.key),
                            description: descriptionOf(editing).trim(),
                            modelKey: chosenImageModel.key,
                          },
                        }),
                      );

                    }}
                    successToast={t(
                      scopeOf(editing.key) === "global"
                        ? "symbols:talk.savedGlobal"
                        : "symbols:talk.savedFamily",
                    )}

                  >
                    {t("symbols:talk.generate")}
                  </PremiumActionButton>
                  <ImageModelPicker
                    value={chosenImageModel}
                    open={modelPickerOpen}
                    onOpenChange={setModelPickerOpen}
                    onChange={(key) => {
                      setImageModelKey(key);
                      try {
                        window.localStorage.setItem("elija.imageModel", key);
                      } catch {
                        /* ignore */
                      }
                    }}
                  />
                </EditorCard>

                {/* Door 2 — the full prompt for any other tool, or an upload. */}
                <EditorCard
                  icon={<Upload className="h-4 w-4" aria-hidden />}
                  title={t("symbols:talk.doorExternalTitle", { defaultValue: "Woanders erstellen und hochladen" })}
                  tone="green"
                >
                  <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-muted p-3 font-mono text-sm leading-relaxed text-foreground">
                    {promptFor(editing)}
                  </pre>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void copyPrompt(promptFor(editing))}
                      className="min-h-11"
                    >
                      {copied ? (
                        <Check className="mr-2 h-4 w-4" aria-hidden />
                      ) : (
                        <Copy className="mr-2 h-4 w-4" aria-hidden />
                      )}
                      {copied
                        ? t("symbols:talk.copied", { defaultValue: "Kopiert" })
                        : t("symbols:talk.copyPrompt", { defaultValue: "Text kopieren" })}
                    </Button>

                    <label className="focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 text-base font-semibold text-slate-700">
                      <Upload className="h-4 w-4" aria-hidden />
                      {t("symbols:talk.upload")}
                      <input
                        type="file"
                        accept={IMAGE_ACCEPT_ATTRIBUTE}
                        className="hidden"
                        disabled={imageUpload.busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                            if (file) setPendingUpload({ entry: editing, file });
                        }}
                      />
                    </label>

                    {/* Removing only clears the picture of the world shown
                        above; the other worlds keep theirs. */}
                    {hasThemePicture(editing) ? (
                      <AsyncButton
                        variant="ghost"
                        onClick={async () => {
                          await withToken((accessToken) =>
                            removeSymbol({
                              data: {
                                accessToken,
                                slotKey: editing.key,
                                scope: scopeOf(editing.key),
                                symbolSetId: themeIdOf(editing.key),
                              },
                            }),
                          );
                        }}
                        successToast={t("symbols:talk.removed")}
                      >
                        <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
                        {t("symbols:talk.reset")}
                      </AsyncButton>
                    ) : null}

                  </div>
                </EditorCard>

              </div>
          ) : null}
      </AdminConfigDrawer>

      {/* Reuse a picture this place already has for the world being curated. */}
      <DrawerNestedRoot
        open={Boolean(assignFor)}
        onOpenChange={(open) => !open && setAssignFor(null)}
      >
        <DrawerContent
          className={`${layerClass("uploadDeclaration", "content")} max-h-[80vh] border-0 bg-card text-card-foreground`}
        >
          <DrawerHeader className="px-4 pb-2 text-left">
            <DrawerTitle className="text-lg font-bold tracking-tight">
              {t("symbols:talk.assignExisting", {
                defaultValue: "Vorhandenes Bild übernehmen",
              })}
            </DrawerTitle>
            <DrawerDescription className="text-base leading-relaxed text-slate-700">
              {t("symbols:talk.assignHint", {
                defaultValue:
                  "Wähle ein Bild, das hier schon liegt. Es gilt dann auch für die gewählte Bildwelt — ohne neues Hochladen und ohne Guthaben.",
              })}
            </DrawerDescription>
          </DrawerHeader>
          <div className="grid grid-cols-2 gap-3 overflow-y-auto px-4 pb-6 sm:grid-cols-3">
            {(() => {
              const target = entries.find((entry) => entry.key === assignFor);
              if (!target) return null;
              return existingPictures(target).map((picture) => (
                <button
                  key={`${picture.themeKey}:${picture.scope}`}
                  type="button"
                  className="focus-ring rounded-2xl border border-slate-300 bg-background p-2 text-left"
                  onClick={() =>
                    void withToken(async (accessToken) => {
                      await assignSymbol({
                        data: {
                          accessToken,
                          slotKey: target.key,
                          from: {
                            scope: picture.scope,
                            symbolSetId:
                              picture.themeKey === ALL_THEMES ? null : picture.themeKey,
                          },
                          to: {
                            scope: scopeOf(target.key),
                            symbolSetId: themeIdOf(target.key),
                          },
                        },
                      });
                      setAssignFor(null);
                      toast.success(t("symbols:talk.assigned", { defaultValue: "Bild übernommen" }));
                    })
                  }
                >
                  <img
                    src={picture.url}
                    alt=""
                    loading="eager"
                    decoding="async"
                    className="aspect-square w-full rounded-xl object-cover"
                  />
                  <span className="mt-2 block text-sm font-semibold text-slate-800">
                    {picture.name}
                  </span>
                  <span className="block text-sm text-slate-700">
                    {picture.scope === "family"
                      ? t("symbols:talk.originFamily", { defaultValue: "Eigenes Bild" })
                      : t("symbols:talk.originGlobal", { defaultValue: "Standardbild" })}
                  </span>
                </button>
              ));
            })()}
          </div>
        </DrawerContent>
      </DrawerNestedRoot>

      <UploadContentTypeDrawer
        open={Boolean(pendingUpload)}
        onOpenChange={(open) => !open && setPendingUpload(null)}
        fileName={pendingUpload?.file.name ?? null}
        elevated
        onChoose={(contentType) => {
          const selected = pendingUpload;
          setPendingUpload(null);
          if (selected) void handleUpload(selected.entry.key, descriptionOf(selected.entry), selected.file, contentType);
        }}
      />
    </div>
  );
}

function Count({ children }: { children: React.ReactNode }) {
  return (
    <Pill size="sm" className="ml-1 min-w-5 justify-center px-1.5">{children}</Pill>
  );
}

/**
 * One own talker sentence, added inside an existing area. There are never new
 * areas: the eight places are the motor foundation of the board.
 */
function AddTalkPhraseButton({ areaId, scope, onDone }: { areaId: string; scope: TalkSymbolScope; onDone: () => Promise<void> }) {
  const { t } = useTranslation("symbols");
  const [open, setOpen] = useState(false);
  return <><Button variant="secondary" className="ml-auto min-h-11" onClick={() => setOpen(true)}><Plus className="mr-2 h-5 w-5" />{t("symbols:talk.addPhrase")}</Button>{open ? <GuidedTalkPhraseCreator open initialArea={areaId as TalkAreaId} scope={scope} onClose={() => setOpen(false)} onDone={onDone} /> : null}</>;
}

function BoardTile({
  entry,
  title,
  caption,
  onOpen,
  onEdit,
  editLabel,
  hidden,
  hiddenLabel,
  onToggleHidden,
  toggleHiddenLabel,
  onDelete,
  deleteLabel,
  night,
  nightLabel,
  onToggleNight,
}: {
  night?: boolean;
  nightLabel?: string;
  onToggleNight?: () => void;
  entry: Entry;
  title: string;
  caption: string;
  onOpen: () => void;
  onEdit?: () => void;
  editLabel: string;
  hidden?: boolean;
  hiddenLabel?: string;
  onToggleHidden?: () => void;
  toggleHiddenLabel?: string;
  onDelete?: () => void;
  deleteLabel?: string;
}) {
  const isArea = entry.kind === "area";
  const energy = entry.energyPoints ?? 0;
  /* The child's Pro tile (KidTile geometry) in a light skin: one card,
     picture with its own corners, label underneath, round handle + eye on top. */
  return (
    <div className="relative flex h-full w-full min-w-0 flex-col gap-2 rounded-3xl border-2 border-slate-200 bg-white p-3 text-center shadow-[0_10px_30px_-18px_rgba(15,23,42,0.45)]">
      <button type="button" onClick={onOpen} className="focus-ring flex w-full flex-col items-center gap-2 rounded-2xl text-center">
        <span className={`relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-slate-100 transition ${hidden ? "opacity-35 grayscale" : ""}`}>
          {entry.activeUrl ? (
            <img src={entry.activeUrl} alt={entry.altText ?? ""} loading="eager" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <UniversalIcon source={{ kind: "routine", symbol: entry.symbolKey, fallbackGlyph: entry.glyph }} size="lg" className="text-slate-700" />
          )}
          {!isArea && energy !== 0 ? (
            <span className={`absolute bottom-2 left-2 rounded-full px-2 py-0.5 text-sm font-bold ${energy > 0 ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"}`}>
              {energy > 0 ? "+" : "−"}
              {Math.abs(energy)} %
            </span>
          ) : null}
        </span>
        <span className="line-clamp-2 w-full break-words text-lg font-semibold leading-tight text-slate-900">{title}</span>
        <span className="block w-full truncate text-xs font-semibold uppercase tracking-wide text-slate-600">
          {hidden ? hiddenLabel : caption}
        </span>
      </button>
      {onToggleHidden ? (
        <button
          type="button"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onToggleHidden}
          aria-label={toggleHiddenLabel ?? ""}
          aria-pressed={hidden}
          title={toggleHiddenLabel}
          className="focus-ring absolute right-1 top-1 z-[3] grid h-11 w-11 place-items-center rounded-full border-2 border-slate-800 bg-white text-slate-900 shadow"
        >
          {hidden ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
        </button>
      ) : null}
      {onEdit || onDelete || onToggleNight ? (
        <div className="mt-auto flex items-center justify-center gap-2">
          {onEdit ? (
            <IconAction label={editLabel} onClick={onEdit}>
              <Pencil className="h-4 w-4" aria-hidden />
            </IconAction>
          ) : null}
          {onToggleNight ? (
            <button
              type="button"
              role="switch"
              aria-checked={night === true}
              aria-label={nightLabel}
              title={nightLabel}
              onClick={onToggleNight}
              className={`focus-ring grid h-11 w-11 place-items-center rounded-full border-2 ${night ? "border-indigo-300 bg-indigo-100 text-indigo-900" : "border-slate-200 bg-white text-slate-600"}`}
            >
              <Moon className="h-4 w-4" aria-hidden fill={night ? "currentColor" : "none"} />
            </button>
          ) : null}
          {onDelete ? (
            <IconAction label={deleteLabel ?? ""} onClick={onDelete}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </IconAction>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** A 44px square action — big enough for a thumb, quiet enough for a tile. */
function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="focus-ring grid h-11 w-11 place-items-center rounded-full border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
    >
      {children}
    </button>
  );
}

/** Drag wrapper for one place: dragging starts only at the round handle
 *  (like the child's Pro board), so the grid keeps native scrolling. */
function SortablePlace({ id, children }: { id: string; children: React.ReactNode }) {
  const { t } = useTranslation(["live"]);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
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
        aria-label={t("live:talk.pro.drag", { defaultValue: "Verschieben" })}
        className="focus-ring absolute left-1 top-1 z-[3] grid h-11 w-11 cursor-grab touch-none place-items-center rounded-full border-2 border-slate-800 bg-white text-slate-900 shadow active:cursor-grabbing"
      >
        <GripVertical className="h-5 w-5" aria-hidden />
      </button>
      {children}
    </div>
  );
}
