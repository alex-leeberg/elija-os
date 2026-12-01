/**
 * Rows 3 + 4 of the Live control box: the permanent timer kill-switch and
 * the Kid View queue length ("X following activities").
 *
 * Both are family-level settings (`family_settings.kid_view_*`), so they
 * apply to today AND every future day until changed. Numbers are picked in
 * a Vaul drawer, never a popover. Both rows carry the Kid View symbol
 * (`Baby`) because they govern what the child sees.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Baby, Check, ChevronRight, Languages, LockKeyhole, Megaphone, Mic, Palette, TimerOff } from "lucide-react";

import {
  parseUpcomingCount,
  upcomingCountOptions,
  type KidUpcomingCount,
} from "@elija-os/core/kid/kidViewDisplay";
import {
  DEFAULT_KID_EXIT_HOLD,
  parseHoldSeconds,
  type KidExitDeviceClass,
} from "@elija-os/core/kid/kioskExitLock";
import { StateSwitch } from "@/components/admin/LiveControlToggle";
import { LiveControlRow } from "@/components/admin/LiveControlRow";
import { LiveVoiceRows } from "@/components/admin/LiveVoiceRows";
import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import {
  PARENT_BUTTON_MAX_LENGTH,
  defaultParentButtonText,
  resolveParentButton,
} from "@elija-os/core/talk/parentButton";
import {
  KidExitLockDrawer,
  holdShortLabel,
} from "@/components/admin/KidExitLockDrawer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useLiveState } from "@/lib/live/liveStateContext";
import { saveKidViewDisplaySettingsRpc } from "@/lib/live/liveStateRpc.functions";
import { cn } from "@/lib/utils";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { publishKidSettingsChanged } from "@/lib/live/kidSettingsChangeBus";

/** Kid View languages; add a row here when a new locale ships. */
const KID_LOCALES = [
  { code: "de", native: "Deutsch", flag: "🇩🇪" },
  { code: "en", native: "English", flag: "🇬🇧" },
] as const;
type KidLocaleCode = (typeof KID_LOCALES)[number]["code"];

type Translate = (key: string, options?: Record<string, unknown>) => string;

function countLabel(count: KidUpcomingCount, t: Translate) {
  if (count === "all") return t("planner:timeline.kidDisplay.upcomingLabelAll");
  return t("planner:timeline.kidDisplay.upcomingLabel", { count });
}


export type KidControlGroup = "look" | "language" | "safety" | "talk";

