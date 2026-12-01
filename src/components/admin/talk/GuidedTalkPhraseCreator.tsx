import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Check, Copy, ImageIcon, Images, Loader2, MessageCircle, Moon, Play, RotateCcw, Settings2, Square, Upload, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AsyncButton } from "@/components/ui/async-button";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { Switch } from "@/components/ui/switch";
import { LightDrawerShell, LightDrawerCard } from "@/components/ui/light-drawer";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { BearBrandMark } from "@/components/branding/BearBrandMark";
import { TalkSpeakingWave } from "@/components/kid/TalkSpeakingWave";
import { MultiThemeBatchDrawer, type MultiThemeRow } from "@/components/admin/symbols/MultiThemeBatchDrawer";
import { MultiThemeBatchDoneBanner } from "@/components/admin/symbols/MultiThemeBatchDoneBanner";
import { useBatchCompletionBanner } from "@/hooks/useBatchCompletionBanner";
import { ImageModelPicker } from "@/components/admin/symbols/ImageModelPicker";
import { PremiumActionButton } from "@/components/wallet/PremiumActionButton";
import { useVisualViewportBox } from "@/hooks/useVisualViewportBox";
import { useImageUpload } from "@/lib/images/useImageUpload";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { notifyTalkPrefsChanged } from "@/lib/talk/useTalkBoardPrefs";
import { requestContentTranslation } from "@/lib/i18n/requestTranslation";
import { previewElijaClip, previewElijaDeviceVoice, stopElijaPreview } from "@/lib/audio/elijaAudio";
import { evictCachedClips } from "@/lib/voice/clipCache";
import { getTalkStudioFn, saveTalkStudioFn, discardTalkStudioFn, getTalkStudioVoiceFn, recordTalkStudioVoiceFn, restoreTalkStudioVoiceFn, talkStudioBatchFn } from "@/lib/talk/talkStudio.functions";
import { assignTalkSymbolFn, createTalkSymbolUploadFn, generateTalkSymbolFn, saveTalkSymbolFn } from "@/server/talkSymbols.functions";
import { TALK_BOARD, type TalkAreaId } from "@elija-os/core/talk/talkBoard";
import { TALK_STUDIO_STEPS, TALK_SENTENCE_STARTERS, canReadStudioJobs, resolveStudioThemePictureUrl, studioWordingReady, talkTileLabel } from "@elija-os/core/talk/talkStudio";
import { DEFAULT_IMAGE_MODEL_KEY, resolveImageModel } from "@elija-os/core/symbols/imageModels";
import { IMAGE_ACCEPT_ATTRIBUTE } from "@elija-os/core/images/compressImage";
import { cn } from "@/lib/utils";
import { layerClass } from "@elija-os/core/ui/layers";

type Data = Awaited<ReturnType<typeof getTalkStudioFn>>;
type Voice = Awaited<ReturnType<typeof getTalkStudioVoiceFn>>;
type Energy = -30 | -18 | -9 | 0 | 9 | 18 | 30;
const newKey = () => `talk.custom.studio-${crypto.randomUUID().replace(/-/g, "")}`;

