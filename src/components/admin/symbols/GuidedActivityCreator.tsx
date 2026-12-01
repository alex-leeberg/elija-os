import { previewElijaDeviceVoice } from "@/lib/audio/elijaAudio";
/**
 * GuidedActivityCreator — one question per screen for a NEW activity.
 *
 * Pure presentation over the shared activity editor: the workbench owns the
 * form, saving, voice and picture workshop and hands them in. Nothing here
 * writes to the server by itself, so guided and free mode can never drift.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Camera,
  Check,
  ImageIcon,
  Images,
  Layers,
  Loader2,
  Lightbulb,
  Play,
  Volume2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { BearBrandMark } from "@/components/branding/BearBrandMark";
import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { suggestFocusIcon } from "@elija-os/core/symbols/suggestFocusIcon";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { announcementFor, pictureDoorsFor, type PictureDoor } from "@elija-os/core/symbols/guidedPicture";

import { AsyncButton } from "@/components/ui/async-button";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { MultiThemeBatchDoneBanner } from "./MultiThemeBatchDoneBanner";
import { Switch } from "@/components/ui/switch";
import { useVisualViewportBox } from "@/hooks/useVisualViewportBox";
import { cn } from "@/lib/utils";
import { CHILD_CHOICE_MODES, type ChildChoiceMode } from "@elija-os/core/kid/childChoiceMode";
import {
  canAdvance,
  guidedProgress,
  guidedStepsFor,
  nextStep,
  prevStep,
  type GuidedStep,
} from "@elija-os/core/symbols/guidedCreate";
import { visiblePauseActionIds } from "@elija-os/core/talk/pauseActionVisibility";
import { TALK_PAUSE_ACTIONS } from "@elija-os/core/talk/talkPauseActions";
import { layerClass } from "@elija-os/core/ui/layers";

export type GuidedForm = {
  label: string;
  tags: string[];
  activityPrompt: string;
  childChoiceMode: ChildChoiceMode;
  flowChoiceReleased: boolean;
  focusIcon: string;
};

const BIG_BTN =
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-full px-6 text-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
export type GuidedTheme = {
  id: string;
  name: string;
  contentType: "ai_based" | "personal_photo";
  official: boolean;
  own: boolean;
  appActive: boolean;
  previews: string[];
  /** This activity's picture in that theme, when known. */
  pictureUrl: string | null;
};

const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/heic,image/heif";

const CARD = "rounded-3xl bg-white/95 p-5 text-slate-900 shadow-xl ring-1 ring-white/40 backdrop-blur";