/** One themed group of Kid View controls; the light control drawer stacks them as cards. */
export function LiveKidDisplayRows({ group }: { group: KidControlGroup }) {
  const show = (g: KidControlGroup) => group === g;
  const { t: rawT, i18n } = useTranslation(["planner"]);
  const t = rawT as unknown as Translate;
  const locale = i18n.language?.startsWith("en") ? ("en" as const) : ("de" as const);
  const { liveKidViewSettings, refresh, familyId } = useLiveState();
  const saveDisplay = useServerFn(saveKidViewDisplaySettingsRpc);

  const [timersDisabled, setTimersDisabled] = useState<boolean | null>(null);
  const [upcoming, setUpcoming] = useState<KidUpcomingCount | null>(null);
  const [exitHold, setExitHold] = useState<{ phone: number; tablet: number } | null>(null);
  const [themeSwitcher, setThemeSwitcher] = useState<boolean | null>(null);
  const [kidLocale, setKidLocale] = useState<"de" | "en" | null | undefined>(undefined);
  const [tapOverride, setTapOverride] = useState<{ bear?: boolean; audio?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [exitLockOpen, setExitLockOpen] = useState(false);
  const [parentButtonOpen, setParentButtonOpen] = useState(false);
  const [parentEnabled, setParentEnabled] = useState<boolean | null>(null);
  const [parentText, setParentText] = useState<string | null>(null);
  const [parentIcon, setParentIcon] = useState<string | null>(null);
  const [localeOpen, setLocaleOpen] = useState(false);

  const effectiveParentButton = resolveParentButton(
    {
      enabled: parentEnabled ?? liveKidViewSettings?.parentButton?.enabled ?? true,
      text: parentText ?? liveKidViewSettings?.parentButton?.text ?? null,
      icon: parentIcon ?? liveKidViewSettings?.parentButton?.icon ?? null,
    },
    locale,
  );


  const effectiveTimersDisabled = timersDisabled ?? liveKidViewSettings?.timersDisabled ?? false;
  const effectiveThemeSwitcher =
    themeSwitcher ?? liveKidViewSettings?.themeSwitcherEnabled ?? true;
  const effectiveUpcoming: KidUpcomingCount =
    upcoming ?? parseUpcomingCount(liveKidViewSettings?.upcomingCount ?? null);
  const effectiveExitHold = exitHold ?? {
    phone: parseHoldSeconds(
      liveKidViewSettings?.exitHold?.phone,
      DEFAULT_KID_EXIT_HOLD.phone,
    ),
    tablet: parseHoldSeconds(
      liveKidViewSettings?.exitHold?.tablet,
      DEFAULT_KID_EXIT_HOLD.tablet,
    ),
  };


  const currentLocale: KidLocaleCode | null =
    kidLocale !== undefined ? kidLocale : ((liveKidViewSettings?.kidLocale as KidLocaleCode | null | undefined) ?? null);

  const persist = async (patch: {
    timersDisabled?: boolean;
    upcomingCount?: KidUpcomingCount;
    exitHoldPhone?: number;
    exitHoldTablet?: number;
    themeSwitcherEnabled?: boolean;
    kidLocale?: "de" | "en" | null;
    parentButtonEnabled?: boolean;
    parentButtonText?: string | null;
    parentButtonIcon?: string | null;
    parentTalkBearRequiresTap?: boolean;
    parentTalkAudioRequiresTap?: boolean;
  }) => {

    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error(t("planner:timeline.toast.notSignedIn"));
    await saveDisplay({ data: { accessToken, ...patch } });
    void publishKidSettingsChanged(familyId);
    await refresh();
  };

  return (
    <>
      {show("look") ? (<>
      {/* Picture style: a purely aesthetic choice, so the child owns it by
          default. Only themes that cover today's plan are ever offered. */}
      <LiveControlRow
        icon={<Palette className="h-5 w-5" />}
        title={t("planner:timeline.kidDisplay.themeSwitcherLabel")}
        hint={t("planner:timeline.kidDisplay.themeSwitcherHint")}
        control={
          <StateSwitch
            checked={effectiveThemeSwitcher}
            disabled={busy}
            ariaLabel={t("planner:timeline.kidDisplay.themeSwitcherLabel")}
            onLabel={t("planner:timeline.kidDisplay.on")}
            offLabel={t("planner:timeline.kidDisplay.off")}
            onCheckedChange={async (next) => {
              const prev = effectiveThemeSwitcher;
              setThemeSwitcher(next);
              setBusy(true);
              try {
                await persist({ themeSwitcherEnabled: next });
              } catch (err) {
                setThemeSwitcher(prev);
                toast.error(
                  err instanceof Error
                    ? err.message
                    : t("planner:timeline.kidDisplay.themeSwitcherFailed"),
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        }
      />



      </>) : null}

      {show("language") ? (
        <LiveControlRow
          icon={<Languages className="h-5 w-5" />}
          title={t("planner:timeline.kidDisplay.kidLocaleLabel")}
          hint={t("planner:timeline.kidDisplay.kidLocaleHint")}
          onClick={() => setLocaleOpen(true)}
          control={
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sm font-semibold text-sky-800">
                {currentLocale === null ? t("planner:timeline.kidDisplay.kidLocaleParentShort") : KID_LOCALES.find((l) => l.code === currentLocale)?.native}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </span>
          }
        />
      ) : null}
      {show("language") ? (
        <LightDrawerShell nested open={localeOpen} onOpenChange={setLocaleOpen} hue="blue" icon={Languages} title={t("planner:timeline.kidDisplay.kidLocaleLabel")} description={t("planner:timeline.kidDisplay.kidLocaleHint")}>
          <div className="mx-auto grid w-full max-w-3xl gap-2 px-4 pb-8 sm:px-6" role="radiogroup" aria-label={t("planner:timeline.kidDisplay.kidLocaleLabel")}>
            {([null, ...KID_LOCALES.map((l) => l.code)] as const).map((opt) => {
              const active = currentLocale === opt;
              const meta = KID_LOCALES.find((l) => l.code === opt);
              return (
                <button
                  key={String(opt)}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={busy}
                  onClick={async () => {
                    if (active) return;
                    const prev = currentLocale;
                    setKidLocale(opt);
                    setBusy(true);
                    try {
                      await persist({ kidLocale: opt });
                      setLocaleOpen(false);
                    } catch (err) {
                      setKidLocale(prev);
                      toast.error(err instanceof Error ? err.message : t("planner:timeline.kidDisplay.kidLocaleFailed"));
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-white px-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300",
                    active ? "border-sky-500 ring-2 ring-sky-400" : "border-slate-200",
                  )}
                >
                  <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-50 text-xl">{meta ? meta.flag : <Languages className="h-5 w-5 text-sky-700" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-slate-900">{meta ? meta.native : t("planner:timeline.kidDisplay.kidLocaleParent")}</span>
                    {meta ? null : <span className="block text-sm text-slate-700">{t("planner:timeline.kidDisplay.kidLocaleParentHint")}</span>}
                  </span>
                  {active ? <Check className="h-5 w-5 shrink-0 text-sky-700" aria-hidden /> : null}
                </button>
              );
            })}
          </div>
        </LightDrawerShell>
      ) : null}

      {show("talk") ? (<>
      {(["bear", "audio"] as const).map((kind) => {
        const stored =
          kind === "bear"
            ? liveKidViewSettings?.parentTalkTap?.bearRequiresTap
            : liveKidViewSettings?.parentTalkTap?.audioRequiresTap;
        const requiresTap = tapOverride[kind] ?? stored ?? false;
        const label = t(`planner:timeline.kidDisplay.parentTalk.${kind}Label`);
        return (
          <LiveControlRow
            key={kind}
            icon={kind === "bear" ? <Megaphone className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            title={label}
            hint={t(
              requiresTap
                ? "planner:timeline.kidDisplay.parentTalk.tapHint"
                : "planner:timeline.kidDisplay.parentTalk.directHint",
            )}
            control={
              <StateSwitch
                checked={!requiresTap}
                disabled={busy}
                ariaLabel={label}
                onLabel={t("planner:timeline.kidDisplay.parentTalk.direct")}
                offLabel={t("planner:timeline.kidDisplay.parentTalk.tap")}
                onCheckedChange={async (direct) => {
                  const next = !direct;
                  setTapOverride((o) => ({ ...o, [kind]: next }));
                  setBusy(true);
                  try {
                    await persist(
                      kind === "bear"
                        ? { parentTalkBearRequiresTap: next }
                        : { parentTalkAudioRequiresTap: next },
                    );
                  } catch (err) {
                    setTapOverride((o) => ({ ...o, [kind]: !next }));
                    toast.error(
                      err instanceof Error ? err.message : t("planner:timeline.kidDisplay.parentTalk.failed"),
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            }
          />
        );
      })}
      <LiveVoiceRows />
      </>) : null}

      {show("look") ? (<>
      <LiveControlRow
        icon={<TimerOff className="h-5 w-5" />}
        title={t("planner:timeline.kidDisplay.timersLabel")}
        hint={t("planner:timeline.kidDisplay.timersHint")}
        control={
          <StateSwitch
            checked={!effectiveTimersDisabled}
            disabled={busy}
            ariaLabel={t("planner:timeline.kidDisplay.timersLabel")}
            onLabel={t("planner:timeline.kidDisplay.on")}
            offLabel={t("planner:timeline.kidDisplay.off")}
            onCheckedChange={async (next) => {
              const nextDisabled = !next;
              const prev = effectiveTimersDisabled;
              setTimersDisabled(nextDisabled);
              setBusy(true);
              try {
                await persist({ timersDisabled: nextDisabled });
              } catch (err) {
                setTimersDisabled(prev);
                toast.error(
                  err instanceof Error
                    ? err.message
                    : t("planner:timeline.kidDisplay.timersFailed"),
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        }
      />


      <LiveControlRow
        icon={<Baby className="h-5 w-5" />}
        title={t("planner:timeline.kidDisplay.upcomingRowTitle")}
        hint={t("planner:timeline.kidDisplay.upcomingDescription")}
        onClick={() => setPickerOpen(true)}
        control={
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sm font-semibold text-sky-700">
              {effectiveUpcoming === "all"
                ? t("planner:timeline.kidDisplay.upcomingShortAll")
                : effectiveUpcoming}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          </span>
        }
      />


      </>) : null}

      {show("safety") ? (<>
      <LiveControlRow
        icon={<LockKeyhole className="h-5 w-5" />}
        title={t("planner:timeline.kidDisplay.exitLockRowTitle")}
        hint={t("planner:timeline.kidDisplay.exitLockHint")}
        onClick={() => setExitLockOpen(true)}
        control={
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sm font-semibold text-sky-700">
              {holdShortLabel(effectiveExitHold.phone, t)} ·{" "}
              {holdShortLabel(effectiveExitHold.tablet, t)}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          </span>
        }
      />

      {/* The child's own button in the rail. Not every child has a mum and a
          dad, so both the sentence and the picture belong to the family. */}
      <LiveControlRow
        icon={<LucideDynamicIcon name={effectiveParentButton.icon} className="h-5 w-5" />}
        title={t("planner:timeline.kidDisplay.parentButtonRowTitle")}
        hint={t("planner:timeline.kidDisplay.parentButtonHint")}
        onClick={() => setParentButtonOpen(true)}
        control={
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="max-w-[9rem] truncate rounded-full bg-sky-100 px-2.5 py-0.5 text-sm font-semibold text-sky-700">
              {effectiveParentButton.enabled
                ? effectiveParentButton.spokenText
                : t("planner:timeline.kidDisplay.off")}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
          </span>
        }
      />

      <LightDrawerShell nested open={parentButtonOpen} onOpenChange={setParentButtonOpen} hue="blue" iconNode={<span className="light-drawer-chip inline-flex h-14 w-14 items-center justify-center rounded-2xl"><LucideDynamicIcon name={effectiveParentButton.icon} className="h-7 w-7" /></span>} title={t("planner:timeline.kidDisplay.parentButtonTitle")} description={t("planner:timeline.kidDisplay.parentButtonDescription")}>
          <div className="mx-auto w-full max-w-3xl space-y-3 overflow-y-auto px-4 pb-8 sm:px-6">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-base font-semibold text-slate-700">
                {t("planner:timeline.kidDisplay.parentButtonEnabledLabel")}
              </span>
              <StateSwitch
                checked={effectiveParentButton.enabled}
                disabled={busy}
                ariaLabel={t("planner:timeline.kidDisplay.parentButtonEnabledLabel")}
                onLabel={t("planner:timeline.kidDisplay.on")}
                offLabel={t("planner:timeline.kidDisplay.off")}
                onCheckedChange={async (next) => {
                  const prev = effectiveParentButton.enabled;
                  setParentEnabled(next);
                  setBusy(true);
                  try {
                    await persist({ parentButtonEnabled: next });
                  } catch (err) {
                    setParentEnabled(prev);
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : t("planner:timeline.kidDisplay.parentButtonFailed"),
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-base font-semibold text-slate-700">
                {t("planner:timeline.kidDisplay.parentButtonTextLabel")}
              </span>
              <TextDrawerField
                singleLine
                maxLength={PARENT_BUTTON_MAX_LENGTH}
                disabled={busy}
                value={parentText ?? liveKidViewSettings?.parentButton?.text ?? ""}
                placeholder={defaultParentButtonText(locale)}
                title={t("planner:timeline.kidDisplay.parentButtonTextLabel")}
                onChange={(next) => setParentText(next)}
              />
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await persist({ parentButtonText: parentText ?? "" });
                    } catch (err) {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : t("planner:timeline.kidDisplay.parentButtonFailed"),
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="focus-ring min-h-11 rounded-full bg-sky-700 px-5 text-base font-semibold text-white disabled:opacity-60"
                >
                  {t("planner:timeline.kidDisplay.parentButtonSave")}
                </button>
              </div>
              <p className="text-base text-slate-700">
                {t("planner:timeline.kidDisplay.parentButtonPreview", {
                  text: effectiveParentButton.spokenText,
                })}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-base font-semibold text-slate-700">
                {t("planner:timeline.kidDisplay.parentButtonIconLabel")}
              </span>
              <IconPickerDrawer
                value={effectiveParentButton.icon}
                title={t("planner:timeline.kidDisplay.parentButtonIconLabel")}
                onChange={async (name) => {
                  const prev = effectiveParentButton.icon;
                  setParentIcon(name);
                  setBusy(true);
                  try {
                    await persist({ parentButtonIcon: name });
                  } catch (err) {
                    setParentIcon(prev);
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : t("planner:timeline.kidDisplay.parentButtonFailed"),
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </div>
          </div>
      </LightDrawerShell>

      <KidExitLockDrawer
        open={exitLockOpen}
        onOpenChange={setExitLockOpen}
        phone={effectiveExitHold.phone}
        tablet={effectiveExitHold.tablet}
        busy={busy}
        onSelect={async (device: KidExitDeviceClass, seconds: number) => {
          const prev = effectiveExitHold;
          const next = { ...prev, [device]: seconds };
          setExitHold(next);
          setBusy(true);
          try {
            await persist(
              device === "phone" ? { exitHoldPhone: seconds } : { exitHoldTablet: seconds },
            );
          } catch (err) {
            setExitHold(prev);
            toast.error(
              err instanceof Error
                ? err.message
                : t("planner:timeline.kidDisplay.exitLockFailed"),
            );
          } finally {
            setBusy(false);
          }
        }}
      />
      {/* iPad "Shake to Undo" can only be turned off in iPad settings. */}
      <p className="pt-3 text-base leading-relaxed text-slate-700">
        {t("planner:timeline.kidDisplay.shakeUndoHint")}
      </p>
      </>) : null}

      {show("look") ? (
      <LightDrawerShell nested open={pickerOpen} onOpenChange={setPickerOpen} hue="blue" icon={Baby} title={t("planner:timeline.kidDisplay.upcomingTitle")} description={t("planner:timeline.kidDisplay.upcomingDescription")}>
          <div className="mx-auto w-full max-w-3xl px-4 pb-8 sm:px-6">
            <ul className="grid gap-2" role="radiogroup" aria-label={t("planner:timeline.kidDisplay.upcomingTitle")}>
              {upcomingCountOptions().map((option) => {
                const active = option === effectiveUpcoming;
                const label =
                  option === "all"
                    ? t("planner:timeline.kidDisplay.upcomingAll")
                    : option === 0
                      ? t("planner:timeline.kidDisplay.upcomingOnlyCurrent")
                      : countLabel(option, t);
                return (
                  <li key={String(option)}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const prev = effectiveUpcoming;
                        setUpcoming(option);
                        setPickerOpen(false);
                        setBusy(true);
                        try {
                          await persist({ upcomingCount: option });
                        } catch (err) {
                          setUpcoming(prev);
                          toast.error(
                            err instanceof Error
                              ? err.message
                              : t("planner:timeline.kidDisplay.upcomingFailed"),
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      role="radio"
                      aria-checked={active}
                      className={cn(
                        "flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-white px-4 text-left text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 disabled:opacity-60",
                        active ? "border-sky-500 font-semibold text-slate-900 ring-2 ring-sky-400" : "border-slate-200 text-slate-800",
                      )}
                    >
                      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-50 text-base font-bold text-sky-800">{option === "all" ? "∞" : option}</span>
                      <span className="min-w-0 flex-1">{label}</span>
                      {active ? <Check className="h-5 w-5 shrink-0 text-sky-700" aria-hidden /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
      </LightDrawerShell>
      ) : null}
    </>
  );
}