/** Both doors use this four-step editor; it never writes plans or messages. */
export function GuidedTalkPhraseCreator({ open, onClose, onDone, initialSlotKey, initialArea = "body", fallbackText = "", scope = "family", onFreeMode, initialDuplicate = false }: {
  open: boolean; onClose: () => void; onDone?: () => void | Promise<void>;
  initialSlotKey?: string | null; initialArea?: TalkAreaId; fallbackText?: string;
  scope?: "family" | "global"; onFreeMode?: () => void; initialDuplicate?: boolean;
}) {
  const { t, i18n } = useTranslation(["symbols", "live", "common"]);
  const locale = i18n.language?.startsWith("en") ? "en" : "de";
  const load = useServerFn(getTalkStudioFn);
  const save = useServerFn(saveTalkStudioFn);
  const discard = useServerFn(discardTalkStudioFn);
  const loadVoice = useServerFn(getTalkStudioVoiceFn);
  const record = useServerFn(recordTalkStudioVoiceFn);
  const restore = useServerFn(restoreTalkStudioVoiceFn);
  const batch = useServerFn(talkStudioBatchFn);
  const generate = useServerFn(generateTalkSymbolFn);
  const createUpload = useServerFn(createTalkSymbolUploadFn);
  const saveImage = useServerFn(saveTalkSymbolFn);
  const assign = useServerFn(assignTalkSymbolFn);
  const upload = useImageUpload();
  const box = useVisualViewportBox(open);
  const [slotKey, setSlotKey] = useState(initialSlotKey ?? "");
  const [data, setData] = useState<Data | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [text, setText] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [areaId, setAreaId] = useState<TalkAreaId>(initialArea);
  const [night, setNight] = useState(false);
  const [energy, setEnergy] = useState<Energy>(0);
  const [themeId, setThemeId] = useState<string | null>(null);
  const [modelKey, setModelKey] = useState(DEFAULT_IMAGE_MODEL_KEY);
  const [modelOpen, setModelOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [jobs, setJobs] = useState<Array<{ setId: string; job: MultiThemeRow["job"] }>>([]);
  const completion = useBatchCompletionBanner(open ? slotKey : null, jobs);
  const [voice, setVoice] = useState<Voice | null>(null);
  const [pronunciation, setPronunciation] = useState("");
  const [speaker, setSpeaker] = useState<"child" | "bear">("child");
  const [playing, setPlaying] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [cloneFrom, setCloneFrom] = useState<string | null>(null);
  const drafted = useRef(false);
  const previewToken = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const effectiveScope = cloneFrom ? "family" : scope;
  const isNew = !initialSlotKey || Boolean(cloneFrom);
  const model = resolveImageModel(modelKey);
  const ready = studioWordingReady(text, label);
  const base = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error(t("common:errors.sessionExpired"));
    return { accessToken, slotKey, locale, scope: effectiveScope };
  }, [slotKey, locale, effectiveScope, t]);
  const stop = useCallback(() => { previewToken.current++; stopElijaPreview(); setPlaying(false); }, []);
  useEffect(() => () => { previewToken.current++; stopElijaPreview(); }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const key = initialSlotKey ?? newKey();
    setSlotKey(key);
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("session-expired");
        const result = await load({ data: { accessToken, slotKey: key, locale, scope, fallbackText } });
        if (cancelled) return;
        setData(result); setText(result.wording.activeText);
        if (initialDuplicate) { setCloneFrom(key); setSlotKey(newKey()); }
        setLabel(talkTileLabel(result.pref ?? undefined, locale, result.entry?.label || result.wording.activeText));
        setDescription(result.entry?.altText || result.wording.activeText);
        setAreaId((result.entry?.areaId as TalkAreaId | undefined) ?? initialArea);
        setNight(result.pref?.nightAvailable === true);
        const points = result.pref?.energyPoints;
        if (points === -30 || points === -18 || points === -9 || points === 0 || points === 9 || points === 18 || points === 30) setEnergy(points);
        setThemeId(result.state.activeSetId);
      } catch { if (!cancelled) setLoadFailed(true); }
    })();
    return () => { cancelled = true; };
  }, [open, initialSlotKey, initialArea, fallbackText, locale, load, scope, initialDuplicate]);

  const refreshPicture = async () => {
    const result = await load({ data: { ...await base(), fallbackText: text } });
    setData((old) => old ? { ...old, state: result.state, entry: result.entry, draftPictures: result.draftPictures } : result);
  };
  const persist = async (publish: boolean) => {
    if (!ready) throw new Error(t("symbols:talkStudio.invalid"));
    await save({ data: { ...await base(), text, label, areaId, night, energy, publish, duplicateFrom: cloneFrom } });
    drafted.current = true;
  };
  const ensureDraft = async () => {
    if (!isNew) return;
    const firstSave = !drafted.current;
    await persist(false);
    if (cloneFrom && firstSave) await refreshPicture();
  };
  useEffect(() => {
    if (step !== 2 || !text.trim()) return;
    let cancelled = false;
    void (async () => { try { const result = await loadVoice({ data: { ...await base(), text } }); if (!cancelled) { setVoice(result); if (!result.hasChildVoice) setSpeaker("bear"); } } catch { if (!cancelled) setVoice(null); } })();
    return () => { cancelled = true; stop(); };
  }, [step, base, loadVoice, text, stop]);

  const readJobs = useCallback(async () => {
    if (!canReadStudioJobs(Boolean(data), isNew, drafted.current, description)) return;
    const setIds = data?.state.themes.filter((theme) => theme.designType === "photo" || theme.designPrompt).map((theme) => theme.setId) ?? [];
    if (!setIds.length) return;
    const result = await batch({ data: { ...await base(), setIds, description, modelKey, start: false } });
    setJobs(result);
    if (result.some((r) => r.job?.status === "done")) await refreshPicture();
  }, [data?.state.themes, isNew, batch, base, description, modelKey]);
  useEffect(() => {
    if (!batchOpen && !jobs.some((j) => j.job?.status === "running")) return;
    const id = window.setInterval(() => { void readJobs().catch(() => undefined); }, 3000);
    return () => window.clearInterval(id);
  }, [batchOpen, jobs, readJobs]);

  const pictureBucket = data?.entry?.themePictures?.[themeId ?? "all"];
  const pictureUrl = data?.draftPictures?.[themeId ?? "all"] ?? pictureBucket?.familyUrl ?? pictureBucket?.globalUrl ?? data?.entry?.activeUrl ?? null;
  const themes = data?.state.themes ?? [];
  const selectedClip = voice?.clips.find((clip) => clip.speaker === speaker);
  const choosePicture = async (fromTheme: string, fromScope: "family" | "global") => {
    await ensureDraft();
    await assign({ data: { ...await base(), from: { scope: fromScope, symbolSetId: fromTheme === "all" ? null : fromTheme }, to: { scope: effectiveScope, symbolSetId: themeId } } });
    await refreshPicture(); setThemeOpen(false);
  };
  const doUpload = async (contentType: "ai_based" | "personal_photo") => {
    if (!file) return;
    await ensureDraft();
    const payload = await base();
    const result = await upload.upload({ file, preset: "symbol", bucket: "symbol-assets", visibility: "private", requestTicket: async ({ fileName }) => createUpload({ data: { ...payload, fileName } }) });
    if (!result) return;
    await saveImage({ data: { ...payload, symbolSetId: themeId, storagePath: result.path, altText: description || label, contentType } });
    await refreshPicture(); setFile(null);
  };
  const play = () => {
    if (playing) { stop(); return; }
    const mine = ++previewToken.current;
    setPlaying(true);
    const playback = selectedClip?.url ? previewElijaClip(selectedClip.url, text) : previewElijaDeviceVoice(text, locale);
    void playback.then((outcome) => { if (outcome === "failed") toast.error(t("symbols:voiceReRecord.recordError")); }).finally(() => { if (mine === previewToken.current) setPlaying(false); });
  };
  const startDuplicate = () => {
    stop(); setCloneFrom(slotKey); setSlotKey(newKey()); drafted.current = false;
    setStep(0); setVoice(null); setJobs([]);
  };
  const finish = async () => {
    stop(); await persist(true);
    if (locale === "de") requestContentTranslation([{ entityType: "talk_phrase", entityId: slotKey, field: "label", text }]);
    notifyTalkPrefsChanged(); window.dispatchEvent(new Event("elija:talk-studio-changed"));
    await onDone?.(); onClose();
  };

  if (!open) return null;
  return <Dialog.Root open onOpenChange={(next) => { if (!next) { stop(); setLeaveOpen(true); } }}>
    <Dialog.Portal>
      <Dialog.Overlay className={cn("fixed inset-0 bg-app-chrome/80", layerClass("talkStudio", "overlay"))} />
      <Dialog.Content aria-describedby={undefined} className={cn("fixed flex w-full flex-col overflow-hidden bg-app-chrome text-primary-foreground outline-none", layerClass("talkStudio", "content"))} style={{ top: box.top, left: box.left, height: box.height, width: "100%" }}>
        {!batchOpen ? <MultiThemeBatchDoneBanner label={label || text} pictures={completion.readySetIds.map((setId) => ({ setId, url: resolveStudioThemePictureUrl(data?.entry?.themePictures, data?.draftPictures, setId) ?? jobs.find((row) => row.setId === setId)?.job?.previews.find((preview) => preview.url)?.url ?? null }))} onDismiss={completion.dismiss} onView={() => { stop(); completion.dismiss(); setStep(1); setBatchOpen(true); }} /> : null}
        <div className="mx-auto flex w-full max-w-3xl shrink-0 items-center gap-3 px-5 py-4">
          <BearBrandMark size={44} outlined />
          <Dialog.Title className="min-w-0 flex-1 text-xl font-bold text-primary-foreground">{t(isNew ? "symbols:talkStudio.new" : "symbols:talkStudio.edit")}</Dialog.Title>
          {onFreeMode && !isNew ? <Button variant="ghost" size="icon" aria-label={t("symbols:talkStudio.free")} className="text-primary-foreground" onClick={() => { stop(); onFreeMode?.(); }}><Settings2 className="h-5 w-5" /></Button> : null}
          <Button variant="ghost" size="icon" aria-label={t("common:close")} className="text-primary-foreground" onClick={() => { stop(); setLeaveOpen(true); }}><X className="h-6 w-6" /></Button>
        </div>
        <nav aria-label={t("symbols:talkStudio.progress")} className="mx-auto grid w-full max-w-3xl grid-cols-4 gap-2 px-5 pb-3">
          {TALK_STUDIO_STEPS.map((id, index) => <Button key={id} variant={index === step ? "secondary" : "ghost"} disabled={index > 0 && !ready} aria-current={index === step ? "step" : undefined} className={cn("h-auto min-h-11 flex-col gap-1 px-1 py-2 text-sm", index !== step && "text-primary-foreground")} onClick={() => { stop(); setStep(index); }}><span className="font-bold">{index + 1}</span><span className="whitespace-normal">{t(`symbols:talkStudio.steps.${id}`)}</span></Button>)}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
          <div className="mx-auto max-w-3xl space-y-5">
            <h2 className="pt-3 text-3xl font-bold leading-tight text-primary-foreground">{t(`symbols:talkStudio.questions.${TALK_STUDIO_STEPS[step] ?? "wording"}`)}</h2>
            {!data ? <div className="py-10 text-primary-foreground" role="status">{loadFailed ? t("symbols:talkStudio.loadFailed") : <Loader2 className="h-7 w-7 animate-spin" />}</div> : <>
              {step === 0 ? <LightDrawerCard className="space-y-5">
                {!isNew ? <Button variant="secondary" onClick={startDuplicate}><Copy className="mr-2 h-5 w-5" />{t("symbols:talkStudio.duplicate")}</Button> : null}
                <TextDrawerField label={t("symbols:talkStudio.sentence")} singleLine wrapPreview autoGrow value={text} maxLength={120} onChange={(v) => { setText(v); if (!label || label === text) setLabel(v); if (!description || description === text) setDescription(v); }} />
                <div className="flex flex-wrap gap-2">{TALK_SENTENCE_STARTERS[locale].map((starter) => <Button key={starter} variant="secondary" onClick={() => { setText(starter); if (!description || description === text) setDescription(starter); }}>{starter}</Button>)}</div>
                <TextDrawerField label={t("symbols:talkStudio.tileLabel")} singleLine wrapPreview autoGrow maxLength={80} value={label} onChange={setLabel} />
                {data.wording.versions.length > 1 ? <details className="text-foreground"><summary className="min-h-11 cursor-pointer py-2 font-semibold">{t("symbols:talk.wordingVersions")}</summary><div className="space-y-2">{data.wording.versions.map((v) => <div key={v.id} className="flex items-center gap-2"><Button variant="secondary" className="h-auto min-h-11 flex-1 whitespace-normal text-left" onClick={() => setText(v.text)}>{v.text}</Button>{v.clipUrl ? <AsyncButton variant="ghost" size="icon" aria-label={t("symbols:talk.wordingPlay")} onClick={async () => { await previewElijaClip(v.clipUrl ?? "", v.text); }}><Play className="h-5 w-5" /></AsyncButton> : null}</div>)}</div></details> : null}
              </LightDrawerCard> : null}
              {step === 1 ? <LightDrawerCard className="space-y-5">
                <div className="flex items-center gap-4"><UniversalIcon source={{ kind: "routine", symbol: "MessageCircle" }} imageUrl={pictureUrl} size="lg" className="h-28 w-28 shrink-0 rounded-2xl" /><div className="min-w-0 flex-1"><p className="break-words text-xl font-bold text-foreground">{label}</p><Button variant="secondary" className="mt-2" onClick={() => setThemeOpen(true)}><ImageIcon className="mr-2 h-5 w-5" />{themes.find((theme) => theme.setId === themeId)?.name ?? t("symbols:talk.themeAll")}</Button></div></div>
                <TextDrawerField singleLine wrapPreview autoGrow label={t("symbols:talk.descriptionLabel")} value={description} maxLength={600} onChange={setDescription} />
                <PremiumActionButton action="symbol_generation" priceFish={model.priceFish} tier={model.tier} disabled={!ready || description.trim().length < 3} onClick={async () => { await ensureDraft(); await generate({ data: { ...await base(), symbolSetId: themeId, description, modelKey } }); await refreshPicture(); window.dispatchEvent(new Event("elija:talk-studio-changed")); }}><BearBrandMark size={24} outlined />{t("symbols:talk.generate")}</PremiumActionButton>
                <ImageModelPicker value={model} open={modelOpen} onOpenChange={setModelOpen} onChange={setModelKey} />
                <div className="grid gap-3 sm:grid-cols-2"><AsyncButton variant="secondary" disabled={!ready || description.trim().length < 3} onClick={async () => { setBatchOpen(true); await ensureDraft(); await readJobs(); }}><Images className="mr-2 h-5 w-5" />{t("symbols:talkStudio.multi")}</AsyncButton><Button variant="secondary" disabled={upload.busy} onClick={() => fileRef.current?.click()}><Upload className="mr-2 h-5 w-5" />{t("symbols:talk.upload")}</Button></div>
                <input ref={fileRef} type="file" className="hidden" accept={IMAGE_ACCEPT_ATTRIBUTE} onChange={(event) => { setFile(event.target.files?.[0] ?? null); event.target.value = ""; }} />
              </LightDrawerCard> : null}
              {step === 2 ? <LightDrawerCard className="space-y-5">
                <p className="text-xl font-semibold leading-relaxed text-foreground">{text}</p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("symbols:talkStudio.speaker")}><Button variant={speaker === "child" ? "default" : "secondary"} disabled={voice?.hasChildVoice === false} onClick={() => { stop(); setSpeaker("child"); }}>{t("symbols:talkStudio.child")}</Button><Button variant={speaker === "bear" ? "default" : "secondary"} onClick={() => { stop(); setSpeaker("bear"); }}>{t("symbols:talkStudio.bear")}</Button></div>
                {voice?.hasChildVoice === false ? <p className="text-base text-muted-foreground">{t("symbols:talkStudio.voiceMissing")}</p> : null}
                <AsyncButton variant="secondary" className="min-h-14 w-full text-lg" onClick={play}>{playing ? <Square className="mr-2 h-6 w-6" /> : <Play className="mr-2 h-6 w-6" />}{t(selectedClip?.url ? "symbols:talkStudio.listen" : "symbols:talkStudio.devicePreview")}</AsyncButton>
                <TalkSpeakingWave active={playing} label={t("live:talk.speaking")} />
                <TextDrawerField singleLine label={t("symbols:voiceReRecord.pronunciationLabel")} value={pronunciation} maxLength={120} onChange={setPronunciation} />
                <p className="text-base leading-relaxed text-muted-foreground">{t("symbols:talkStudio.pronunciationHint")}</p>
                <p className="text-base text-muted-foreground">{voice?.isFounder ? t("symbols:voiceReRecord.founderWarning") : t("symbols:voiceReRecord.fairUseRemaining", { remaining: voice?.fairUse.remaining ?? 10, limit: 10 })}</p>
                <AsyncButton disabled={!voice || (speaker === "child" && !voice.hasChildVoice) || (Boolean(selectedClip?.url) && !voice.fairUse.allowed)} onClick={async () => { stop(); const result = await record({ data: { ...await base(), text, speaker, pronunciation: pronunciation || null, overwrite: Boolean(selectedClip?.url) } }); await evictCachedClips(result.phraseKeys); setVoice(result.voice); window.dispatchEvent(new Event("elija:talk-studio-changed")); }} errorToast={t("symbols:voiceReRecord.recordError")}><Volume2 className="mr-2 h-5 w-5" />{t(selectedClip?.url ? "symbols:talk.voiceRecordAgain" : "symbols:talk.voiceRecordOne")}</AsyncButton>
                {selectedClip?.hasBackup ? <AsyncButton variant="ghost" onClick={async () => { stop(); const result = await restore({ data: { ...await base(), text, speaker } }); await evictCachedClips(result.phraseKeys); setVoice(result.voice); window.dispatchEvent(new Event("elija:talk-studio-changed")); }}><RotateCcw className="mr-2 h-5 w-5" />{t("symbols:talkStudio.restore")}</AsyncButton> : null}
              </LightDrawerCard> : null}
              {step === 3 ? <LightDrawerCard className="space-y-5">
                <div className="flex items-center gap-4"><UniversalIcon source={{ kind: "routine", symbol: "MessageCircle" }} imageUrl={pictureUrl} size="lg" className="h-24 w-24 shrink-0 rounded-2xl" /><div className="min-w-0"><p className="break-words text-xl font-bold text-foreground">{label}</p><p className="mt-1 break-words text-base text-muted-foreground">{text}</p></div></div>
                <div className="grid grid-cols-2 gap-2">{TALK_BOARD.filter((area) => area.kind !== "locked").map((area) => <Button key={area.id} variant={areaId === area.id ? "default" : "secondary"} className="h-auto min-h-11 whitespace-normal" disabled={Boolean(!isNew && data.entry && data.entry.kind !== "custom" && area.id !== areaId)} onClick={() => setAreaId(area.id)}>{t(`live:talk.area.${area.id}`)}</Button>)}</div>
                <label className="flex min-h-11 items-center gap-3 text-base font-semibold text-foreground"><Moon className="h-5 w-5" /><span className="flex-1">{t("symbols:talkNight.label")}</span><Switch checked={night} onCheckedChange={setNight} /></label>
                <details className="text-foreground"><summary className="min-h-11 cursor-pointer py-2 font-semibold">{t("symbols:talkStudio.energy")}</summary><div className="flex flex-wrap gap-2">{([-30, -18, -9, 0, 9, 18, 30] as const).map((points) => <Button key={points} variant={energy === points ? "default" : "secondary"} onClick={() => setEnergy(points)}>{points > 0 ? "+" : ""}{points}%</Button>)}</div></details>
              </LightDrawerCard> : null}
            </>}
          </div>
        </div>
        <footer className="mx-auto flex w-full max-w-3xl shrink-0 gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <Button variant="secondary" disabled={step === 0} className="min-h-12" onClick={() => { stop(); setStep((v) => Math.max(0, v - 1)); }}><ArrowLeft className="mr-2 h-5 w-5" />{t("common:back")}</Button>
          {step === 3 ? <AsyncButton disabled={!ready || !data} className="min-h-12 flex-1" onClick={finish} successToast={t("symbols:talk.addPhraseDone")}><Check className="mr-2 h-5 w-5" />{t("symbols:talkStudio.finish")}</AsyncButton> : <Button disabled={!ready || !data} variant="secondary" className="min-h-12 flex-1" onClick={() => { stop(); setStep((v) => v + 1); }}>{t("symbols:talkStudio.next")}<ArrowRight className="ml-2 h-5 w-5" /></Button>}
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
    <LightDrawerShell open={themeOpen} onOpenChange={setThemeOpen} title={t("symbols:talk.themeTitle")} icon={ImageIcon} contentClassName={layerClass("talkStudioPicker", "content")} overlayClassName={layerClass("talkStudioPicker", "overlay")}>
      <div className="grid gap-3">{themes.map((theme) => <Button key={theme.setId} variant={themeId === theme.setId ? "default" : "secondary"} className="min-h-14 justify-start" onClick={() => { setThemeId(theme.setId); setThemeOpen(false); }}>{theme.name}</Button>)}</div>
      {data?.entry ? <LightDrawerCard><p className="mb-3 font-semibold text-foreground">{t("symbols:talk.assignExisting")}</p><div className="grid grid-cols-2 gap-3">{Object.entries(data.entry.themePictures).flatMap(([id, picture]) => (["family", "global"] as const).map((s) => { const url = s === "family" ? picture.familyUrl : picture.globalUrl; return url ? <AsyncButton key={`${id}-${s}`} variant="secondary" className="h-auto flex-col p-3" onClick={() => choosePicture(id, s)}><UniversalIcon source={{ kind: "routine", symbol: "Image" }} imageUrl={url} size="lg" /><span className="whitespace-normal">{themes.find((theme) => theme.setId === id)?.name ?? t("symbols:talk.themeAll")}</span></AsyncButton> : null; }))}</div></LightDrawerCard> : null}
    </LightDrawerShell>
    <MultiThemeBatchDrawer elevated open={batchOpen} onOpenChange={setBatchOpen} activityLabel={label} model={model} onModelChange={setModelKey} loading={false} rows={themes.map((theme) => { const url = resolveStudioThemePictureUrl(data?.entry?.themePictures, data?.draftPictures, theme.setId); return { id: theme.setId, name: theme.name, previews: [], pictureUrl: url, generatable: Boolean(theme.designPrompt || theme.designType === "photo"), hasPicture: Boolean(url), busy: false, job: jobs.find((j) => j.setId === theme.setId)?.job ?? null }; })} onStart={async (setIds) => { const result = await batch({ data: { ...await base(), setIds, description, modelKey, start: true } }); setJobs(result); }} />
    <LightDrawerShell open={Boolean(file)} onOpenChange={(v) => { if (!v) setFile(null); }} title={t("symbols:store.declaration.title")} icon={Upload} contentClassName={layerClass("talkStudioPicker", "content")} overlayClassName={layerClass("talkStudioPicker", "overlay")}><AsyncButton variant="secondary" className="min-h-14 w-full" onClick={() => doUpload("ai_based")}>{t("symbols:store.declaration.aiBased")}</AsyncButton><AsyncButton variant="secondary" className="min-h-14 w-full" onClick={() => doUpload("personal_photo")}>{t("symbols:store.declaration.personalPhoto")}</AsyncButton></LightDrawerShell>
    <LightDrawerShell open={leaveOpen} onOpenChange={setLeaveOpen} title={t("symbols:talkStudio.leave")} icon={MessageCircle} contentClassName={layerClass("talkStudioPicker", "content")} overlayClassName={layerClass("talkStudioPicker", "overlay")}><Button variant="secondary" className="min-h-12 w-full" onClick={() => setLeaveOpen(false)}>{t("symbols:talkStudio.continue")}</Button><AsyncButton variant="ghost" className="min-h-12 w-full" onClick={async () => { stop(); if (isNew && drafted.current) await discard({ data: await base() }); onClose(); }}>{t("symbols:talkStudio.discard")}</AsyncButton></LightDrawerShell>
  </Dialog.Root>;
}
