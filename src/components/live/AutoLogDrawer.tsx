/**
 * AutoLogDrawer — the bear asks one question, in the moment it still matters.
 *
 * This is NOT a form and not a second design: it is the talker. Same blue
 * surface, same big square pictures with one short word underneath, same tap
 * feel as the child's speaking board (`KidTile`), because what is logged here is
 * exactly what the child says. A parent sees the identical screen and can hand
 * the phone over or play the sentence with the speaker button.
 *
 * Pictures come from the talker's own curation (`talk.food.*`,
 * `talk.medicine.*`, `talk.autolog.*`), so a picture is maintained once, in the
 * "Sprechen" workbench, and shows up here for parent and child alike.
 *
 * With no `kind` the drawer opens one level higher (Brain +): the six questions
 * as tiles, exactly two levels, like the talker.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, Loader2, Plus, Volume2, VolumeX, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { autoLogPrompt, AUTOLOG_KINDS, type AutoLogKind } from "@elija-os/core/autolog/prompt";
import {
  classifyAutoLogFailure,
  shouldRetryAutoLogSave,
} from "@elija-os/core/autolog/saveFailure";
import { tileGapClass, tileGridClass } from "@elija-os/core/kid/tileDensity";
import { runTalkSpeak, talkSpeakingHoldMs } from "@elija-os/core/kid/talkPlayback";
import { talkAutoLogSlotKey } from "@elija-os/core/talk/talkSymbols";
import { autoLogTileCount } from "@elija-os/core/talk/autoLogTiles";
import { DRAWER_LAYERS, layerClass } from "@elija-os/core/ui/layers";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { KidTile } from "@/components/kid/KidTile";
import { TalkSpeakingWave } from "@/components/kid/TalkSpeakingWave";
import { TALK_DRAWER_CONTENT, TALK_NAV_BUTTON } from "@/components/kid/talkDrawerStyle";
import { SmartTextarea } from "@/components/ui/smart-input";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { Wheel, wheelRange } from "@/components/ui/wheel";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { requestDayLogReload } from "@/lib/dayLog/dayLogBus";
import { listAutoLogAnswersFn, listAutoLogOptionsFn, saveAutoLogAnswerFn } from "@/server/autolog.functions";
import { getTalkSymbolMapFn } from "@/server/talkSymbols.functions";
import { cn } from "@/lib/utils";

/** Stand-in until a picture is curated for the question in the talker. */
const KIND_GLYPH: Record<AutoLogKind, string> = {
  food: "🍽️",
  weight: "⚖️",
  medication: "💊",
  sleep: "🌙",
  bowel: "🚽",
  note: "✏️",
};

type AutoLogOption = { key: string; label: string; slotKey?: string | null; isDrink?: boolean; hidden?: boolean };
type PictureMap = Record<string, { url: string; altText: string }>;
const optionCache = new Map<string, AutoLogOption[]>();
let pictureCache: PictureMap | null = null;

export type AutoLogDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The question. `null` opens the question level first (Brain +). */
  kind: AutoLogKind | null;
  /** Activity the answers hang under; null for a free "Brain +" entry. */
  plannedDayItemId?: string | null;
  /** Shown as the second line: which activity is being talked about. */
  activityLabel?: string | null;
  /** Elija day the answers belong to; defaults to the family's live day. */
  dayKey?: string | null;
  /** Pictures per talker place. Fetched here when the surface has none. */
  pictures?: PictureMap;
  /**
   * When given, a speaker button appears and each answer is spoken. `state`
   * tells the caller whether the answer was just given ("on") or taken back
   * ("off"), so the child hears "Ich habe Pizza gegessen." or "Ich habe nicht
   * Pizza gegessen."
   */
  onSpeakOption?: (
    option: AutoLogOption,
    state: "on" | "off",
  ) => void | boolean | Promise<void | boolean>;

  /**
   * Kid mode: close the drawer by itself after this many quiet seconds, so the
   * child is never trapped in a question. `null` keeps it open.
   */
  idleCloseSeconds?: number | null;
  /** True when the child answers themselves (marks the entries as theirs). */
  fromChild?: boolean;
  /** Family default: speaker already on when a parent opens the drawer. */
  voiceDefault?: boolean;
  /** Called after every saved or withdrawn answer. */
  onAnswered?: () => void;
  /** Family switched the talker food area to small tiles. */
  compactFood?: boolean;
};