export function GuidedActivityCreator({
  open,
  isFounder,
  initialStep = "name",
  form,
  onChange,
  created,
  imageUrl,
  founderAll,
  onFounderAll,
  categories,
  energy,
  picture,
  onFinish,
  onFreeMode,
  onClose,
  onDiscardCreated,
  resume,
  insertsIntoPlan = false,
  editing = false,
  batchCompletion,
}: {
  open: boolean;
  isFounder: boolean;
  initialStep?: GuidedStep;
  form: GuidedForm;
  onChange: (patch: Partial<GuidedForm>) => void;
  /** The activity already exists (silently saved for the picture step). */
  created: boolean;
  imageUrl: string | null;
  founderAll: boolean;
  onFounderAll: (all: boolean) => void;
  categories: ReactNode;
  energy: ReactNode;
  picture: {
    promptReady: boolean;
    busy: boolean;
    theme: GuidedTheme | null;
    themes: GuidedTheme[];
    onPickTheme: (id: string) => Promise<void>;
    onFile: (file: File) => void;
    onGenerate: () => Promise<void>;
    /** Draw this activity in several themes at once (workbench owns the jobs). */
    multi?: { themeCount: number; progress: { handled: number; total: number; running: boolean } | null; onOpen: () => Promise<void> } | null;
  };
  onFinish: () => Promise<void>;
  onFreeMode: () => void;
  /** Closing before anything was saved — the workbench keeps a local draft. */
  onClose: (step: GuidedStep) => void;
  onDiscardCreated: () => Promise<void>;
  resume?: { label: string; onContinue: () => void; onFresh: () => void } | null;
  /** Opened from Live: finishing also puts the activity into today. */
  insertsIntoPlan?: boolean;
  /** Re-opened on an existing activity: closing goes back to free mode, never discards. */
  editing?: boolean;
  batchCompletion?: {
    pictures: Array<{ setId: string; url: string | null }>;
    onDismiss: () => void;
    onView: () => void;
  };
}) {
  const { t, i18n } = useTranslation(["symbols", "live", "planner"]);
  const [themeOpen, setThemeOpen] = useState(false);
  const steps = useMemo(() => guidedStepsFor(isFounder), [isFounder]);
  const [step, setStep] = useState<GuidedStep>(initialStep);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const box = useVisualViewportBox(open);

  useEffect(() => {
    if (open) setStep(initialStep);
  }, [open, initialStep]);


  if (!open || typeof document === "undefined") return null;

  const index = steps.indexOf(step);
  const ready = canAdvance(step, form);
  const go = () => ready && setStep(nextStep(steps, step));
  const requestClose = () => (created && !editing ? setLeaveAsk(true) : onClose(step));

  const question = (key: string, hint?: string) => (
    <div className="space-y-2">
      <h2 className="text-3xl font-bold leading-tight text-white sm:text-4xl">{t(key)}</h2>
      {hint ? <p className="text-lg leading-relaxed text-sky-100">{t(hint)}</p> : null}
    </div>
  );

  let body: ReactNode = null;
  if (resume) {
    body = (
      <div className="space-y-6">
        {question("symbols:guided.resume.q")}
        <p className="text-lg text-sky-100">{t("symbols:guided.resume.hint", { label: resume.label })}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <button type="button" className={cn(BIG_BTN, "bg-white text-slate-900")} onClick={resume.onContinue}>
            {t("symbols:guided.resume.continue")}
          </button>
          <button type="button" className={cn(BIG_BTN, "bg-white/15 text-white")} onClick={resume.onFresh}>
            {t("symbols:guided.resume.fresh")}
          </button>
        </div>
      </div>
    );
  } else if (step === "name") {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.name.q", "symbols:guided.name.hint")}
        <TextDrawerField
          id="guided-activity-name"
          singleLine wrapPreview autoGrow
          value={form.label}
          onChange={(label) => {
            const automatic = !form.focusIcon || form.focusIcon === suggestFocusIcon("", form.label);
            onChange({ label, ...(!created && automatic ? { focusIcon: suggestFocusIcon("", label) } : {}) });
          }}
          onEnter={(label) => { if (canAdvance(step, { ...form, label })) setStep(nextStep(steps, step)); }}
          placeholder={t("symbols:guided.name.placeholder")}
          title={t("symbols:guided.name.q")}
          className="min-h-16 w-full rounded-lg bg-elija-foreground px-5 py-3 text-xl font-semibold text-elija-void placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
        {form.label.trim() ? <AnnouncePreview label={form.label} locale={i18n.language} /> : null}
      </div>
    );
  } else if (step === "founder") {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.founder.q", "symbols:guided.founder.hint")}
        <div className="space-y-3 rounded-3xl bg-violet-100 p-3 ring-2 ring-violet-300">
          {[false, true].map((all) => (
            <button
              key={String(all)}
              type="button"
              aria-pressed={founderAll === all}
              onClick={() => onFounderAll(all)}
              className={cn(
                "flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left",
                founderAll === all ? "bg-violet-700 text-white" : "bg-white text-slate-900",
              )}
            >
              <span>
                <span className="block text-lg font-bold">
                  {t(all ? "symbols:guided.founder.all" : "symbols:guided.founder.mine")}
                </span>
                <span className={cn("block text-base", founderAll === all ? "text-violet-100" : "text-slate-700")}>
                  {t(all ? "symbols:guided.founder.allHint" : "symbols:guided.founder.mineHint")}
                </span>
              </span>
              {founderAll === all ? <Check className="h-6 w-6 shrink-0" aria-hidden /> : null}
            </button>
          ))}
        </div>
      </div>
    );
  } else if (step === "categories") {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.categories.q", "symbols:guided.categories.hint")}
        <div className={CARD}>{categories}</div>
      </div>
    );
  } else if (step === "describe") {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.describe.q", "symbols:guided.describe.hint")}
        <TextDrawerField
          value={form.activityPrompt}
          onChange={(activityPrompt) => onChange({ activityPrompt })}
          wrapPreview autoGrow
          placeholder={t("symbols:guided.describe.placeholder")}
          title={t("symbols:guided.describe.q")}
          className="w-full rounded-lg bg-elija-foreground p-5 text-xl leading-relaxed text-elija-void placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p className="text-base italic text-sky-100">{t("symbols:guided.describe.example")}</p>
      </div>
    );
  } else if (step === "picture") {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.picture.q", "symbols:guided.picture.hint")}
        {picture.theme ? (
          <ThemeBox theme={picture.theme} onSwitch={() => setThemeOpen(true)} />
        ) : null}
        {imageUrl ? (
          <div className="mx-auto aspect-square w-full max-w-[16rem] overflow-hidden rounded-3xl bg-slate-100 ring-1 ring-white/30">
            <img src={imageUrl} alt="" className="h-full w-full object-cover" />
          </div>
        ) : null}
        {picture.promptReady || created ? (
          <PictureDoors
            contentType={picture.theme?.contentType ?? "ai_based"}
            hasImage={Boolean(imageUrl)}
            busy={picture.busy}
            onFile={picture.onFile}
            onGenerate={picture.onGenerate}
          />
        ) : (
          <p className="text-lg text-sky-100">{t("symbols:guided.picture.needPrompt")}</p>
        )}
        {picture.multi && picture.promptReady && picture.multi.themeCount > 1 ? (
          <MultiThemeDoor {...picture.multi} />
        ) : null}
        {imageUrl && picture.themes.length > 1 ? (
          <p className="flex items-start gap-2 rounded-2xl bg-white/10 p-4 text-base text-white">
            <Lightbulb className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            {t("symbols:guided.picture.otherThemesTip")}
          </p>
        ) : null}
      </div>
    );
  } else if (step === "feel") {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.feel.q", "planner:conceptEditor.feel.hint")}
        <div className={CARD}>{energy}</div>
      </div>
    );
  } else if (step === "choice") {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.choice.q")}
        <div className="grid gap-3 md:grid-cols-3">
          {CHILD_CHOICE_MODES.map((mode) => {
            const on = form.childChoiceMode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ childChoiceMode: mode })}
                className={cn(
                  "flex min-h-24 flex-col items-start gap-1 rounded-3xl p-5 text-left ring-2",
                  on ? "bg-white text-slate-900 ring-sky-300" : "bg-white/15 text-white ring-transparent",
                )}
              >
                <span className="flex w-full items-center justify-between text-lg font-bold">
                  {t(`symbols:guided.choice.${mode}`)}
                  {on ? <Check className="h-5 w-5" aria-hidden /> : null}
                </span>
                <span className={cn("text-base", on ? "text-slate-700" : "text-sky-100")}>
                  {t(`symbols:guided.choice.${mode}Hint`)}
                </span>
              </button>
            );
          })}
        </div>
        <PausePreview mode={form.childChoiceMode} />
        <div className="flex min-h-11 items-center justify-between gap-4 rounded-2xl bg-background p-5 text-foreground">
          <div>
            <p className="text-base font-semibold text-foreground">{t("symbols:iconPicker.focusLabel")}</p>
            <p className="text-sm text-muted-foreground">{t("symbols:iconPicker.focusHint")}</p>
          </div>
          <IconPickerDrawer
            value={form.focusIcon}
            allowClear
            title={t("symbols:iconPicker.focusLabel")}
            triggerClassName="h-12 w-12 shrink-0 rounded-full"
            onChange={(focusIcon) => onChange({ focusIcon: focusIcon || "message-circle" })}
          />
        </div>
        <div className={cn(CARD, "flex min-h-11 items-center justify-between gap-4")}>
          <div>
            <p className="text-base font-semibold text-slate-900">{t("symbols:flowChoice.label")}</p>
            <p className="text-sm text-slate-700">{t("symbols:flowChoice.hint")}</p>
          </div>
          <Switch
            checked={form.flowChoiceReleased}
            aria-label={t("symbols:flowChoice.label")}
            onCheckedChange={(checked) => onChange({ flowChoiceReleased: checked })}
          />
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-5">
        {question("symbols:guided.done.q")}
        <div className={cn(CARD, "flex items-center gap-4")}>
          <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-100">
            {imageUrl ? (
              <img src={imageUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <ImageIcon className="h-8 w-8 text-slate-500" aria-hidden />
            )}
          </span>
          <div className="min-w-0 space-y-1">
            <p className="truncate text-2xl font-bold text-slate-900">{form.label}</p>
            {form.tags.length ? <p className="text-base text-slate-700">{form.tags.join(" · ")}</p> : null}
            <p className="text-base text-slate-700">{t(`symbols:guided.choice.${form.childChoiceMode}`)}</p>
            {!imageUrl ? <p className="text-sm text-slate-600">{t("symbols:guided.done.noPicture")}</p> : null}
          </div>
        </div>
        <AsyncButton
          onClick={onFinish}
          errorToast={t("planner:conceptEditor.saveFailed")}
          className={cn(BIG_BTN, "w-full bg-white text-slate-900 hover:bg-sky-50")}
        >
          {t(insertsIntoPlan ? "symbols:guided.done.createInsert" : created ? "symbols:guided.done.save" : "symbols:guided.done.create")}
        </AsyncButton>
      </div>
    );
  }

  const skippable = step === "categories" || step === "describe" || step === "picture";

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) requestClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay
          className={cn("fixed inset-0 bg-app-chrome", layerClass("guidedCreate", "overlay"))}
        />
    <Dialog.Content
      aria-describedby={undefined}
      onOpenAutoFocus={(event) => {
        if (step !== "name" || resume) return;
        event.preventDefault();
        document.getElementById("guided-activity-name")?.focus();
      }}
      onEscapeKeyDown={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onPointerDownOutside={(event) => event.preventDefault()}
      onInteractOutside={(event) => event.preventDefault()}
      data-vaul-no-drag=""
      className={cn("pointer-events-auto fixed flex flex-col bg-app-chrome text-white", layerClass("guidedCreate", "content"))}
      style={{ top: box.top, left: box.left, width: "100%", height: box.height }}
    >
      {batchCompletion ? <MultiThemeBatchDoneBanner label={form.label} pictures={batchCompletion.pictures} onDismiss={batchCompletion.onDismiss} onView={() => { batchCompletion.onDismiss(); setStep("picture"); batchCompletion.onView(); }} /> : null}
      <Dialog.Title className="sr-only">{t("planner:conceptEditor.drawerTitleNew")}</Dialog.Title>
      <div className="h-1.5 w-full bg-white/10">
        <div
          className="h-full bg-sky-300 transition-[width] duration-300"
          style={{ width: `${Math.round(guidedProgress(steps, step) * 100)}%` }}
        />
      </div>
      <header className="sticky top-0 z-10 px-3 pt-2">
        <div className="flex items-center gap-2 rounded-3xl bg-app-raised/80 p-2 ring-1 ring-white/15 shadow-lg backdrop-blur-xl">
          {!resume ? (
            <div className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 p-1">
              <button
                type="button"
                disabled={index <= 0}
                onClick={() => setStep(prevStep(steps, step))}
                aria-label={t("symbols:guided.back")}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10 disabled:opacity-30"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
              <span className="min-w-10 text-center text-base font-semibold tabular-nums text-white" aria-label={t("symbols:guided.stepOf", { n: index + 1, total: steps.length })}>
                {index + 1}/{steps.length}
              </span>
              {step === "done" ? (
                <AsyncButton
                  onClick={onFinish}
                  errorToast={t("planner:conceptEditor.saveFailed")}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full bg-sky-300 px-4 text-base font-bold text-slate-950 hover:bg-sky-200"
                >
                  {t("symbols:guided.done.short")}
                  <Check className="h-5 w-5" aria-hidden />
                </AsyncButton>
              ) : (
                <button
                  type="button"
                  disabled={!ready}
                  onClick={go}
                  className="inline-flex h-11 items-center gap-1 rounded-full bg-sky-300 px-3 text-base font-bold text-slate-950 hover:bg-sky-200 disabled:opacity-40 sm:px-4"
                >
                  {t("symbols:guided.next")}
                  <ArrowRight className="h-5 w-5" aria-hidden />
                </button>
              )}
            </div>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col items-start overflow-hidden [mask-image:linear-gradient(to_right,black_85%,transparent)]">
            <button
              type="button"
              onClick={onFreeMode}
              className="block min-h-6 max-w-full truncate whitespace-nowrap px-1.5 text-left text-[0.8125rem] font-semibold text-white/75 underline-offset-4 hover:text-white hover:underline sm:text-sm"
            >
              {t("symbols:guided.freeMode")}
            </button>
            {skippable && !resume ? (
              <button
                type="button"
                onClick={() => setStep(nextStep(steps, step))}
                className="block min-h-6 max-w-full truncate whitespace-nowrap px-1.5 text-left text-[0.8125rem] font-semibold text-white/75 underline-offset-4 hover:text-white hover:underline sm:text-sm"
              >
                {t(step === "picture" ? "symbols:guided.later" : "symbols:guided.skip")}
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t("symbols:guided.close")}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-2xl px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">{body}</div>
      </main>

      <ThemeSwitcher
        open={themeOpen}
        onOpenChange={setThemeOpen}
        themes={picture.themes}
        currentId={picture.theme?.id ?? null}
        onPick={async (id) => {
          setThemeOpen(false);
          await picture.onPickTheme(id);
        }}
      />

      {leaveAsk ? (
        <div className="absolute inset-0 flex items-end justify-center bg-slate-950/60 p-4 sm:items-center">
          <div className={cn(CARD, "w-full max-w-md space-y-4")}>
            <p className="text-xl font-bold text-slate-900">{t("symbols:guided.leave.title")}</p>
            <p className="text-base text-slate-700">{t("symbols:guided.leave.desc")}</p>
            <AsyncButton onClick={onFinish} className={cn(BIG_BTN, "w-full bg-sky-600 text-white")}>
              {t("symbols:guided.leave.keep")}
            </AsyncButton>
            <AsyncButton
              onClick={onDiscardCreated}
              className={cn(BIG_BTN, "w-full bg-red-600 text-white hover:bg-red-700")}
            >
              {t("symbols:guided.leave.discard")}
            </AsyncButton>
            <button
              type="button"
              onClick={() => setLeaveAsk(false)}
              className={cn(BIG_BTN, "w-full bg-slate-100 text-slate-900")}
            >
              {t("symbols:guided.leave.stay")}
            </button>
          </div>
        </div>
      ) : null}
    </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** One calm line: what the bear will say, with an instant device preview. */
function AnnouncePreview({ label, locale }: { label: string; locale: string }) {
  const { t } = useTranslation("symbols");
  const text = announcementFor(label, locale);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const [played, setPlayed] = useState<string | null>(null);
  return (
    <div className="space-y-2 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
      <div className="flex items-center gap-3">
        <Volume2 className="h-6 w-6 shrink-0 text-white" aria-hidden />
        <p className="min-w-0 flex-1 text-base text-white">
          {t("symbols:guided.name.announce")} <strong>„{text}“</strong>
        </p>
        {canSpeak ? (
          <button
            type="button"
            onClick={() => {
              void previewElijaDeviceVoice(text, locale);
              setPlayed(text);
            }}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-4 text-sm font-semibold text-white hover:bg-white/25"
          >
            <Play className="h-4 w-4" aria-hidden />
            {t("symbols:guided.name.listen")}
          </button>
        ) : null}
      </div>
      {played === text ? (
        <p className="text-sm leading-relaxed text-sky-100" role="status">
          {t("symbols:guided.speechPreviewNote")}
        </p>
      ) : null}
    </div>
  );
}

function ThemeBox({ theme, onSwitch }: { theme: GuidedTheme; onSwitch: () => void }) {
  const { t } = useTranslation("symbols");
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-white/10 p-3 ring-1 ring-white/15">
      <div className="flex shrink-0 -space-x-3">
        {theme.previews.slice(0, 3).map((url) => (
          <img key={url} src={url} alt="" className="h-12 w-12 rounded-xl object-cover ring-2 ring-app-chrome" />
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-100">{t("symbols:guided.theme.active")}</p>
        <p className="line-clamp-2 text-lg font-bold leading-tight text-white">{theme.name}</p>
      </div>
      <button
        type="button"
        onClick={onSwitch}
        aria-label={t("symbols:guided.theme.switch")}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white/10 text-sm font-semibold text-white/90 hover:bg-white/20 sm:w-auto sm:px-4"
      >
        <ArrowLeftRight className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">{t("symbols:guided.theme.switch")}</span>
      </button>
    </div>
  );
}

function MultiThemeDoor({
  themeCount,
  progress,
  onOpen,
}: {
  themeCount: number;
  progress: { handled: number; total: number; running: boolean } | null;
  onOpen: () => Promise<void>;
}) {
  const { t } = useTranslation("symbols");
  const pct = progress && progress.total ? Math.round((progress.handled / progress.total) * 100) : 0;
  return (
    <AsyncButton
      onClick={onOpen}
      className="relative flex min-h-16 w-full items-center gap-3 overflow-hidden rounded-3xl bg-white/10 px-4 py-3 text-left text-white ring-1 ring-white/20 hover:bg-white/15"
    >
      {progress?.running ? (
        <span aria-hidden className="absolute inset-y-0 left-0 bg-sky-300/25 transition-[width] duration-700" style={{ width: `${pct}%` }} />
      ) : null}
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
        {progress?.running ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Layers className="h-5 w-5" aria-hidden />}
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-lg font-bold leading-tight">{t("symbols:guided.multi.door")}</span>
        <span className="block text-sm text-sky-100">
          {progress?.running
            ? t("symbols:guided.multi.doorRunning", { done: progress.handled, total: progress.total })
            : t("symbols:guided.multi.doorHint", { count: themeCount })}
        </span>
      </span>
    </AsyncButton>
  );
}

function PictureDoors({
  contentType,
  hasImage,
  busy,
  onFile,
  onGenerate,
}: {
  contentType: "ai_based" | "personal_photo";
  hasImage: boolean;
  busy: boolean;
  onFile: (file: File) => void;
  onGenerate: () => Promise<void>;
}) {
  const { t } = useTranslation("symbols");
  const { order, primary } = pictureDoorsFor(contentType);
  const style = (door: PictureDoor) =>
    cn(
      "inline-flex w-full items-center justify-center gap-2.5 rounded-full font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
      busy && "pointer-events-none opacity-50",
      primary.includes(door)
        ? door === order[0]
          ? "min-h-14 bg-sky-300 text-lg text-slate-950 hover:bg-sky-200"
          : "min-h-14 bg-white text-lg text-slate-900 hover:bg-sky-50"
        : "min-h-12 bg-white/10 text-base text-white ring-1 ring-white/20 hover:bg-white/20",
    );
  const fileInput = (capture: boolean) => (
    <input
      type="file"
      accept={IMAGE_ACCEPT}
      {...(capture ? { capture: "environment" as const } : {})}
      disabled={busy}
      className="sr-only"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onFile(file);
      }}
    />
  );
  return (
    <div className="space-y-3">
      {busy ? (
        <p className="flex items-center gap-2 text-base text-sky-100">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          {t("symbols:guided.picture.working")}
        </p>
      ) : null}
      {order.map((door) =>
        door === "camera" ? (
          <label key={door} className={cn(style(door), "cursor-pointer")}>
            <Camera className="h-5 w-5" aria-hidden />
            {t("symbols:guided.picture.camera")}
            {fileInput(true)}
          </label>
        ) : door === "library" ? (
          <label key={door} className={cn(style(door), "cursor-pointer")}>
            <Images className="h-5 w-5" aria-hidden />
            {t(
              hasImage
                ? "symbols:guided.picture.replace"
                : contentType === "personal_photo"
                  ? "symbols:guided.picture.library"
                  : "symbols:guided.picture.upload",
            )}
            {fileInput(false)}
          </label>
        ) : (
          <AsyncButton key={door} onClick={onGenerate} className={style(door)}>
            <BearBrandMark size={24} shape="circle" />
            {t("symbols:guided.picture.generate")}
          </AsyncButton>
        ),
      )}
    </div>
  );
}

function ThemeSwitcher({
  open,
  onOpenChange,
  themes,
  currentId,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  themes: GuidedTheme[];
  currentId: string | null;
  onPick: (id: string) => Promise<void>;
}) {
  const { t } = useTranslation("symbols");
  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent
        aria-describedby={undefined}
        className={cn("max-h-[85dvh] border-white/10 bg-app-chrome text-white", layerClass("stepEditor", "content"))}
        overlayClassName={layerClass("stepEditor", "overlay")}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="flex items-center justify-between gap-3 pt-1">
              <DrawerTitle className="min-w-0 text-2xl font-bold text-white">{t("symbols:guided.theme.title")}</DrawerTitle>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/20"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t("symbols:guided.themeDrawerBack")}
              </button>
            </div>
            <p className="text-base text-sky-100">{t("symbols:guided.theme.hint")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {themes.map((theme) => {
                const on = theme.id === currentId;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => void onPick(theme.id)}
                    className={cn(
                      "flex flex-col gap-3 rounded-3xl p-4 text-left ring-2 transition-colors",
                      on ? "bg-white text-slate-900 ring-sky-300" : "bg-white/10 text-white ring-white/10 hover:bg-white/15",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-lg font-bold">{theme.name}</span>
                      {on ? <Check className="h-5 w-5 shrink-0" aria-hidden /> : null}
                    </div>
                    <div className="flex gap-2">
                      {theme.pictureUrl ? (
                        <span className="relative">
                          <img src={theme.pictureUrl} alt="" className="h-16 w-16 rounded-2xl object-cover ring-2 ring-emerald-400" />
                          <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
                            <Check className="h-4 w-4" aria-hidden />
                          </span>
                        </span>
                      ) : null}
                      {theme.previews.slice(0, theme.pictureUrl ? 2 : 3).map((url) => (
                        <img key={url} src={url} alt="" className="h-16 w-16 rounded-2xl object-cover" />
                      ))}
                      {!theme.previews.length && !theme.pictureUrl ? (
                        <span className={cn("flex h-16 w-16 items-center justify-center rounded-2xl", on ? "bg-slate-100" : "bg-white/10")}>
                          <ImageIcon className="h-6 w-6" aria-hidden />
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {theme.appActive ? <Tag kind="active">{t("symbols:guided.theme.tagAppActive")}</Tag> : null}
                      {theme.official ? <Tag kind="official">{t("symbols:guided.theme.tagOfficial")}</Tag> : null}
                      {theme.own ? <Tag kind="own">{t("symbols:guided.theme.tagOwn")}</Tag> : null}
                      <Tag kind={theme.contentType === "personal_photo" ? "photo" : "neutral"}>
                        {t(theme.contentType === "personal_photo" ? "symbols:guided.theme.tagPhoto" : "symbols:guided.theme.tagAi")}
                      </Tag>
                      {theme.pictureUrl ? <Tag kind="picture">{t("symbols:guided.theme.tagHasPicture")}</Tag> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** Same colours as the Theme Store badges, so a tag means the same everywhere. */
const TAG_TONES = {
  active: "bg-primary text-primary-foreground",
  official: "bg-[var(--badge-official)] text-[var(--badge-official-fg)] ring-1 ring-inset ring-white/25",
  own: "bg-[var(--badge-private)] text-[var(--badge-private-fg)]",
  photo: "bg-amber-500 text-white",
  picture: "bg-emerald-600 text-white",
  neutral: "bg-slate-200 text-slate-800",
} as const;

function Tag({ kind, children }: { kind: keyof typeof TAG_TONES; children: ReactNode }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide",
        TAG_TONES[kind],
      )}
    >
      {children}
    </span>
  );
}

/** Mini replica of the child's Pause & Help screen for the chosen mode. */
function PausePreview({ mode }: { mode: ChildChoiceMode }) {
  const { t } = useTranslation(["symbols", "live"]);
  const ids = visiblePauseActionIds(mode, false);
  const label: Record<string, string> = {
    flow: t("live:kidControls.flow"),
    choice: t("live:kidChoice.veto"),
    delay: t("live:kidControls.later"),
    steps: t("live:microSteps.showMe"),
    talk: t("live:kidPause.talk"),
    parents: t("live:kidPause.parents"),
  };
  return (
    <div className="rounded-3xl bg-elija-void p-4 ring-1 ring-white/15">
      <p className="text-xs font-semibold uppercase tracking-wide text-sky-100">
        {t("symbols:guided.choice.preview")}
      </p>
      <p className="mt-1 text-center text-lg font-semibold text-white">{t("live:kidPause.title")}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TALK_PAUSE_ACTIONS.filter((a) => ids.includes(a.id)).map((a) => (
          <div
            key={a.id}
            className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-white/10 p-2 text-center"
          >
            <span className="text-2xl" aria-hidden>
              {a.glyph}
            </span>
            <span className="text-sm font-semibold text-white">{label[a.id]}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-sky-100">{t("symbols:guided.choice.hint")}</p>
    </div>
  );
}