export function AutoLogDrawer({
  open,
  onOpenChange,
  kind,
  plannedDayItemId = null,
  activityLabel = null,
  dayKey = null,
  pictures,
  onSpeakOption,
  fromChild = false,
  voiceDefault = false,
  idleCloseSeconds = null,
  onAnswered,
  compactFood = false,
}: AutoLogDrawerProps) {
  const { t } = useTranslation(["live", "common"]);
  const loadOptions = useServerFn(listAutoLogOptionsFn);
  const saveAnswer = useServerFn(saveAutoLogAnswerFn);
  const loadAnswers = useServerFn(listAutoLogAnswersFn);
  const loadTalkPictures = useServerFn(getTalkSymbolMapFn);

  /** With no question given, the drawer starts on the question level. */
  const [chosenKind, setChosenKind] = useState<AutoLogKind | null>(kind);
  useEffect(() => {
    if (open) setChosenKind(kind);
  }, [open, kind]);
  const activeKind = chosenKind;
  const prompt = activeKind ? autoLogPrompt(activeKind) : null;
  const canGoBack = kind === null && activeKind !== null;
  /** The family's small-tiles choice for the talker food area also shapes the meal question. */
  const compactGrid = compactFood && activeKind === "food";

  const [options, setOptions] = useState<AutoLogOption[]>([]);
  const [full, setFull] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const pendingKeysRef = useRef<Set<string>>(new Set());
  const [failedKeys, setFailedKeys] = useState<Set<string>>(() => new Set());
  /* Which sentence is being said right now: the tile wears a green frame, the
     wave runs above, and nothing else can be tapped meanwhile. */
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  /** When the last answer landed — the quiet reassurance above "Fertig". */
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [voice, setVoice] = useState(voiceDefault);
  // The family setting is the starting point, not a lock — the button still wins.
  useEffect(() => {
    if (open) setVoice(voiceDefault);
  }, [open, voiceDefault]);
  const [whole, setWhole] = useState(18);
  const [fraction, setFraction] = useState(0);
  const [text, setText] = useState("");
  const [otherMode, setOtherMode] = useState(false);
  /** Every touch inside the drawer pushes the quiet auto-close further out. */
  const [touchTick, setTouchTick] = useState(0);
  const mounted = useRef(true);
  const voiceQueue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => () => void (mounted.current = false), []);

  /* The talker's own pictures. The kid view already carries them; the parent
     view did not — which is why parents saw letters instead of pictures. */
  const [ownPictures, setOwnPictures] = useState<PictureMap | null>(pictureCache);
  useEffect(() => {
    if (!open || pictures) return;
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const res = (await loadTalkPictures({ data: { accessToken } })) as {
          pictures?: PictureMap;
        };
        if (!cancelled) {
          pictureCache = res?.pictures ?? {};
          setOwnPictures(pictureCache);
        }
      } catch {
        /* No picture is never an error — the pictogram stands in. */
        if (!cancelled) setOwnPictures({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, pictures, loadTalkPictures]);
  const pictureMap = pictures ?? ownPictures ?? {};
  const picturesKnown = Boolean(pictures) || ownPictures !== null;

  useEffect(() => {
    if (!open) {
      setChosen([]);
      setSavedAt(null);
      setFull(false);
      setText("");
      setOtherMode(false);
      setPendingKeys(new Set());
      pendingKeysRef.current.clear();
      setFailedKeys(new Set());
      return;
    }
    if (prompt?.shape !== "tiles" || !activeKind) return;
    let cancelled = false;
    const cacheKey = `${activeKind}:${full ? "full" : "short"}`;
    const cached = optionCache.get(cacheKey);
    if (cached) {
      setOptions(cached);
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const res = (await loadOptions({ data: { accessToken, kind: activeKind, full } })) as {
          options: AutoLogOption[];
        };
        if (!cancelled) {
          const next = res.options ?? [];
          optionCache.set(cacheKey, next);
          setOptions(next);
        }
      } catch {
        // A failed list must not look like "the family has nothing" — say it.
        if (!cancelled) toast.error(t("live:autolog.loadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, activeKind, full, prompt?.shape, loadOptions, t]);

  /* The child is never trapped in a question: after a stretch of silence the
     drawer closes itself and the plan comes back. Any touch starts the wait
     over. */
  useEffect(() => {
    if (!open) return;
    const seconds = idleCloseSeconds ?? 0;
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => onOpenChange(false), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [open, idleCloseSeconds, onOpenChange, touchTick]);

  /* Entries made in the currently open window, per tile — the only ones a second tap takes back. */
  const sessionEntriesRef = useRef(new Map<string, string>());
  useEffect(() => {
    if (open) sessionEntriesRef.current = new Map();
  }, [open, activeKind, plannedDayItemId]);

  /* Open with what this card already holds: a blank drawer looked like
     "nothing saved", and tapping the same food again silently deleted it. */
  useEffect(() => {
    if (!open || (activeKind !== "food" && activeKind !== "medication")) return;
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const res = (await loadAnswers({
          data: { accessToken, kind: activeKind, dayKey: dayKey ?? undefined, plannedDayItemId },
        })) as { keys: string[] };
        if (cancelled || !mounted.current) return;
        setChosen((prev) => Array.from(new Set([...res.keys, ...prev])));
      } catch {
        /* Not knowing earlier answers is never an error — the question still works. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, activeKind, dayKey, plannedDayItemId, loadAnswers]);

  const send = useCallback(
    async (input: {
      optionKey?: string | null;
      valueNumeric?: number | null;
      valueText?: string | null;
      desired?: "on" | "off";
      entryId?: string | null;
    }) => {
      if (!activeKind) throw new Error("autolog-kind-missing");
      /* A sign-in that expired on the device (the iPad case) must not cost the
         answer: the very same call is repeated once with a fresh sign-in before
         anybody is told anything at all. */
      const attempt = async (forceRefresh: boolean) => {
        const accessToken = await getFreshAccessToken(forceRefresh ? { forceRefresh: true } : undefined);
        if (!accessToken) throw new Error("admin-auth-required");
        return (await saveAnswer({
          data: {
            accessToken,
            kind: activeKind,
            dayKey: dayKey ?? undefined,
            plannedDayItemId,
            optionKey: input.optionKey ?? null,
            valueNumeric: input.valueNumeric ?? null,
            valueText: input.valueText ?? null,
            fromChild,
            desired: input.desired ?? null,
            entryId: input.entryId ?? null,
          },
        })) as { state: "on" | "off"; entryId: string | null };
      };
      let res: { state: "on" | "off"; entryId: string | null };
      try {
        res = await attempt(false);
      } catch (error) {
        if (!shouldRetryAutoLogSave(error, 0)) throw error;
        res = await attempt(true);
      }
      // The plan shows the answer as a pill within the same breath.
      requestDayLogReload();
      if (mounted.current) setSavedAt(new Date());
      onAnswered?.();
      return res;
    },
    [activeKind, dayKey, fromChild, onAnswered, plannedDayItemId, saveAnswer],
  );

  /**
   * The honest sentence for a failure. The child never reads technique: in the
   * kid view nothing is shown and the answer simply stays untaken, so the next
   * tap tries again. The parent hears which of the two things happened.
   */
  const reportFailure = useCallback(
    (error: unknown, retry: () => void) => {
      if (fromChild) return;
      if (classifyAutoLogFailure(error) === "auth") {
        toast.error(t("live:autolog.signInAgain"), {
          action: {
            label: t("live:autolog.signInAgainAction"),
            onClick: () => window.location.reload(),
          },
        });
        return;
      }
      toast.error(t("live:autolog.saveFailed"), {
        action: { label: t("live:autolog.retry"), onClick: retry },
      });
    },
    [fromChild, t],
  );

  const tapTile = useCallback(
    (option: AutoLogOption) => {
      if (pendingKeysRef.current.has(option.key)) return;
      pendingKeysRef.current.add(option.key);
      /* Repeatable answers: only an entry made in this open window can be taken
         back by tapping again; an earlier answer of the day stays and a tap adds one more. */
      const madeHere = sessionEntriesRef.current.get(option.key) ?? null;
      const wasChosen = madeHere != null;
      /* Selection feedback is immediate. Waiting for the round-trip made a
         successful tap look ignored and discouraged the next food choice. */
      setChosen((prev) =>
        wasChosen
          ? prev.filter((key) => key !== option.key)
          : [...prev.filter((key) => key !== option.key), option.key],
      );
      setPendingKeys((prev) => new Set(prev).add(option.key));
      setFailedKeys((prev) => {
        const next = new Set(prev);
        next.delete(option.key);
        return next;
      });
      /* Speak right away with the intended answer. Waiting for the save made
         the talker silent whenever a save was slow or refused. */
      const intended: "on" | "off" = wasChosen ? "off" : "on";
      if ((voice || fromChild) && onSpeakOption) {
        voiceQueue.current = voiceQueue.current.then(async () => {
          if (mounted.current) setSpeakingKey(option.key);
          const started = Date.now();
          try {
            await runTalkSpeak(() => onSpeakOption(option, intended));
            const hold = talkSpeakingHoldMs(Date.now() - started);
            await new Promise((resolve) => setTimeout(resolve, hold));
          } catch {
            /* Voice failure never touches the answer. */
          } finally {
            if (mounted.current) setSpeakingKey(null);
          }
        });
      }
      void (async () => {
        try {
          let res: { state: "on" | "off"; entryId: string | null };
          try {
            res = await send({ optionKey: option.key, desired: intended, entryId: madeHere });
          } catch (first) {
            // One quiet second try before anyone is told anything.
            if (classifyAutoLogFailure(first) === "auth") throw first;
            res = await send({ optionKey: option.key, desired: intended, entryId: madeHere });
          }
          const state = res.state;
          if (state === "on" && res.entryId) sessionEntriesRef.current.set(option.key, res.entryId);
          else sessionEntriesRef.current.delete(option.key);
          if (mounted.current) {
            setChosen((prev) =>
              state === "on"
                ? [...prev.filter((k) => k !== option.key), option.key]
                : prev.filter((k) => k !== option.key),
            );
          }
        } catch (error) {
          if (mounted.current) {
            setChosen((prev) =>
              wasChosen
                ? [...prev.filter((key) => key !== option.key), option.key]
                : prev.filter((key) => key !== option.key),
            );
            setFailedKeys((prev) => new Set(prev).add(option.key));
          }
          reportFailure(error, () => tapTileRef.current?.(option));
        } finally {
          if (mounted.current) setPendingKeys((prev) => {
            const next = new Set(prev);
            next.delete(option.key);
            return next;
          });
          pendingKeysRef.current.delete(option.key);
        }
      })();
    },
    [chosen, fromChild, onSpeakOption, reportFailure, send, voice],
  );
  /* "Try again" repeats the very tap that failed — kept in a ref so the retry
     action never captures a stale callback. */
  const tapTileRef = useRef<typeof tapTile | null>(null);
  tapTileRef.current = tapTile;

  const saveNumber = useCallback(() => {
    setBusyKey("__value");
    void (async () => {
      try {
        await send({ valueNumeric: Math.round((whole + fraction / 1000) * 1000) / 1000 });
        if (mounted.current) onOpenChange(false);
      } catch (error) {
        reportFailure(error, saveNumberRef.current ?? (() => {}));
      } finally {
        if (mounted.current) setBusyKey(null);
      }
    })();
  }, [fraction, onOpenChange, reportFailure, send, whole]);

  const saveScale = useCallback(
    (value: number) => {
      setBusyKey(`scale-${value}`);
      void (async () => {
        try {
          await send({ valueNumeric: value });
          if (mounted.current) onOpenChange(false);
        } catch (error) {
          reportFailure(error, () => saveScaleRef.current?.(value));
        } finally {
          if (mounted.current) setBusyKey(null);
        }
      })();
    },
    [onOpenChange, reportFailure, send],
  );

  const saveText = useCallback(() => {
    const value = text.trim();
    if (!value) return;
    setBusyKey("__text");
    void (async () => {
      try {
        await send({ valueText: value });
        if (mounted.current) {
          setText("");
          onOpenChange(false);
        }
      } catch (error) {
        reportFailure(error, () => saveTextRef.current?.());
      } finally {
        if (mounted.current) setBusyKey(null);
      }
    })();
  }, [onOpenChange, reportFailure, send, text]);

  const saveOther = useCallback(() => {
    const value = text.trim();
    if (!value) return;
    setBusyKey("__other");
    void (async () => {
      try {
        const { state } = await send({ valueText: value });
        if (mounted.current) {
          setText("");
          setOtherMode(false);
        }
        /* Spoken exactly like a tapped picture: green frame, wave above, nothing
           else tappable and the same hard time limit — so there is no second
           speaking path where two voices could meet. */
        if ((voice || fromChild) && onSpeakOption) {
          if (mounted.current) setSpeakingKey("__other");
          const started = Date.now();
          await runTalkSpeak(() => onSpeakOption({ key: value, label: value }, state));
          const hold = talkSpeakingHoldMs(Date.now() - started);
          await new Promise((resolve) => setTimeout(resolve, hold));
          if (mounted.current) setSpeakingKey(null);
        }
      } catch (error) {
        reportFailure(error, () => saveOtherRef.current?.());
      } finally {
        if (mounted.current) {
          setBusyKey(null);
          setSpeakingKey(null);
        }
      }
    })();
  }, [fromChild, onSpeakOption, reportFailure, send, text, voice]);

  /* Same reason as the tile retry: the toast action must call the CURRENT
     handler, never the one that existed when the toast was created. */
  const saveNumberRef = useRef<(() => void) | null>(null);
  saveNumberRef.current = saveNumber;
  const saveScaleRef = useRef<((value: number) => void) | null>(null);
  saveScaleRef.current = saveScale;
  const saveTextRef = useRef<(() => void) | null>(null);
  saveTextRef.current = saveText;
  const saveOtherRef = useRef<(() => void) | null>(null);
  saveOtherRef.current = saveOther;

  const scaleSteps = activeKind === "sleep" ? [1, 2, 3, 4, 5, 6] : [1, 2, 3];

  /** The question level (Brain +): six places, exactly like a talker area. */
  const kindTiles = useMemo(
    () =>
      AUTOLOG_KINDS.map((entry) => ({
        kind: entry,
        label: t(`live:autolog.chip.${entry}`),
        slotKey: talkAutoLogSlotKey(entry),
        glyph: KIND_GLYPH[entry],
      })),
    [t],
  );

  const title = activeKind
    ? t(`live:autolog.question.${activeKind}`)
    : t("live:autolog.brainPlusTitle");
  /* The size of the pictures follows the REAL answers only. "Something else" is
     an extra door, never a reason to make four meals small and overwhelming. */
  const tileCount = activeKind ? autoLogTileCount(options.length) : kindTiles.length;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent
        overlayClassName={layerClass("autoLogAsk", "overlay")}
        /* The question must sit above the child's full-screen view AND above its
         * own dimmer — pinned as a number so no utility-class order can bury it
         * again (that is why the drawer was invisible before). */
        style={{ zIndex: DRAWER_LAYERS.autoLogAsk.content }}
        className={cn(
          TALK_DRAWER_CONTENT,
          "overflow-hidden px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          layerClass("autoLogAsk", "content"),
        )}
        onPointerDownCapture={() => setTouchTick((tick) => tick + 1)}
      >
        {/* The question is the headline: big, centred, spoken by the bear. */}
        <div className="flex shrink-0 items-center gap-2 pt-2">
          {canGoBack ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("common:back", { defaultValue: "Zurück" })}
              onClick={() => {
                setChosenKind(null);
                setChosen([]);
                setOtherMode(false);
                setText("");
              }}
              className={TALK_NAV_BUTTON}
            >
              <ChevronLeft className="h-7 w-7" aria-hidden />
            </Button>
          ) : (
            <span className="h-14 w-14" aria-hidden />
          )}
          <DrawerTitle className="flex-1 text-center text-2xl font-semibold text-elija-foreground sm:text-3xl">
            {title}
          </DrawerTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("common:close", { defaultValue: "Schließen" })}
            onClick={() => onOpenChange(false)}
            className={TALK_NAV_BUTTON}
          >
            <X className="h-7 w-7" aria-hidden />
          </Button>
        </div>
        {activeKind && activityLabel ? (
          <p className="shrink-0 pb-1 text-center text-base text-elija-foreground/80">
            {t("live:autolog.afterActivity", { label: activityLabel })}
          </p>
        ) : null}

        <TalkSpeakingWave
          active={Boolean(speakingKey)}
          label={t("live:talk.speaking", { defaultValue: "Wird gesprochen" })}
          className="shrink-0 pt-2"
        />

        <div className="mt-2 min-h-0 space-y-4 overflow-y-auto overscroll-contain px-1 pb-2">
          {/* Level 1 — which question (only when nothing was ticked off). */}
          {!activeKind ? (
            <div className={cn("grid", tileGridClass(kindTiles.length), tileGapClass(kindTiles.length))}>
              {kindTiles.map((tile) => (
                <KidTile
                  key={tile.kind}
                  label={tile.label}
                  count={kindTiles.length}
                  imageUrl={pictureMap[tile.slotKey]?.url ?? null}
                  pictureKnown={picturesKnown}
                  glyph={tile.glyph}
                  onClick={() => setChosenKind(tile.kind)}
                />
              ))}
            </div>
          ) : null}

          {prompt?.shape === "tiles" && otherMode ? (
            <div className="space-y-3">
              <TextDrawerField
                value={text}
                onChange={setText}
                label={t("live:autolog.otherLabel")}
                placeholder={t(`live:autolog.otherPlaceholder.${activeKind}`)}
                singleLine
                maxLength={120}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={saveOther}
                  disabled={Boolean(busyKey) || !text.trim()}
                  className="min-h-11 flex-1 rounded-full"
                >
                  {busyKey === "__other" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  ) : null}
                  {t("live:autolog.save")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setText("");
                    setOtherMode(false);
                  }}
                  disabled={Boolean(busyKey)}
                  className="min-h-11 rounded-full border-elija-line/70 bg-elija-panel text-elija-foreground hover:bg-elija-panel/80 hover:text-elija-foreground"
                >
                  {t("common:cancel")}
                </Button>
              </div>
            </div>
          ) : prompt?.shape === "tiles" ? (
            <>
              {loading && options.length === 0 ? (
                <div className={cn("grid", tileGridClass(4), tileGapClass(4))} aria-busy="true">
                  {[0, 1, 2, 3].map((slot) => (
                    <div key={slot} className="animate-pulse rounded-3xl border border-elija-line bg-elija-panel p-3">
                      <div className="aspect-square w-full rounded-2xl bg-elija-void/70" />
                      <div className="mx-auto mt-3 h-5 w-2/3 rounded-full bg-elija-line/70" />
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {options.length === 0 ? (
                    <p className="pb-3 text-center text-base text-elija-foreground/80">
                      {t("live:autolog.noOptions")}
                    </p>
                  ) : null}
                  <div className={cn("grid", tileGridClass(tileCount, compactGrid), tileGapClass(tileCount, compactGrid))}>
                    {options.map((option) => {
                      const picture = option.slotKey ? pictureMap[option.slotKey] : undefined;
                      const active = chosen.includes(option.key);
                      return (
                        <div key={option.key} className={cn(option.hidden && "opacity-55")} title={option.hidden ? t("live:autolog.hiddenTile") : undefined}>
                        <KidTile
                          label={option.label}
                          count={tileCount}
                          imageUrl={picture?.url ?? null}
                          pictureKnown={picturesKnown}
                          glyph={activeKind === "medication" ? "💊" : "🍽️"}
                          selected={active}
                          speaking={speakingKey === option.key}
                          busy={pendingKeys.has(option.key)}
                          failed={failedKeys.has(option.key)}
                          onClick={() => tapTile(option)}
                        />
                        </div>
                      );
                    })}
                    <KidTile
                      label={t("live:autolog.other")}
                      count={tileCount}
                      glyph="+"
                       disabled={false}
                      onClick={() => setOtherMode(true)}
                    />
                  </div>
                </>
              )}
            </>
          ) : null}

          {prompt?.shape === "number" ? (
            <div className="flex items-end justify-center gap-3 py-2">
              <Wheel
                options={wheelRange(3, 120, 1)}
                value={whole}
                onChange={setWhole}
                ariaLabel={t("live:autolog.wheel.kg")}
              />
              <span className="pb-4 text-base font-semibold text-elija-foreground">,</span>
              <Wheel
                options={wheelRange(0, 990, 10)}
                value={fraction}
                onChange={setFraction}
                loop
                format={(n) => String(n).padStart(3, "0")}
                ariaLabel={t("live:autolog.wheel.g")}
              />
              <span className="pb-4 text-base font-semibold text-elija-foreground">kg</span>
            </div>
          ) : null}

          {prompt?.shape === "scale" ? (
            <div className={cn("grid", tileGridClass(scaleSteps.length), tileGapClass(scaleSteps.length))}>
              {scaleSteps.map((step) => (
                <KidTile
                  key={step}
                  label={t(`live:autolog.scale.${activeKind}.${step}.label`)}
                  count={scaleSteps.length}
                  glyph={t(`live:autolog.scale.${activeKind}.${step}.emoji`)}
                  disabled={Boolean(busyKey)}
                  onClick={() => saveScale(step)}
                />
              ))}
            </div>
          ) : null}

          {prompt?.shape === "text" ? (
            <SmartTextarea
              value={text}
              onChange={(value) => setText(value)}
              label={t("live:autolog.noteLabel")}
              placeholder={t("live:autolog.notePlaceholder")}
              rows={4}
            />
          ) : null}
        </div>

        <div className="mt-2 flex shrink-0 flex-wrap items-center gap-2 pb-1">
          {/* The speaker button is the ONE difference of the parent view: in the
              kid view the child is always heard, so there is nothing to switch. */}
          {onSpeakOption && activeKind && !fromChild ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setVoice((on) => !on)}
              aria-pressed={voice}
              className="min-h-11 rounded-full border-elija-line/70 bg-elija-panel text-elija-foreground hover:bg-elija-panel/80 hover:text-elija-foreground"
            >
              {voice ? (
                <Volume2 className="mr-2 h-4 w-4" aria-hidden />
              ) : (
                <VolumeX className="mr-2 h-4 w-4" aria-hidden />
              )}
              {voice ? t("live:autolog.voiceOn") : t("live:autolog.voiceOff")}
            </Button>
          ) : null}
          {prompt?.shape === "tiles" && !full && !otherMode && !fromChild ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setFull(true)}
              className="min-h-11 rounded-full border-elija-line/70 bg-elija-panel text-elija-foreground hover:bg-elija-panel/80 hover:text-elija-foreground"
            >
              <Plus className="mr-2 h-4 w-4" aria-hidden />
              {t("live:autolog.showAll")}
            </Button>
          ) : null}
          {prompt?.shape === "number" ? (
            <Button
              type="button"
              onClick={saveNumber}
              disabled={Boolean(busyKey)}
              className="min-h-11 rounded-full"
            >
              {t("live:autolog.save")}
            </Button>
          ) : null}
          {prompt?.shape === "text" ? (
            <Button
              type="button"
              onClick={saveText}
              disabled={Boolean(busyKey) || !text.trim()}
              className="min-h-11 rounded-full"
            >
              {t("live:autolog.save")}
            </Button>
          ) : null}
        </div>

        {/* "Fertig" — every tap is already saved, but a choice needs an end.
            A full-width green bar in the thumb zone says both things at once:
            what is in, and that the family may leave. The X stays equal. */}
        {activeKind && prompt?.shape === "tiles" && !otherMode ? (
          <div className="mt-1 shrink-0 space-y-1 pb-1">
            {savedAt ? (
              <p className="text-center text-sm text-elija-foreground/80">
                {t("live:autolog.savedAt", {
                  time: savedAt.toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                })}
              </p>
            ) : null}
            <Button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={Boolean(busyKey) || Boolean(speakingKey)}
              className="min-h-14 w-full rounded-full bg-elija-safe text-lg font-semibold text-white hover:bg-elija-safe/90"
            >
              <Check className="mr-2 h-6 w-6" aria-hidden />
              {chosen.length > 0
                ? t("live:autolog.doneWithCount", { count: chosen.length })
                : t("live:autolog.done")}
            </Button>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
