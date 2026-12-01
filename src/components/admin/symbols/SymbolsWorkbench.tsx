import { useServerFn } from "@tanstack/react-start";
import { ImageModelPicker } from "./ImageModelPicker";
import { SymbolBatchDrawer, type SymbolBatchJob } from "./SymbolBatchDrawer";
import { MultiThemeBatchDrawer } from "./MultiThemeBatchDrawer";
import { useBatchCompletionBanner } from "@/hooks/useBatchCompletionBanner";
import { VoiceReRecordDrawer } from "../voice/VoiceReRecordDrawer";
import { multiThemeProgress } from "@elija-os/core/symbols/multiThemePlan";
import { batchProgress } from "@elija-os/core/symbols/batchPlan";
import { DEFAULT_IMAGE_MODEL_KEY, resolveImageModel } from "@elija-os/core/symbols/imageModels";
import { requestContentTranslation } from "@/lib/i18n/requestTranslation";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  AUTOLOG_KINDS,
  autoLogPrompt,
  effectiveAutoLogKind,
  type AutoLogKind,
} from "@elija-os/core/autolog/prompt";
import { useLiveState } from "@/lib/live/liveStateContext";
import { publishSymbolsChanged } from "@/lib/live/symbolsChangeBus";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Brain,
  Check,
  ChevronDown,
  Copy,
  Footprints,
  Gauge,
  HeartHandshake,
  Image as ImageIcon,
  ImagePlus,
  Info,
  ListOrdered,
  Loader2,
  MapPin,
  NotebookPen,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Timer as TimerIcon,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Waves,
  Zap,
  Upload,
  MessagesSquare,
  ChevronRight,
} from "lucide-react";
import { FocusPhrasesEditor } from "@/components/admin/symbols/editor/FocusPhrasesEditor";
import { NightPhrasesEditor } from "@/components/admin/symbols/editor/NightPhrasesEditor";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { AdminConfigDrawer, scrollAdminDrawerToTop } from "@/components/admin/AdminConfigDrawer";
import { RoutineLibraryPanel } from "@/components/admin/RoutineLibraryPanel";
import { KidViewRoutineDisplayToggle } from "@/components/admin/KidViewRoutineDisplayToggle";
import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { TagEditorDrawer } from "@/components/admin/symbols/TagEditorDrawer";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { TagFilterBar, matchesSingleTag, type AvailableTag } from "@/components/admin/TagFilterBar";
import { PremiumActionButton } from "@/components/wallet/PremiumActionButton";
import { SetCard, type StoreSet } from "@/components/admin/symbols/SetCard";
import { SetFilterBar, type SetFilterKey } from "@/components/admin/symbols/SetFilterBar";
import { SetEditorDrawer, type PublishPreview } from "@/components/admin/symbols/SetEditorDrawer";
import { SetReportDrawer } from "@/components/admin/symbols/SetReportDrawer";
import {
  SetModerationDrawer,
  type FlaggedSetDetail,
} from "@/components/admin/symbols/SetModerationDrawer";
import { SymbolMatrixDrawer } from "@/components/admin/symbols/SymbolMatrixDrawer";
import {
  ConceptScopeDrawer,
  ConceptScopeStatusPill,
} from "@/components/admin/symbols/ConceptScopeDrawer";
import {
  resolveConceptScopeStatus,
  type ConceptScopeAction,
  type ConceptScopeStatus,
} from "@elija-os/core/symbols/conceptScope";
import {
  ENERGY_FILTERS,
  matchesEnergyFilter,
  type EnergyFilterKey,
} from "@elija-os/core/energy/energyFilter";
import {
  SymbolSetBrowseDrawer,
  type BrowseTile,
} from "@/components/admin/symbols/SymbolSetBrowseDrawer";
import type { MatrixFilterKey } from "@elija-os/core/symbols/matrixTriage";
import {
  buildSymbolPrompt as buildSharedSymbolPrompt,
  type SymbolRenderStyle,
} from "@elija-os/core/symbols/renderStyle";
import { sortStoreSets } from "@elija-os/core/symbols/storeOrder";

import { SectionHeader } from "@/components/admin/symbols/ui/SectionHeader";
import { SurfaceCard } from "@/components/admin/symbols/ui/SurfaceCard";
import { Pill, PillButton } from "@/components/admin/symbols/ui/Pill";
import { ConceptCardArtwork } from "@/components/admin/symbols/ui/ConceptCardArtwork";
import { ActivityEnergyHeader } from "@/components/energy/ActivityEnergyHeader";
import { AlphaIndexRail, anchorLetter } from "@/components/admin/symbols/ui/AlphaIndexRail";
import { AutoLogBadge } from "@/components/admin/symbols/ui/AutoLogBadge";
import { MicroStepBadge } from "@/components/admin/symbols/ui/MicroStepBadge";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { IMAGE_ACCEPT_ATTRIBUTE } from "@elija-os/core/images/compressImage";
import {
  MICRO_STEP_FILTERS,
  cleanMicroStepSeconds,
  cleanMicroStepsMode,
  handsOffIsArmed,
  isTopLevelConcept,
  matchesMicroStepFilter,
  microStepCountsByParent,
  nextStepPosition,
  orderedMicroSteps,
  renumberSteps,
  type MicroStepFilterKey,
  type MicroStepsMode,
} from "@elija-os/core/symbols/microSteps";
import { layerClass } from "@elija-os/core/ui/layers";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { ActivityActionDoors, ActivityActionPill, type ActivityDoor } from "./ActivityActionDoors";
import { ImageWorkProgress } from "@/components/admin/symbols/ui/ImageWorkProgress";
import { Drawer as ImageViewDrawer, DrawerContent as ImageViewContent, DrawerTitle as ImageViewTitle } from "@/components/ui/drawer";
import { useGridMasonry } from "@/hooks/useGridMasonry";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";
import { ACTIVITY_EDITOR_TONE } from "@elija-os/core/symbols/activityEditorTone";
import { runSingleFlight, type SingleFlightSlot } from "@elija-os/core/utils/singleFlight";

import {
  ENERGY_TONE_CHIP,
  ENERGY_TONE_CHIP_SOFT,
  ENERGY_TONE_GLYPH,
  type EnergyTone,
} from "@elija-os/core/energy/energyColor";

import {
  ConceptProposalsDrawer,
  type ConceptProposal,
} from "@/components/admin/symbols/ConceptProposalsDrawer";
import { UploadContentTypeDrawer } from "@/components/admin/symbols/UploadContentTypeDrawer";

import {
  // House rule: every drawer opened from INSIDE another drawer uses
  // `DrawerNestedRoot`. This workbench itself renders inside `LibraryDrawer`
  // on /admin/plan, so a plain `Drawer` root here only paints the dark
  // overlay — Vaul shifts the second root's content out of view.
  DrawerNestedRoot,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { EnergyImpactChip } from "@/components/energy/EnergyImpactChip";
import {
  rankByChildChoice,
  resolveChildChoiceRelease,
  type ChildChoiceStat,
} from "@elija-os/core/kid/childChoice";
import { buildChildChoiceInsight } from "@elija-os/core/kid/childChoiceInsight";
import {
  CHILD_CHOICE_MODES,
  resolveChildChoiceMode,
  type ChildChoiceMode,
} from "@elija-os/core/kid/childChoiceMode";
import {
  acceptChildChoiceEnergyProposalFn,
  setChildChoiceReleaseFn,
} from "@/lib/kid/childChoiceRpc.functions";
import { effectiveEnergyDelta, signedEnergyLabel } from "@elija-os/core/energy/impactScale";
import { setConceptEnergyDeltaFn } from "@/server/energyLedger.functions";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ChipScroller, EditorCard } from "@/components/admin/symbols/editor/EditorCard";
import { FounderOnlyCard } from "@/components/admin/symbols/editor/FounderOnlyCard";
import { duplicateLabelWarning } from "@elija-os/core/symbols/duplicateName";
import { isFormDirty } from "@elija-os/core/ui/formDirty";
import { SmartInput } from "@/components/ui/smart-input";
import { IconChip } from "@/components/ui/icon-chip";
import { TagChipRow } from "@/components/admin/symbols/editor/TagChipRow";
import { LocationChipRow } from "@/components/admin/symbols/editor/LocationChipRow";
import {
  ENERGY_STEP_V2_DELTA,
  energyStepV2FromDelta,
  isAfterglowTendency,
  isEnergyStepV2,
  type AfterglowTendency,
  type EnergyStepV2,
} from "@elija-os/core/energy/energyModelV2";
import { TwoAxisEnergyEditor, twoAxisReasonText } from "@/components/energy/TwoAxisEnergyEditor";
import {
  batteryFromStep,
  isAfterBattery,
  isStartFeel,
  resolveTwoAxis,
  type AfterBattery,
  type StartFeel,
} from "@elija-os/core/energy/twoAxisModel";
import { TranslationCorrection } from "@/components/i18n/TranslationCorrection";
import { uniqueConceptKey } from "@elija-os/core/symbols/conceptKey";
import { parseVoiceState } from "@elija-os/core/voice/voiceState";
import { isActivityImagePromptReady } from "@elija-os/core/symbols/activityImageDraft";
import { supabase } from "@/integrations/supabase/client";
import { ImageUploadError } from "@/lib/images/imageUpload";
import { useImageUpload } from "@/lib/images/useImageUpload";
import {
  activateAdminSymbolSet,
  createAdminActivityConcept,
  createAdminSymbolAssetUploadUrl,
  createTagCoverUploadFn,
  createAdminSymbolSet,
  deleteAdminActivityConcept,
  duplicateAdminActivityConcept,
  suggestAdminMicroSteps,
  recordAdminConceptVoice,
  recordAdminMissingConceptVoices,
  generateAndSaveAdminSymbolAsset,
  startAdminSymbolBatch,
  getAdminSymbolBatchStatus,
  cancelAdminSymbolBatch,
  resumeAdminSymbolBatch,
  driveAdminSymbolBatch,
  getAdminMultiThemeStatus,
  startAdminMultiThemeBatch,
  getAdminSymbols,
  deleteAdminSymbolAssetVersion,
  listAdminSymbolAssetHistory,
  reactivateAdminSymbolAsset,
  saveAdminSymbolAsset,
  setAdminSymbolAssetContentType,
  updateAdminActivityConcept,
  updateAdminSymbolSet,
  upsertAdminFamilyTagSetting,
  installAndActivateSharedSymbolSetFn,
  resetSymbolAssetOverrideFn,
  backfillSymbolAssetDimensionsFn,
  listSharedSymbolSetAssetsFn,
  previewPublishSymbolSetFn,
  publishSymbolSetFn,
  unpublishSymbolSetFn,
  reportSymbolSetFn,
  listFlaggedSymbolSetsFn,
  moderateSymbolSetFn,
  deleteSymbolSetFn,
  setSymbolSetOfficialFn,
  proposeCanonicalConceptFn,
  listConceptProposalsFn,
  resolveConceptProposalFn,
  setConceptScopeFn,
} from "@/server/adminSymbols.functions";
import {
  createAdminLocation,
  deleteAdminLocation,
  updateAdminLocation,
} from "@/server/adminLocations.functions";
import { extractConceptMetadataFn, resolveAiProposalFn } from "@/server/aiOrchestrator.functions";
import { AdminSymbolMatrixContext } from "@/lib/symbols/useConceptImageMap";
import {
  ActivitiesSkeleton,
  RoutinesSkeleton,
  SetsSkeleton,
} from "@/components/admin/plan/skeletons/PlanMirrorSkeletons";
import type { CloudActiveSymbol } from "@/lib/sync/cloudTypes";
import { isBedtimeActivity } from "@elija-os/core/kid/nightMode";
import { GuidedActivityCreator } from "@/components/admin/symbols/GuidedActivityCreator";
import {
  guidedDraftKey,
  parseGuidedDraft,
  resumeStep,
  serializeGuidedDraft,
  type GuidedStep,
} from "@elija-os/core/symbols/guidedCreate";

type CognitiveLoad = "easy" | "medium" | "hard";
type CognitiveLoadInt = 1 | 2 | 3;
type EnergyImpact = "charge" | "drain" | "neutral";
type LocationZone =
  | "ground_floor"
  | "upstairs"
  | "basement"
  | "outside"
  | "vehicle"
  | "external"
  | "other";

type FamilyLocation = {
  id: string;
  label: string;
  zone: LocationZone;
  shortCode: number;
  sortOrder: number;
  updatedAt: string;
};

type Concept = {
  /** Activity version (bumps on name, picture or energy change). */
  version?: number | null;
  id: string;
  conceptKey: string;
  label: string;
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes: number | null;
  defaultSafeSpace: boolean;
  activityPrompt: string | null;
  /** Phase 5 (legacy free-text) — read-only fallback. */
  location: string | null;
  cognitiveLoad: CognitiveLoad | null;
  /** Phase 5 — parent memo, NOT sent to LLM. */
  behaviorNotes: string | null;
  /** Phase 5.1 — Monotropism fields. */
  locationId: string | null;
  energyImpact: EnergyImpact | null;
  /** Fine-grained Energy-Ledger value; null = derived from the coarse fields. */
  energyDelta?: number | null;
  energyStepV2?: EnergyStepV2 | null;
  afterglowTendency?: AfterglowTendency | null;
  energyModelV2NeedsReview?: boolean;
  startFeel?: StartFeel | null;
  afterBattery?: AfterBattery | null;
  afterglowOverride?: AfterglowTendency | null;
  twoAxisReviewReason?: string | null;
  hyperfocusRisk: boolean;
  requiresTransitionSupport: boolean;
  cognitiveLoadInt: CognitiveLoadInt | null;
  /** Epic 2 — Pastel tint for Admin/Parent views only. */
  color: ConceptColor | null;
  /** Spoonfeeding — a step is an activity with a parent. */
  parentConceptId?: string | null;
  stepPosition?: number | null;
  microStepsMode?: MicroStepsMode | null;
  /**
   * On a parent: the general timer for all steps. On a step row: that step's
   * OWN timer, `null` meaning "use the parent's general timer".
   */
  microStepSeconds?: number | null;
  /** Parent only: a full step timer turns the page by itself in the Kid View. */
  microStepsHandsOff?: boolean | null;
  /** Auto-Log: what the bear asks the moment this activity is ticked off. */
  autologKind?: string | null;
  /** This family's OWN decision: `null` = inherit, `none` = asks nothing. */
  autologOwnKind?: string | null;
  /** Curated default from the shared vocabulary, if any. */
  autologRegistryDefault?: string | null;
  autologEnabled?: boolean | null;
  /** Veto & Mitbestimmung: `null` = inherit the shared-library default. */
  childChoiceReleased?: boolean | null;
  voiceState?: "ready" | "stale" | "missing" | null;
  registryDefault?: boolean | null;
  childChoiceMode?: ChildChoiceMode | null;
  registryDefaultMode?: ChildChoiceMode | null;
  flowChoiceReleased?: boolean | null;
  registryFlowDefault?: boolean | null;
  isBedtime?: boolean | null;
  focusIcon?: string | null;
  childChoiceStats?: {
    chosenCount: number;
    vetoCount: number;
    lastChosenAt?: string | null;
    lastVetoAt?: string | null;
  };
};

type ConceptColor = "blue" | "pink" | "mint" | "peach" | "lavender";

/* Avoid downloading and signing the whole symbol library on every editor open.
 * Mutations refresh this session-only snapshot; a reload always starts fresh. */
let symbolsSessionState: SymbolsState | null = null;

type SymbolSet = {
  id: string;
  name: string;
  description: string | null;
  licenseNotes: string | null;
  designPrompt: string | null;
  /** Render style: drawn AAC symbol (default) or photograph. */
  designType?: SymbolRenderStyle | null;
  /** Per-set override of the generation guardrails. */
  hardConstraints?: string | null;

  isActive: boolean;
  coverageCount: number;
  /** Theme Store metadata. */
  visibility: "official" | "community" | "private";
  contentType: "ai_based" | "personal_photo";
  moderationState: "clean" | "flagged" | "archived";
  flagCount: number;
  ownedByMe: boolean;
  /** Subscribed theme: curated by someone else, updates arrive automatically. */
  subscribed?: boolean;
  /** How many images this family has overridden inside a subscribed theme. */
  overrideCount?: number;
  previewAssets: Array<{
    id: string;
    label: string;
    signedUrl: string | null;
    /** Raw object key — the lightbox needs it for a sharp copy. */
    storagePath?: string | null;
    altText: string;
  }>;
};

type MatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  tags: string[];
  activityPrompt: string | null;
  glyph: string;
  asset: null | {
    id: string;
    storagePath: string;
    signedUrl: string | null;
    altText: string;
    visualComplexity: number;
    updatedAt: string;
    contentType?: "ai_based" | "personal_photo";
    /** own | override (mine inside a subscribed theme) | subscribed (curated). */
    source?: "own" | "override" | "subscribed";
    /** Founder-only: is this still the old low-resolution artwork? */
    resolution?:
      | { state: "ok"; width: number; height: number }
      | { state: "legacy"; width: number; height: number }
      | { state: "unknown" };
  };
};

/** Theme Store — a set published by ANOTHER tenant (read-only until installed). */
type CommunitySet = {
  id: string;
  name: string;
  description: string | null;
  designPrompt: string | null;
  designType?: "vector" | "photo" | null;
  visibility: "official" | "community" | "private";

  contentType: "ai_based" | "personal_photo";
  moderationState: "clean" | "flagged" | "archived";
  flagCount: number;
  coverageCount: number;
  ownedByMe: false;
  previewAssets: Array<{
    id: string;
    signedUrl: string | null;
    storagePath?: string | null;
    altText: string;
    label?: string | null;
  }>;
};

type SymbolsState = {
  currentUser: {
    role: "admin" | "caregiver";
    isFounder?: boolean;
    /** Founder AND inside the founder's own family — not demo/template. */
    isFounderTenant?: boolean;
  };
  activeSymbolSetId: string | null;
  selectedSetId: string | null;
  concepts: Concept[];
  symbolSets: SymbolSet[];
  communitySets?: CommunitySet[];
  matrixAssets: MatrixAsset[];
  availableTags: AvailableTag[];
  locations: FamilyLocation[];
  /** Standard-vs-own scope per concept key. */
  conceptScopes?: Record<
    string,
    {
      status: ConceptScopeStatus;
      standardEnergyImpact: EnergyImpact | null;
      standardEnergyDelta: number | null;
      isOrigin: boolean;
    }
  >;
};

const emptyConcept = {
  label: "",
  conceptKey: "",
  tags: [] as string[],
  defaultMinDurationSeconds: 0,
  defaultEstimatedDurationMinutes: null as number | null,
  defaultSafeSpace: false,
  activityPrompt: "",
  // Legacy free-text (kept for now, no UI; persisted-derived).
  location: "",
  cognitiveLoad: "" as "" | CognitiveLoad,
  // Parent memo (NOT sent to LLM).
  behaviorNotes: "",
  // Phase 5.1 — Monotropism.
  locationId: "" as string,
  energyImpact: "" as "" | EnergyImpact,
  energyStepV2: "neutral" as EnergyStepV2,
  afterglowTendency: "none" as AfterglowTendency,
  startFeel: "nudge" as StartFeel,
  afterBattery: "same" as AfterBattery,
  afterglowOverride: null as AfterglowTendency | null,
  hyperfocusRisk: false,
  requiresTransitionSupport: false,
  cognitiveLoadInt: 0 as 0 | CognitiveLoadInt,
  color: "" as "" | ConceptColor,
  // Spoonfeeding — how the steps of THIS activity reach the child.
  microStepsMode: "off" as MicroStepsMode,
  microStepSeconds: null as number | null,
  microStepsHandsOff: false,
  // Auto-Log — "" inherits the curated default, "none" asks nothing on purpose.
  autologKind: "" as "" | "none" | AutoLogKind,
  childChoiceMode: "flexible" as ChildChoiceMode,
  flowChoiceReleased: false,
  isBedtime: false,
  focusIcon: "",
};

/**
 * Prompt preview shown in the generator drawer. Delegates to the shared builder
 * so the copied prompt is byte-identical to what the server sends.
 */
function buildPromptPreview(
  designPrompt?: string | null,
  activityPrompt?: string | null,
  designType?: SymbolRenderStyle | null,
  hardConstraints?: string | null,
) {
  return buildSharedSymbolPrompt({
    designPrompt,
    activityPrompt,
    designType: designType ?? null,
    hardConstraints: hardConstraints ?? null,
  });
}

/** The three sections the Plan Hub can open. No tab bar — the caller picks one. */
export type LibrarySection = "activities" | "routines" | "sets";

export function SymbolsWorkbench({
  section,
  editorOnly = false,
  autoOpenConceptId = null,
  autoOpenCreateKey = null,
  createInitialLabel = "",
  createInitialTags,
  aboveKidView = false,
  onCreated,
  onEditorClose,
  onEditorReady,
  dayBranch = null,
  footerBranch = null,
}: {
  section: LibrarySection;
  /**
   * ONE ACTIVITY EDITOR FOR THE WHOLE APP: Live and Plan open this very
   * workbench with `editorOnly`, so the long editing drawer is reused instead
   * of a second, look-alike form. The library list stays mounted but hidden —
   * the drawer itself is portalled, so it shows on top of the calling surface.
   */
  editorOnly?: boolean;
  /** Concept (uuid or key) whose editor opens by itself. */
  autoOpenConceptId?: string | null;
  autoOpenCreateKey?: number | null;
  createInitialLabel?: string;
  /** Categories preselected on a new activity (e.g. the folder it was started from). */
  createInitialTags?: string[];
  /** Opened from Kid View Pro: lift the editor above the full-screen child view. */
  aboveKidView?: boolean;
  onCreated?: (activity: {
    conceptId: string;
    label: string;
    glyph: string;
    defaultMinDurationSeconds: number;
    defaultEstimatedDurationMinutes: number | null;
  }) => void;
  onEditorClose?: () => void;
  /** Signals that the real shared drawer has replaced its immediate skeleton. */
  onEditorReady?: () => void;
  /** Today's controls (tick off, delete, start time …) for the day surfaces. */
  dayBranch?: React.ReactNode;
  footerBranch?: React.ReactNode;
}) {
  const { t, i18n } = useTranslation(["symbols", "common", "planner"]);
  /* Artwork mutations must reach every open device in the same second. The
     realtime tables carry it eventually; this broadcast makes the triggering
     device (and any tablet in the family) re-read immediately. */
  const { familyId: liveFamilyId } = useLiveState();
  const isPublicDemoFamily = isDemoSandboxFamily(liveFamilyId);
  const [demoStepThemeInfoOpen, setDemoStepThemeInfoOpen] = useState(false);
  const pingSymbolsChanged = useCallback(() => {
    void publishSymbolsChanged(liveFamilyId);
  }, [liveFamilyId]);
  const loadSymbols = useServerFn(getAdminSymbols);
  const createConcept = useServerFn(createAdminActivityConcept);
  const updateConcept = useServerFn(updateAdminActivityConcept);
  const removeConcept = useServerFn(deleteAdminActivityConcept);
  const duplicateConcept = useServerFn(duplicateAdminActivityConcept);
  const suggestSteps = useServerFn(suggestAdminMicroSteps);
  const saveConceptEnergyDelta = useServerFn(setConceptEnergyDeltaFn);

  const createSet = useServerFn(createAdminSymbolSet);
  const updateSet = useServerFn(updateAdminSymbolSet);
  const activateSet = useServerFn(activateAdminSymbolSet);
  const createUploadUrl = useServerFn(createAdminSymbolAssetUploadUrl);
  const createTagCoverUrl = useServerFn(createTagCoverUploadFn);
  const saveAsset = useServerFn(saveAdminSymbolAsset);
  const setAssetContentType = useServerFn(setAdminSymbolAssetContentType);
  const generateAsset = useServerFn(generateAndSaveAdminSymbolAsset);
  const startBatchFn = useServerFn(startAdminSymbolBatch);
  const batchStatusFn = useServerFn(getAdminSymbolBatchStatus);
  const cancelBatchFn = useServerFn(cancelAdminSymbolBatch);
  const resumeBatchFn = useServerFn(resumeAdminSymbolBatch);
  const driveBatchFn = useServerFn(driveAdminSymbolBatch);
  const batchDrivingRef = useRef(false);
  const multiStatusFn = useServerFn(getAdminMultiThemeStatus);
  const multiStartFn = useServerFn(startAdminMultiThemeBatch);
  const [multiOpen, setMultiOpen] = useState(false);
  const [multiLoading, setMultiLoading] = useState(false);
  const [multiEntries, setMultiEntries] = useState<
    Array<{ setId: string; hasPicture: boolean; pictureUrl?: string | null; busy: boolean; job: SymbolBatchJob | null }>
  >([]);
  const listAssetHistory = useServerFn(listAdminSymbolAssetHistory);
  const reactivateAsset = useServerFn(reactivateAdminSymbolAsset);
  const deleteAssetVersion = useServerFn(deleteAdminSymbolAssetVersion);
  // Theme Store server fns
  const installAndActivate = useServerFn(installAndActivateSharedSymbolSetFn);
  const resetOverrideFn = useServerFn(resetSymbolAssetOverrideFn);
  const backfillDimensionsFn = useServerFn(backfillSymbolAssetDimensionsFn);
  const loadSharedAssets = useServerFn(listSharedSymbolSetAssetsFn);
  const previewPublish = useServerFn(previewPublishSymbolSetFn);
  const publishSet = useServerFn(publishSymbolSetFn);
  const unpublishSet = useServerFn(unpublishSymbolSetFn);
  const reportSet = useServerFn(reportSymbolSetFn);
  const listFlagged = useServerFn(listFlaggedSymbolSetsFn);
  const moderateSet = useServerFn(moderateSymbolSetFn);
  const deleteSet = useServerFn(deleteSymbolSetFn);
  const setOfficial = useServerFn(setSymbolSetOfficialFn);
  const proposeConcept = useServerFn(proposeCanonicalConceptFn);
  const listProposals = useServerFn(listConceptProposalsFn);
  const resolveConceptRequest = useServerFn(resolveConceptProposalFn);
  const recordVoiceFn = useServerFn(recordAdminConceptVoice);
  const recordMissingVoicesFn = useServerFn(recordAdminMissingConceptVoices);

  const [storeFilters, setStoreFilters] = useState<SetFilterKey[]>([]);
  const [activeStoreSet, setActiveStoreSet] = useState<StoreSet | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  /** Nested deep-edit matrix, opened from inside the set drawer. */
  const [matrixOpen, setMatrixOpen] = useState(false);
  /** Read-only browse of a foreign set: see everything before activating. */
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseTiles, setBrowseTiles] = useState<BrowseTile[]>([]);
  const [voiceReRecordConceptId, setVoiceReRecordConceptId] = useState<string | null>(null);
  const [browseLoading, setBrowseLoading] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [moderationDetail, setModerationDetail] = useState<FlaggedSetDetail | null>(null);
  const [proposalsOpen, setProposalsOpen] = useState(false);
  const [proposals, setProposals] = useState<ConceptProposal[]>([]);
  const [pendingUpload, setPendingUpload] = useState<{ matrix: MatrixAsset; file: File } | null>(
    null,
  );
  /** Row-level busy flags so the matrix shows progress where the tap happened. */
  const [uploadingConceptId, setUploadingConceptId] = useState<string | null>(null);
  /** Row that just finished picture work — shows a green "done" for a moment. */
  const [justDoneConceptId, setJustDoneConceptId] = useState<string | null>(null);
  const flashDone = (id: string) => {
    setJustDoneConceptId(id);
    window.setTimeout(() => setJustDoneConceptId((cur) => (cur === id ? null : cur)), 3500);
  };
  const [contentTypeBusyAssetId, setContentTypeBusyAssetId] = useState<string | null>(null);
  /** Failed upload + the exact payload needed for a one-tap retry on that row. */
  const [failedUpload, setFailedUpload] = useState<{
    conceptId: string;
    file: File;
    contentType: "ai_based" | "personal_photo";
    /** Reason key, so the row itself explains the failure. */
    reason: string;
  } | null>(null);
  /** Matrix triage filter, also used by the "show me what blocks sharing" jump. */
  const [matrixFilter, setMatrixFilter] = useState<MatrixFilterKey>("all");
  /** Sequential generate-all queue: ids left to process (cancellable). */
  const [generateQueue, setGenerateQueue] = useState<string[]>([]);
  // Server-side batch job (keeps running with the page closed).
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchJob, setBatchJob] = useState<SymbolBatchJob | null>(null);
  const [batchDismissedId, setBatchDismissedId] = useState<string | null>(null);
  const [deletingVersionId, setDeletingVersionId] = useState<string | null>(null);
  const [confirmDeleteVersionId, setConfirmDeleteVersionId] = useState<string | null>(null);

  const [state, setState] = useState<SymbolsState | null>(null);
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [conceptForm, setConceptForm] = useState(emptyConcept);
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [conceptDrawerOpen, setConceptDrawerOpen] = useState(false);
  /** Explicit Energy-Ledger override for the concept being edited (null = derived). */
  const [conceptEnergyDelta, setConceptEnergyDelta] = useState<number | null>(null);
  /** Image-prompt card starts open while empty, collapsed once a prompt exists. */
  const [promptOpen, setPromptOpen] = useState(false);
  const [imageViewOpen, setImageViewOpen] = useState(false);
  const [guidedEditing, setGuidedEditing] = useState(false);
  const [activityDoor, setActivityDoor] = useState<ActivityDoor>(null);
  const editorMasonryRef = useGridMasonry<HTMLDivElement>();
  const [setForm, setSetForm] = useState({
    name: "",
    description: "",
    licenseNotes: "",
    designPrompt: "",
  });
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("");
  const symbolUpload = useImageUpload();
  const tagCoverUpload = useImageUpload();
  const [generationTarget, setGenerationTarget] = useState<MatrixAsset | null>(null);
  const [generatingConceptId, setGeneratingConceptId] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");
  /** Copied for an outside generator: offer the upload right there. */
  const [promptCopiedOnce, setPromptCopiedOnce] = useState(false);
  const uploadAfterCopyRef = useRef<HTMLDivElement>(null);
  const [activityPromptDraft, setActivityPromptDraft] = useState("");
  const [imageModelKey, setImageModelKey] = useState<string>(DEFAULT_IMAGE_MODEL_KEY);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [savingPrompt, setSavingPrompt] = useState(false);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("elija.imageModel");
      if (stored) setImageModelKey(resolveImageModel(stored).key);
    } catch {
      /* storage blocked: keep default */
    }
  }, []);
  const chosenImageModel = resolveImageModel(imageModelKey);
  const [historyEntries, setHistoryEntries] = useState<
    Array<{
      id: string;
      storagePath: string;
      signedUrl: string | null;
      altText: string;
      isActive: boolean;
      source: string | null;
      createdAt: string;
      updatedAt: string;
    }>
  >([]);
  const [historyStatus, setHistoryStatus] = useState<"idle" | "loading" | "error">("idle");
  const [reactivatingAssetId, setReactivatingAssetId] = useState<string | null>(null);
  const [filterTag, setFilterTag] = useState<string | null>(null);
  const [aiMetaFilter, setAiMetaFilter] = useState<"all" | "with" | "without">("all");
  const [energyFilter, setEnergyFilter] = useState<EnergyFilterKey>("all");
  /** Spoonfeeding triage: which activities already have micro-steps? */
  const [microStepFilter, setMicroStepFilter] = useState<MicroStepFilterKey>("all");
  /** "Asks & remembers" triage: which activities keep their own record? */
  const [autoLogFilter, setAutoLogFilter] = useState<"all" | "with" | "without">("all");

  /** Voice triage after a renaming round: which activities still need clips? */
  const [voiceFilter, setVoiceFilter] = useState<"all" | "ready" | "stale" | "missing">("all");
  /** "Own activities" vs. standard vocabulary — the filter that went missing. */
  const [scopeFilter, setScopeFilter] = useState<"all" | "own" | "standard">("all");
  const [childChoiceModeFilter, setChildChoiceModeFilter] = useState<"all" | ChildChoiceMode>("all");
  /** Free-text search over activity name and categories. */
  const [conceptQuery, setConceptQuery] = useState("");
  /** Which activities already carry artwork in the active theme. */
  const conceptsWithImage = useMemo(
    () =>
      new Set(
        (state?.matrixAssets ?? [])
          .filter((row) => row.asset?.signedUrl)
          .map((row) => row.conceptId),
      ),
    [state?.matrixAssets],
  );
  /** Picture triage: which activities still have no artwork at all? */
  const [imageFilter, setImageFilter] = useState<"all" | "missing">("all");
  /** Concept whose Standard/Own scope sheet is open. */
  const [scopeTarget, setScopeTarget] = useState<{
    conceptId: string;
    label: string;
    conceptKey: string;
  } | null>(null);
  const [scopeBusy, setScopeBusy] = useState(false);
  /** Founder save intent: keep the edit local, or push it to all families. */
  const [propagateToAllFamilies, setPropagateToAllFamilies] = useState(false);
  const [scopeError, setScopeError] = useState<string | null>(null);
  /** Which card is currently being duplicated (spinner on that button only). */
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  /**
   * Honest save phase. Re-recording the spoken name takes seconds, so the
   * button says what it is doing instead of spinning silently.
   */
  const [savePhase, setSavePhase] = useState<"idle" | "saving" | "voice">("idle");
  const firstImageSaveRef = useRef<SingleFlightSlot<{
    conceptId: string;
    state: SymbolsState;
  } | null>>({ current: null });
  /** Form values as of opening the editor — the "discard?" question needs them. */
  const [conceptSnapshot, setConceptSnapshot] = useState<Record<string, unknown> | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  /** Duplicating / creating puts the cursor in the name; plain editing does not. */
  const [focusLabel, setFocusLabel] = useState(false);
  const setConceptScopeAction = useServerFn(setConceptScopeFn);
  const [showTagIcons, setShowTagIcons] = useState(false);
  /** Tag whose *category cover* (child choice drawer) is being picked. */
  const [tagEditorFor, setTagEditorFor] = useState<string | null>(null);
  const upsertTagSetting = useServerFn(upsertAdminFamilyTagSetting);
  const createLocation = useServerFn(createAdminLocation);
  const updateLocation = useServerFn(updateAdminLocation);
  const removeLocation = useServerFn(deleteAdminLocation);
  const [showLocations, setShowLocations] = useState(false);
  const [locForm, setLocForm] = useState<{ label: string; zone: LocationZone }>({
    label: "",
    zone: "ground_floor",
  });
  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const locations = state?.locations ?? [];
  /** Live form values, in the same shape as the opening snapshot. */
  const conceptFormSnapshot = useMemo(
    () => ({ ...conceptForm }) as Record<string, unknown>,
    [conceptForm],
  );
  const conceptDirty = isFormDirty(conceptSnapshot, conceptFormSnapshot);

  function closeConceptEditor() {
    setConceptDrawerOpen(false);
    setDiscardOpen(false);
    setEditingConceptId(null);
    setConceptForm(emptyConcept);
    setConceptSnapshot(null);
    setFocusLabel(false);
    onEditorClose?.();
  }

  /** Artwork of the concept under edit — the identity card shows it as proof. */
  const editorImageUrl =
    (editingConceptId
      ? (() => {
          const m = (state?.matrixAssets ?? []).find((row) => row.conceptId === editingConceptId) as
            | { asset?: { signedUrl?: string | null } | null; fallbackSignedUrl?: string | null }
            | undefined;
          return m?.asset?.signedUrl ?? m?.fallbackSignedUrl ?? null;
        })()
      : null) ?? null;

  /* Guided picture step: a local theme choice (the viewed set, never the
   * app's active theme) plus every picture seen for this activity per set. */
  const guidedPicturesRef = useRef<Map<string, string>>(new Map());
  if (editingConceptId && selectedSetId && editorImageUrl) {
    guidedPicturesRef.current.set(`${editingConceptId}:${selectedSetId}`, editorImageUrl);
  }
  const guidedThemes = useMemo(() => {
    const pictureFor = (setId: string) =>
      editingConceptId ? (guidedPicturesRef.current.get(`${editingConceptId}:${setId}`) ?? null) : null;
    const own = (state?.symbolSets ?? [])
      .filter((set) => set.visibility === "official" || set.ownedByMe || set.subscribed || set.isActive)
      .map((set) => ({
        id: set.id,
        name: set.name,
        contentType: set.contentType,
        official: set.visibility === "official",
        own: set.ownedByMe && set.visibility !== "official",
        appActive: set.id === state?.activeSymbolSetId,
        previews: set.previewAssets.map((a) => a.signedUrl).filter((u): u is string => Boolean(u)).slice(0, 3),
        pictureUrl: pictureFor(set.id),
      }));
    // Official themes the family has not installed yet live in the store list.
    const ids = new Set(own.map((s) => s.id));
    const officials = (state?.communitySets ?? [])
      .filter((set) => set.visibility === "official" && !ids.has(set.id))
      .map((set) => ({
        id: set.id,
        name: set.name,
        contentType: set.contentType,
        official: true,
        own: false,
        appActive: false,
        previews: set.previewAssets.map((a) => a.signedUrl).filter((u): u is string => Boolean(u)).slice(0, 3),
        pictureUrl: pictureFor(set.id),
      }));
    return [...own, ...officials];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.symbolSets, state?.communitySets, state?.activeSymbolSetId, editingConceptId, editorImageUrl, selectedSetId]);

  /* Multi-theme generation: only themes the family has installed. */
  const multiThemeSets = useMemo(
    () =>
      (state?.symbolSets ?? []).filter(
        (set) => set.visibility === "official" || set.ownedByMe || set.subscribed || set.isActive,
      ),
    [state?.symbolSets],
  );
  const multiSetIdsKey = multiThemeSets.map((s) => s.id).join(",");
  const multiRunning = multiEntries.some((e) => e.job?.status === "running");
  const multiDoneRef = useRef(-1);
  async function loadMultiStatus(conceptId: string) {
    const setIds = multiThemeSets.map((s) => s.id);
    if (!setIds.length) return;
    const entries = (await multiStatusFn({
      data: { accessToken: await getAccessToken(), conceptId, setIds },
    })) as typeof multiEntries;
    setMultiEntries(entries);
    const done = entries.reduce((n, e) => n + (e.job?.done ?? 0), 0);
    if (multiDoneRef.current >= 0 && done !== multiDoneRef.current) void refresh(selectedSetId);
    multiDoneRef.current = done;
  }

  /** Name the current artwork was generated for — the rename hint compares it. */
  const editorImageLabel = editingConceptId
    ? ((state?.concepts ?? []).find((c) => c.id === editingConceptId)?.label ?? null)
    : null;
  const editorEnergyDelta = ENERGY_STEP_V2_DELTA[conceptForm.energyStepV2];

  /**
   * HEADER: the same big fading picture the library cards show, plus every
   * badge from the overview. Tapping a badge jumps to the card that owns it,
   * so the long form is navigable without scrolling blindly.
   */
  const jumpToCard = (anchor: string) => {
    const el = typeof document === "undefined" ? null : document.getElementById(anchor);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.classList.add("ring-2", "ring-primary");
    window.setTimeout(() => el.classList.remove("ring-2", "ring-primary"), 1600);
  };

  const editorHeader = editingConceptId ? (
    <ActivityEnergyHeader
      conceptId={editingConceptId}
      label={conceptForm.label || t("planner:conceptEditor.drawerTitleNew")}
    >
          <PillButton
            size="sm"
            tone="deep"
            onClick={() => jumpToCard("activity-editor-energy")}
            title={t("planner:conceptEditor.feel.title")}
          >
            <EnergyImpactChip
              delta={editorEnergyDelta}
              label={t(`planner:energy.modelV2.steps.${energyStepV2FromDelta(editorEnergyDelta)}`)}
              className="pointer-events-none"
            />
          </PillButton>
          <PillButton
            size="sm"
            tone="deep"
            onClick={() => jumpToCard("activity-editor-duration")}
            title={t("planner:conceptEditor.duration.title")}
          >
            <TimerIcon className="h-3.5 w-3.5" aria-hidden />
            {conceptForm.defaultEstimatedDurationMinutes ?? 0}′
          </PillButton>
          {conceptForm.autologKind && conceptForm.autologKind !== "none" ? (
            <PillButton
              size="sm"
              tone="deep"
              onClick={() => jumpToCard("activity-editor-autolog")}
              title={t("symbols:autolog.title")}
            >
              <Brain className="h-3.5 w-3.5" aria-hidden />
              {t("symbols:autolog.badge")}
            </PillButton>
          ) : null}
          {conceptForm.microStepsMode && conceptForm.microStepsMode !== "off" ? (
            <PillButton
              size="sm"
              tone="deep"
              onClick={() => jumpToCard("activity-editor-microsteps")}
              title={t("symbols:microSteps.title")}
            >
              <Footprints className="h-3.5 w-3.5" aria-hidden />
              {t("symbols:microSteps.title")}
            </PillButton>
          ) : null}
          {conceptForm.tags.map((tag) => (
            <PillButton
              key={tag}
              size="sm"
              tone="deep"
              onClick={() => jumpToCard("activity-editor-identity")}
            >
              {tag}
            </PillButton>
          ))}
    </ActivityEnergyHeader>
  ) : null;

  /**
   * Live and Plan hand over an activity and expect its editor to be open.
   * Waiting for `state` keeps the form from opening on an empty shell.
   */
  useEffect(() => {
    if (!autoOpenConceptId || !state) return;
    if (conceptDrawerOpen) return;
    const concept = state.concepts.find(
      (c) => c.id === autoOpenConceptId || c.conceptKey === autoOpenConceptId,
    );
    if (concept) {
      fillConcept(concept);
      onEditorReady?.();
    }
    // fillConcept is a stable closure over setState calls only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenConceptId, state, conceptDrawerOpen, onEditorReady]);

  /* ------------------------------------------------------------------ */
  /* Guided creation — one question per screen over the SAME form/save.   */
  /* ------------------------------------------------------------------ */
  const [guidedOpen, setGuidedOpen] = useState(false);
  const multiCompletion = useBatchCompletionBanner(guidedOpen ? editingConceptId : null, multiEntries);
  const guidedOpenRef = useRef(false);
  useEffect(() => {
    setMultiEntries([]);
    multiDoneRef.current = -1;
  }, [editingConceptId]);
  useEffect(() => {
    if (!guidedOpen || !editingConceptId || (!multiRunning && !multiOpen)) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) void loadMultiStatus(editingConceptId).catch(() => undefined);
    }, multiRunning ? 3000 : 6000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedOpen, editingConceptId, multiRunning, multiOpen, multiEntries, multiSetIdsKey]);
  guidedOpenRef.current = guidedOpen;
  const [guidedStep, setGuidedStep] = useState<GuidedStep>("name");
  const [guidedResume, setGuidedResume] = useState<{ step: GuidedStep; form: Record<string, unknown> } | null>(null);
  const [founderAll, setFounderAll] = useState(false);
  const pendingCreatedRef = useRef<Parameters<NonNullable<typeof onCreated>>[0] | null>(null);
  const handledCreateKeyRef = useRef<number | null>(null);
  const draftKey = guidedDraftKey(liveFamilyId);

  function openGuidedCreate(draft: typeof emptyConcept) {
    setEditingConceptId(null);
    setConceptForm(draft);
    setConceptSnapshot({ ...draft });
    setPromptOpen(true);
    setFounderAll(false);
    pendingCreatedRef.current = null;
    setGuidedStep("name");
    let saved: ReturnType<typeof parseGuidedDraft> = null;
    try {
      saved = parseGuidedDraft(window.localStorage.getItem(draftKey), Date.now());
    } catch {
      saved = null;
    }
    // A fresh name handed in (Live search) wins over an old draft.
    setGuidedResume(saved && !draft.label ? { step: saved.step, form: saved.form } : null);
    setGuidedOpen(true);
  }

  function clearGuidedDraft() {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      /* private mode */
    }
  }

  function flushPendingCreated() {
    const pending = pendingCreatedRef.current;
    pendingCreatedRef.current = null;
    if (pending) onCreated?.(pending);
  }

  function leaveGuided() {
    setGuidedOpen(false);
    setGuidedResume(null);
    closeConceptEditor();
  }

  useEffect(() => {
    if (autoOpenCreateKey === null || !state || conceptDrawerOpen || guidedOpen) return;
    if (handledCreateKeyRef.current === autoOpenCreateKey) return;
    handledCreateKeyRef.current = autoOpenCreateKey;
    openGuidedCreate({
      ...emptyConcept,
      label: createInitialLabel.trim(),
      tags: createInitialTags ? [...createInitialTags] : [],
    });
    onEditorReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenCreateKey, createInitialLabel, state, conceptDrawerOpen, guidedOpen, onEditorReady]);

  // Duplicating lands you in the name field; ordinary editing does not, so the
  // mobile keyboard never jumps up unasked.
  useEffect(() => {
    if (!conceptDrawerOpen || !focusLabel) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById("activity-editor-label-field");
      if (el instanceof HTMLInputElement) {
        el.focus();
        el.select();
      } else if (el instanceof HTMLElement) {
        el.focus();
      }
      setFocusLabel(false);
    }, 180);

    return () => window.clearTimeout(timer);
  }, [conceptDrawerOpen, focusLabel]);

  // Phase 6.0 — AI metadata extraction state.
  const extractMetadata = useServerFn(extractConceptMetadataFn);
  const resolveProposal = useServerFn(resolveAiProposalFn);
  type ExtractFields = {
    locationId: string | null;
    cognitiveLoadInt: 1 | 2 | 3 | null;
    energyImpact: "charge" | "drain" | "neutral" | null;
    hyperfocusRisk: boolean;
    requiresTransitionSupport: boolean;
  };
  type ExtractedProposal = {
    proposalId: string;
    proposed: ExtractFields & { rationale: string };
    snapshot: ExtractFields;
  };
  const [extractStatus, setExtractStatus] = useState<"idle" | "loading" | "error">("idle");
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedProposal | null>(null);
  const [acceptedFields, setAcceptedFields] = useState<Set<keyof ExtractFields>>(new Set());

  async function runExtract() {
    if (extractStatus === "loading") return;
    const memo = conceptForm.behaviorNotes.trim();
    if (memo.length < 4) {
      setExtractError("Add a few more words to the memo first.");
      setExtractStatus("error");
      return;
    }
    setExtractStatus("loading");
    setExtractError(null);
    setExtracted(null);
    setAcceptedFields(new Set());
    try {
      const snapshot: ExtractFields = {
        locationId: conceptForm.locationId || null,
        cognitiveLoadInt: (conceptForm.cognitiveLoadInt || null) as 1 | 2 | 3 | null,
        energyImpact: (conceptForm.energyImpact || null) as "charge" | "drain" | "neutral" | null,
        hyperfocusRisk: conceptForm.hyperfocusRisk,
        requiresTransitionSupport: conceptForm.requiresTransitionSupport,
      };
      const result = await extractMetadata({
        data: {
          accessToken: await getAccessToken(),
          conceptId: editingConceptId,
          conceptLabel: conceptForm.label || "",
          behaviorNotes: memo,
          current: snapshot,
        },
      });
      const proposed = result.proposed;
      // Pre-select fields that actually changed so parents can one-tap accept.
      const changed = new Set<keyof ExtractFields>();
      const fields: Array<keyof ExtractFields> = [
        "locationId",
        "cognitiveLoadInt",
        "energyImpact",
        "hyperfocusRisk",
        "requiresTransitionSupport",
      ];
      for (const f of fields) {
        if ((proposed as ExtractFields)[f] !== snapshot[f]) changed.add(f);
      }
      setExtracted({
        proposalId: result.proposalId,
        proposed: {
          locationId: proposed.locationId,
          cognitiveLoadInt: proposed.cognitiveLoadInt,
          energyImpact: proposed.energyImpact,
          hyperfocusRisk: proposed.hyperfocusRisk,
          requiresTransitionSupport: proposed.requiresTransitionSupport,
          rationale: proposed.rationale,
        },
        snapshot,
      });
      setAcceptedFields(changed);
      setExtractStatus("idle");
    } catch (err) {
      const code = (err as Error)?.message || "";
      setExtractError(
        code.includes("rate-limited")
          ? "AI is rate-limited — try again in a minute."
          : code.includes("credits-required")
            ? "AI credits exhausted — top up in Workspace Settings."
            : "Extraction failed. Try again.",
      );
      setExtractStatus("error");
    }
  }

  async function applyExtraction() {
    if (!extracted) return;
    const accepted = Array.from(acceptedFields);
    setConceptForm((form) => {
      const next = { ...form };
      if (acceptedFields.has("locationId")) next.locationId = extracted.proposed.locationId ?? "";
      if (acceptedFields.has("cognitiveLoadInt")) {
        next.cognitiveLoadInt = (extracted.proposed.cognitiveLoadInt ?? 0) as 0 | CognitiveLoadInt;
      }
      if (acceptedFields.has("energyImpact")) {
        next.energyImpact = (extracted.proposed.energyImpact ?? "") as "" | EnergyImpact;
      }
      if (acceptedFields.has("hyperfocusRisk"))
        next.hyperfocusRisk = extracted.proposed.hyperfocusRisk;
      if (acceptedFields.has("requiresTransitionSupport")) {
        next.requiresTransitionSupport = extracted.proposed.requiresTransitionSupport;
      }
      return next;
    });
    try {
      await resolveProposal({
        data: {
          accessToken: await getAccessToken(),
          proposalId: extracted.proposalId,
          status:
            accepted.length === 0
              ? "rejected"
              : accepted.length === 5
                ? "accepted"
                : "partially_accepted",
          acceptedFields: accepted,
        },
      });
    } catch {
      // Non-blocking — UI patch already applied locally.
    }
    setExtracted(null);
    setAcceptedFields(new Set());
  }

  async function dismissExtraction() {
    if (!extracted) return;
    try {
      await resolveProposal({
        data: {
          accessToken: await getAccessToken(),
          proposalId: extracted.proposalId,
          status: "rejected",
          acceptedFields: [],
        },
      });
    } catch {
      // ignore
    }
    setExtracted(null);
    setAcceptedFields(new Set());
  }

  // Zone names are customer-facing, so they go through i18n (never hardcoded).
  const ZONE_LABELS: Record<LocationZone, string> = {
    ground_floor: t("symbols:zones.ground_floor"),
    upstairs: t("symbols:zones.upstairs"),
    basement: t("symbols:zones.basement"),
    outside: t("symbols:zones.outside"),
    vehicle: t("symbols:zones.vehicle"),
    external: t("symbols:zones.external"),
    other: t("symbols:zones.other"),
  };

  async function refreshAfter<T>(promise: Promise<T>): Promise<T> {
    const result = await promise;
    await refresh();
    return result;
  }

  async function saveLocation() {
    const label = locForm.label.trim();
    if (!label) return;
    setStatus("saving");
    try {
      if (editingLocId) {
        await updateLocation({
          data: {
            accessToken: await getAccessToken(),
            locationId: editingLocId,
            label,
            zone: locForm.zone,
          },
        });
      } else {
        await createLocation({
          data: { accessToken: await getAccessToken(), label, zone: locForm.zone },
        });
      }
      await refresh();
      setLocForm({ label: "", zone: "ground_floor" });
      setEditingLocId(null);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 700);
    } catch {
      setMessage("Could not save location.");
      setStatus("error");
    }
  }

  async function deleteLocation(id: string) {
    setStatus("saving");
    try {
      await removeLocation({ data: { accessToken: await getAccessToken(), locationId: id } });
      await refresh();
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 700);
    } catch (err) {
      setMessage(
        err instanceof Error && err.message === "location-in-use"
          ? "Location is used by concepts — reassign first."
          : "Could not delete location.",
      );
      setStatus("error");
    }
  }
  void refreshAfter;

  const selectedSet = useMemo(
    () => state?.symbolSets.find((set) => set.id === selectedSetId) ?? state?.symbolSets[0] ?? null,
    [selectedSetId, state?.symbolSets],
  );
  const isAdmin = state?.currentUser.role === "admin";
  /**
   * Founder-only: the moderation filter, the shared-activity proposals and the
   * technical resolution badges. Tenant-scoped on purpose — the same login
   * inside the demo master or the onboarding template sees a normal family.
   */
  const isFounder = Boolean(state?.currentUser.isFounderTenant);

  const availableTags = state?.availableTags ?? [];
  const tagSuggestions = useMemo(() => availableTags.map((t) => t.tag), [availableTags]);

  /* The category editor works on one resolved row plus the pictures that
     actually carry this category — no separate cover-picker drawer. */
  const tagEditorRow = useMemo(
    () => (tagEditorFor ? (availableTags.find((tg) => tg.tag === tagEditorFor) ?? null) : null),
    [tagEditorFor, availableTags],
  );
  const tagCoverOptions = useMemo(
    () =>
      tagEditorFor
        ? (state?.matrixAssets ?? [])
            .filter((m) => m.asset?.signedUrl && (m.tags ?? []).includes(tagEditorFor))
            .map((m) => ({
              assetId: m.asset!.id,
              label: m.label,
              url: m.asset!.signedUrl!,
              storagePath: m.asset!.storagePath ?? null,
            }))
        : [],
    [tagEditorFor, state?.matrixAssets],
  );

  const hasAiMeta = (c: Concept) =>
    !!(c.behaviorNotes && c.behaviorNotes.trim()) ||
    !!c.energyImpact ||
    !!c.hyperfocusRisk ||
    !!c.locationId ||
    !!c.cognitiveLoadInt ||
    !!c.requiresTransitionSupport;
  /** How many micro-steps each activity owns — badge + filter read this. */
  const microStepCounts = useMemo(
    () =>
      microStepCountsByParent(
        (state?.concepts ?? []).map((c) => ({ parentConceptId: c.parentConceptId ?? null })),
      ),
    [state?.concepts],
  );
  const filteredConcepts = useMemo(() => {
    if (!state) return [];
    const needle = conceptQuery.trim().toLowerCase();
    return state.concepts.filter((c) => {
      // A micro-step belongs to its parent, never to the activity list.
      if (!isTopLevelConcept({ parentConceptId: c.parentConceptId ?? null })) return false;
      if (!matchesSingleTag(c.tags, filterTag)) return false;
      if (aiMetaFilter === "with" && !hasAiMeta(c)) return false;
      if (aiMetaFilter === "without" && hasAiMeta(c)) return false;
      if (
        !matchesEnergyFilter(
          { energyImpact: c.energyImpact, energyDelta: c.energyDelta ?? null },
          energyFilter,
        )
      ) {
        return false;
      }
      if (!matchesMicroStepFilter(microStepCounts.get(c.id) ?? 0, microStepFilter)) return false;
      if (autoLogFilter !== "all") {
        const asks = Boolean(c.autologKind);
        if (autoLogFilter === "with" && !asks) return false;
        if (autoLogFilter === "without" && asks) return false;
      }
      if (voiceFilter !== "all" && parseVoiceState(c.voiceState) !== voiceFilter) return false;
      if (childChoiceModeFilter !== "all" && resolveChildChoiceMode(c) !== childChoiceModeFilter) return false;
      // "Without a picture": the gap a curating parent wants to close next.
      if (imageFilter === "missing" && conceptsWithImage.has(c.id)) return false;
      // "Mine only" / "standard only": the same distinction the scope pill shows.
      if (scopeFilter !== "all") {
        const isStandard = state.conceptScopes?.[c.conceptKey]?.status === "standard";
        if (scopeFilter === "standard" && !isStandard) return false;
        if (scopeFilter === "own" && isStandard) return false;
      }
      if (needle) {
        const haystack = `${c.label} ${(c.tags ?? []).join(" ")}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [
    state,
    filterTag,
    aiMetaFilter,
    energyFilter,
    microStepFilter,
    autoLogFilter,
    microStepCounts,
    voiceFilter,
    scopeFilter,
    imageFilter,
    conceptsWithImage,
    conceptQuery,
    childChoiceModeFilter,
  ]);

  /** Top-level activities only — the "17 of 96" denominator. */
  const topLevelCount = useMemo(
    () =>
      (state?.concepts ?? []).filter((c) =>
        isTopLevelConcept({ parentConceptId: c.parentConceptId ?? null }),
      ).length,
    [state?.concepts],
  );
  /** Ranking by the child's own picks behaves like a filter for reset purposes. */
  const [childChoiceSort, setChildChoiceSort] = useState(false);
  const anyFilterActive =
    filterTag !== null ||
    aiMetaFilter !== "all" ||
    energyFilter !== "all" ||
    microStepFilter !== "all" ||
    autoLogFilter !== "all" ||
    voiceFilter !== "all" ||
    scopeFilter !== "all" ||
    imageFilter !== "all" ||
    childChoiceModeFilter !== "all" ||
    conceptQuery.trim() !== "" ||
    childChoiceSort;

  function resetConceptFilters() {
    setFilterTag(null);
    setAiMetaFilter("all");
    setEnergyFilter("all");
    setMicroStepFilter("all");
    setAutoLogFilter("all");
    setVoiceFilter("all");
    setScopeFilter("all");
    setImageFilter("all");
    setConceptQuery("");
    setChildChoiceSort(false);
    setChildChoiceModeFilter("all");
  }

  /** Counts per voice state, so the filter row can say how much work is left. */
  const voiceCounts = useMemo(() => {
    const counts = { all: 0, ready: 0, stale: 0, missing: 0 };
    for (const concept of state?.concepts ?? []) {
      counts.all += 1;
      counts[parseVoiceState(concept.voiceState)] += 1;
    }
    return counts;
  }, [state?.concepts]);

  /** Scope of a concept, falling back to "private" until the state arrives. */
  const scopeFor = (conceptKey: string): ConceptScopeStatus =>
    state?.conceptScopes?.[conceptKey]?.status ?? resolveConceptScopeStatus({ isCanonical: false });
  const scopeRole = isFounder ? "founder" : isAdmin ? "family_admin" : "member";

  /* ------------------------------------------------------------------ */
  /* Veto & Mitbestimmung — release flag, child ranking, insights.       */
  /* Energy is never rewritten silently; the insight only *proposes*.    */
  /* ------------------------------------------------------------------ */

  const [choiceBusyId, setChoiceBusyId] = useState<string | null>(null);
  const childChoiceStats = useMemo<ChildChoiceStat[]>(
    () =>
      (state?.concepts ?? []).map((c) => ({
        activityConceptId: c.id,
        chosenCount: c.childChoiceStats?.chosenCount ?? 0,
        vetoCount: c.childChoiceStats?.vetoCount ?? 0,
      })),
    [state?.concepts],
  );
  const childChoiceRank = useMemo(() => {
    const ranked = rankByChildChoice(
      (state?.concepts ?? []).filter((c) => (c.childChoiceStats?.chosenCount ?? 0) > 0),
      childChoiceStats,
    );
    return new Map(ranked.map((c, index) => [c.id, index + 1]));
  }, [state?.concepts, childChoiceStats]);

  async function toggleChildChoiceRelease(concept: Concept) {
    const next = !resolveChildChoiceRelease({
      childChoiceReleased: concept.childChoiceReleased ?? null,
      registryDefault: concept.registryDefault ?? null,
    });
    setChoiceBusyId(concept.id);
    try {
      await setChildChoiceReleaseFn({
        data: {
          accessToken: await getAccessToken(),
          conceptId: concept.id,
          released: next,
          propagateToAllFamilies: isFounder,
        },
      });
      setState((prev) =>
        prev
          ? {
              ...prev,
              concepts: prev.concepts.map((c) =>
                c.id === concept.id ? { ...c, childChoiceReleased: next } : c,
              ),
            }
          : prev,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("symbols:childChoice.failed"));
    } finally {
      setChoiceBusyId(null);
    }
  }

  /** One-tap accept of the energy PROPOSAL — never an automatic rewrite. */
  async function acceptChildChoiceEnergy(conceptId: string, delta: number) {
    await acceptChildChoiceEnergyProposalFn({
      data: { accessToken: await getAccessToken(), conceptId, delta },
    });
    setState((prev) =>
      prev
        ? {
            ...prev,
            concepts: prev.concepts.map((c) =>
              c.id === conceptId ? { ...c, energyDelta: delta } : c,
            ),
          }
        : prev,
    );
  }

  async function applyScopeAction(action: ConceptScopeAction) {
    if (!scopeTarget) return;
    setScopeBusy(true);
    setScopeError(null);
    try {
      const result = await setConceptScopeAction({
        data: { accessToken: await getAccessToken(), conceptId: scopeTarget.conceptId, action },
      });
      setState(result as SymbolsState);
      setScopeTarget(null);
    } catch (error) {
      setScopeError(error instanceof Error ? error.message : t("symbols:scope.failed"));
    } finally {
      setScopeBusy(false);
    }
  }

  useEffect(() => {
    let isMounted = true;
    async function load() {
      if (symbolsSessionState) {
        setState(symbolsSessionState);
        setSelectedSetId(symbolsSessionState.selectedSetId);
        setStatus("idle");
        return;
      }
      try {
        const result = await loadSymbols({ data: { accessToken: await getAccessToken() } });
        if (!isMounted) return;
        symbolsSessionState = result as SymbolsState;
        setState(symbolsSessionState);
        setSelectedSetId(symbolsSessionState.selectedSetId);
        setStatus("idle");
      } catch {
        if (isMounted) setStatus("error");
      }
    }
    void load();
    return () => {
      isMounted = false;
    };
  }, [loadSymbols]);

  async function getAccessToken() {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error("admin-auth-required");
    return accessToken;
  }

  async function refresh(nextSetId = selectedSetId) {
    const result = await loadSymbols({
      data: { accessToken: await getAccessToken(), selectedSetId: nextSetId },
    });
    symbolsSessionState = result as SymbolsState;
    setState(symbolsSessionState);
    setSelectedSetId(symbolsSessionState.selectedSetId);
    return symbolsSessionState;
  }

  /**
   * Tappable repair for a silent activity: record the spoken name now instead
   * of forcing a pointless re-save. Throws on failure so AsyncButton shows the
   * real reason rather than a fake success.
   */
  async function recordVoiceForConcept(conceptId: string) {
    const result = await recordVoiceFn({
      data: { accessToken: await getAccessToken(), conceptId },
    });
    await refresh();
    if (result.state !== "ready") {
      throw new Error(t(`symbols:voice.failedReason.${result.reason ?? "tts-failed"}`));
    }
  }

  /** Founder catch-up: record every activity that is still silent. */
  async function recordAllMissingVoices() {
    const result = await recordMissingVoicesFn({ data: { accessToken: await getAccessToken() } });
    await refresh();
    if (result.failed > 0) {
      throw new Error(
        t("symbols:voice.backfillPartial", { recorded: result.recorded, failed: result.failed }),
      );
    }
  }

  function fillConcept(concept: Concept) {
    setEditingConceptId(concept.id);
    setConceptEnergyDelta(
      typeof (concept as { energyDelta?: number | null }).energyDelta === "number"
        ? ((concept as { energyDelta?: number | null }).energyDelta as number)
        : null,
    );
    setConceptDrawerOpen(true);
    // Existing prompt -> collapsed (it must not intimidate); empty -> open.
    setPromptOpen(!(concept.activityPrompt ?? "").trim());
    setConceptForm({
      label: concept.label,
      conceptKey: concept.conceptKey,
      tags: concept.tags ?? [],
      defaultMinDurationSeconds: concept.defaultMinDurationSeconds,
      defaultEstimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
      defaultSafeSpace: concept.defaultSafeSpace,
      activityPrompt: concept.activityPrompt ?? "",
      location: concept.location ?? "",
      cognitiveLoad: concept.cognitiveLoad ?? "",
      behaviorNotes: concept.behaviorNotes ?? "",
      locationId: concept.locationId ?? "",
      energyImpact: concept.energyImpact ?? "",
      energyStepV2: isEnergyStepV2(concept.energyStepV2)
        ? concept.energyStepV2
        : energyStepV2FromDelta(concept.energyDelta ?? 0),
      afterglowTendency: isAfterglowTendency(concept.afterglowTendency)
        ? concept.afterglowTendency
        : "none",
      startFeel: isStartFeel(concept.startFeel) ? concept.startFeel : "nudge",
      afterBattery: isAfterBattery(concept.afterBattery)
        ? concept.afterBattery
        : batteryFromStep(isEnergyStepV2(concept.energyStepV2) ? concept.energyStepV2 : energyStepV2FromDelta(concept.energyDelta ?? 0)),
      afterglowOverride: isAfterglowTendency(concept.afterglowOverride) ? concept.afterglowOverride : null,
      hyperfocusRisk: !!concept.hyperfocusRisk,
      requiresTransitionSupport: !!concept.requiresTransitionSupport,
      cognitiveLoadInt: (concept.cognitiveLoadInt ?? 0) as 0 | CognitiveLoadInt,
      color: (concept.color ?? "") as "" | ConceptColor,
      microStepsMode: cleanMicroStepsMode(concept.microStepsMode),
      microStepSeconds: cleanMicroStepSeconds(concept.microStepSeconds),
      microStepsHandsOff: concept.microStepsHandsOff === true,
      autologKind: (concept.autologOwnKind ?? "") as "" | "none" | AutoLogKind,
      childChoiceMode: resolveChildChoiceMode(concept),
      flowChoiceReleased: concept.flowChoiceReleased ?? concept.registryFlowDefault ?? false,
      isBedtime: isBedtimeActivity({ isBedtime: concept.isBedtime, label: concept.label }),
      focusIcon: concept.focusIcon ?? "",
    });
    setConceptSnapshot({
      label: concept.label,
      conceptKey: concept.conceptKey,
      tags: concept.tags ?? [],
      defaultMinDurationSeconds: concept.defaultMinDurationSeconds,
      defaultEstimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
      defaultSafeSpace: concept.defaultSafeSpace,
      activityPrompt: concept.activityPrompt ?? "",
      location: concept.location ?? "",
      cognitiveLoad: concept.cognitiveLoad ?? "",
      behaviorNotes: concept.behaviorNotes ?? "",
      locationId: concept.locationId ?? "",
      energyImpact: concept.energyImpact ?? "",
      energyStepV2: isEnergyStepV2(concept.energyStepV2)
        ? concept.energyStepV2
        : energyStepV2FromDelta(concept.energyDelta ?? 0),
      afterglowTendency: isAfterglowTendency(concept.afterglowTendency)
        ? concept.afterglowTendency
        : "none",
      startFeel: isStartFeel(concept.startFeel) ? concept.startFeel : "nudge",
      afterBattery: isAfterBattery(concept.afterBattery)
        ? concept.afterBattery
        : batteryFromStep(isEnergyStepV2(concept.energyStepV2) ? concept.energyStepV2 : energyStepV2FromDelta(concept.energyDelta ?? 0)),
      afterglowOverride: isAfterglowTendency(concept.afterglowOverride) ? concept.afterglowOverride : null,
      hyperfocusRisk: !!concept.hyperfocusRisk,
      requiresTransitionSupport: !!concept.requiresTransitionSupport,
      cognitiveLoadInt: (concept.cognitiveLoadInt ?? 0) as 0 | CognitiveLoadInt,
      color: (concept.color ?? "") as "" | ConceptColor,
      microStepsMode: cleanMicroStepsMode(concept.microStepsMode),
      microStepSeconds: cleanMicroStepSeconds(concept.microStepSeconds),
      microStepsHandsOff: concept.microStepsHandsOff === true,
      autologKind: (concept.autologOwnKind ?? "") as "" | "none" | AutoLogKind,
      childChoiceMode: resolveChildChoiceMode(concept),
      flowChoiceReleased: concept.flowChoiceReleased ?? concept.registryFlowDefault ?? false,
      isBedtime: isBedtimeActivity({ isBedtime: concept.isBedtime, label: concept.label }),
      focusIcon: concept.focusIcon ?? "",
    });
    setFocusLabel(false);
    // The drawer content just swapped (often a micro-step opened from far
    // down the list) — put the parent back at the top of the new form.
    scrollAdminDrawerToTop();
  }

  /**
   * Energy Ledger override: persists immediately for an existing concept so the
   * ladder never disagrees with the coarse charge/drain radio above it.
   */
  async function applyConceptEnergyDelta(delta: number) {
    setConceptEnergyDelta(delta);
    if (!editingConceptId) return;
    try {
      await saveConceptEnergyDelta({
        data: { accessToken: await getAccessToken(), conceptId: editingConceptId, delta },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  /**
   * Duplicate: server-side copy of everything descriptive, then the editor
   * opens on the new row. No unsaved ghost that a swipe could destroy.
   */
  async function duplicateConceptRow(conceptId: string) {
    setDuplicatingId(conceptId);
    try {
      const result = (await duplicateConcept({
        data: { accessToken: await getAccessToken(), conceptId },
      })) as SymbolsState & { duplicatedConceptId?: string };
      setState(result);
      const created = result.concepts.find((c) => c.id === result.duplicatedConceptId);
      if (created) {
        fillConcept(created);
        setConceptDrawerOpen(true);
        setFocusLabel(true);
      }
    } finally {
      setDuplicatingId(null);
    }
  }

  async function saveConcept(): Promise<{
    conceptId: string;
    state: SymbolsState;
  } | null> {
    if (!conceptForm.label.trim()) return null;
    // Renaming (or a brand-new activity) means the bear has to record the
    // spoken line — that is the slow part, so we announce it.
    const previousLabel = editingConceptId
      ? ((state?.concepts ?? []).find((c) => c.id === editingConceptId)?.label ?? "")
      : "";
    setSavePhase(
      !editingConceptId || previousLabel.trim() !== conceptForm.label.trim() ? "voice" : "saving",
    );
    setStatus("saving");
    try {
      const payload = {
        accessToken: await getAccessToken(),
        label: conceptForm.label,
        // The machine key is derived from the label — parents never see or
        // type a slug. Existing concepts keep their key so links stay stable.
        conceptKey:
          conceptForm.conceptKey ||
          uniqueConceptKey(
            conceptForm.label,
            (state?.concepts ?? []).map((c) => c.conceptKey),
          ),
        tags: conceptForm.tags,
        activityPrompt: conceptForm.activityPrompt || null,
        defaultMinDurationSeconds: conceptForm.defaultMinDurationSeconds,
        defaultEstimatedDurationMinutes: conceptForm.defaultEstimatedDurationMinutes,
        defaultSafeSpace: conceptForm.defaultSafeSpace,
        location: conceptForm.location.trim() || null,
        cognitiveLoad: conceptForm.cognitiveLoad || null,
        behaviorNotes: conceptForm.behaviorNotes.trim() || null,
        locationId: conceptForm.locationId || null,
        energyImpact: conceptForm.energyImpact || null,
        energyStepV2: conceptForm.energyStepV2,
        afterglowTendency: conceptForm.afterglowTendency,
        startFeel: conceptForm.startFeel,
        afterBattery: conceptForm.afterBattery,
        afterglowOverride: conceptForm.afterglowOverride,
        hyperfocusRisk: conceptForm.hyperfocusRisk,
        requiresTransitionSupport: conceptForm.requiresTransitionSupport,
        cognitiveLoadInt: conceptForm.cognitiveLoadInt || null,
        color: conceptForm.color || null,
        microStepsMode: conceptForm.microStepsMode,
        microStepSeconds: conceptForm.microStepSeconds,
        microStepsHandsOff: conceptForm.microStepsHandsOff,
        autologKind: conceptForm.autologKind || null,
        childChoiceMode: conceptForm.childChoiceMode,
        flowChoiceReleased: conceptForm.flowChoiceReleased,
        isBedtime: conceptForm.isBedtime,
        focusIcon: conceptForm.focusIcon || null,
      };
      const wasCreating = !editingConceptId;
      const result = editingConceptId
        ? await updateConcept({
            data: { ...payload, conceptId: editingConceptId, propagateToAllFamilies },
          })
        : await createConcept({ data: payload });
      const nextState = result as SymbolsState & { createdConceptId?: string };
      {
        const savedId = editingConceptId ?? nextState.createdConceptId;
        const saved = nextState.concepts.find((c) => c.id === savedId);
        if (saved) requestContentTranslation([{ entityType: "activity_concept", entityId: saved.conceptKey, field: "label", text: saved.label }]);
        else requestContentTranslation();
      }
      setState(nextState);
      symbolsSessionState = nextState;
      pingSymbolsChanged();
      if (wasCreating && nextState.createdConceptId) {
        const created = nextState.concepts.find((concept) => concept.id === nextState.createdConceptId);
        const matrix = nextState.matrixAssets.find((row) => row.conceptId === nextState.createdConceptId);
        if (created) {
          const payload = {
            conceptId: created.id,
            label: created.label,
            glyph: matrix?.glyph ?? "□",
            defaultMinDurationSeconds: created.defaultMinDurationSeconds,
            defaultEstimatedDurationMinutes: created.defaultEstimatedDurationMinutes,
          };
          // Guided mode saves silently for the picture step; the caller (e.g.
          // Live inserting it into today) only hears about it on "Fertig".
          if (guidedOpenRef.current) pendingCreatedRef.current = payload;
          else onCreated?.(payload);
        }
      }
      const propagation = (result as { propagation?: unknown }).propagation as
        | { updated: number; skipped: number }
        | { failed: true }
        | null
        | undefined;
      if (propagation && "failed" in propagation) {
        toast.error(t("symbols:scope.propagate.failed"));
      } else if (propagation) {
        toast.success(
          t("symbols:scope.propagate.result", {
            updated: propagation.updated,
            skipped: propagation.skipped,
          }),
        );
      }
      setPropagateToAllFamilies(false);
      const createdId = wasCreating ? nextState.createdConceptId : null;
      if (createdId) {
        /* Name → picture must stay ONE chain: keep the editor open, switch it
         * silently into edit mode for the fresh activity and jump to the
         * picture card, which is now unlocked. */
        setEditingConceptId(createdId);
        setConceptSnapshot({ ...conceptForm } as Record<string, unknown>);
        setStatus("saved");
        window.setTimeout(() => {
          setStatus("idle");
          jumpToCard("activity-editor-picture");
        }, 250);
      } else {
        /* Header save is also the safe mid-edit checkpoint. Keep the shared
         * editor open and make the just-saved values the new dirty baseline. */
        setConceptSnapshot({ ...conceptForm } as Record<string, unknown>);
        setStatus("saved");
        window.setTimeout(() => setStatus("idle"), 900);
      }
      const persistedId = createdId ?? editingConceptId;
      return persistedId ? { conceptId: persistedId, state: nextState } : null;
    } catch (error) {
      /* A swallowed failure is worse than a visible one: the editor used to
       * look saved while nothing was written, and the next swipe asked whether
       * to discard the work. Re-throw so `AsyncButton` shows the real reason,
       * the drawer stays open and the snapshot (below, success path only) keeps
       * the values dirty until they truly landed. */
      setMessage(t("planner:conceptEditor.saveFailed"));
      setStatus("error");
      throw error instanceof Error ? error : new Error(String(error));
    } finally {
      setSavePhase("idle");
    }
  }

  /* ------------------------------------------------------------------ */
  /* Spoonfeeding — micro-steps.                                         */
  /* A step is a normal activity with `parentConceptId`, so it inherits   */
  /* picture, bear voice, prompt and veto for free. Only order and the    */
  /* release mode live here.                                             */
  /* ------------------------------------------------------------------ */
  const microStepsOfEditing = useMemo(() => {
    if (!editingConceptId) return [] as Concept[];
    return orderedMicroSteps(
      (state?.concepts ?? []).map((c) => ({
        ...c,
        parentConceptId: c.parentConceptId ?? null,
        stepPosition: c.stepPosition ?? null,
      })),
      editingConceptId,
    ) as Concept[];
  }, [state?.concepts, editingConceptId]);

  /**
   * A micro-step has no micro-steps of its own: steps are one level deep by
   * design, so the whole Spoonfeeding card is hidden while editing a step.
   */
  const editingIsMicroStep = useMemo(() => {
    if (!editingConceptId) return false;
    const row = (state?.concepts ?? []).find((c) => c.id === editingConceptId);
    return Boolean(row?.parentConceptId);
  }, [state?.concepts, editingConceptId]);

  /**
   * What the day will actually ask: the family's own choice, otherwise the
   * founder's curated default from the shared vocabulary.
   */
  const autoLogEffectiveKind = useMemo(() => {
    const row = (state?.concepts ?? []).find((c) => c.id === editingConceptId);
    return effectiveAutoLogKind(conceptForm.autologKind, row?.autologRegistryDefault ?? null);
  }, [state?.concepts, editingConceptId, conceptForm.autologKind]);

  /* ------------------------------------------------------------------ */
  /* Second door to the picture workshop.                                */
  /* The matrix drawer is NOT rebuilt here — we reuse its exact state so   */
  /* generating or replacing a picture from the activity editor is the     */
  /* same code path, just opened from a different room.                   */
  /* Layers: see DRAWER_LAYERS — one ladder, one place.                    */
  /* ------------------------------------------------------------------ */
  const [imageDoorFromEditor, setImageDoorFromEditor] = useState(false);
  /** Prompt just typed in an editor, handed to the workshop unsaved. */
  const promptSeedRef = useRef<string | null>(null);

  function openImageWorkshop(
    conceptId: string,
    typedPrompt?: string,
    stateOverride?: SymbolsState,
  ) {
    const sourceState = stateOverride ?? state;
    const matrix = sourceState?.matrixAssets.find((m) => m.conceptId === conceptId);
    if (!matrix || !selectedSetId) {
      toast.error(t("symbols:imageDoors.noTheme"));
      return;
    }
    // The bear must draw what the parent JUST wrote, not the stored version.
    promptSeedRef.current = typedPrompt?.trim() ? typedPrompt : null;
    setImageDoorFromEditor(true);
    setGenerationTarget(matrix);
    setCopyState("idle");
    setPromptCopiedOnce(false);
    setGenerationError(null);
  }

  function pickImageForConcept(conceptId: string, file: File, stateOverride?: SymbolsState) {
    const sourceState = stateOverride ?? state;
    const matrix = sourceState?.matrixAssets.find((m) => m.conceptId === conceptId);
    if (!matrix || !selectedSetId) {
      toast.error(t("symbols:imageDoors.noTheme"));
      return;
    }
    setImageDoorFromEditor(true);
    setPendingUpload({ matrix, file });
  }

  /**
   * The two picture buttons, verbatim from the matrix: upload/replace and
   * "generate with AI". Both stay disabled until the image description says
   * enough for the bear to draw something.
   */
  function renderImageDoors(conceptId: string | null, prompt: string) {
    const ready = isActivityImagePromptReady(prompt);
    if (!ready) {
      return <p className="mt-2 text-sm text-slate-700">{t("symbols:imageDoors.needPrompt")}</p>;
    }
    const assetWorkBusy = conceptId
      ? uploadingConceptId === conceptId || generatingConceptId === conceptId
      : savePhase !== "idle";
    /* A new, unsaved activity has no id yet: `null === null` used to read as
       "uploading / generating" and the doors looked stuck until reopen. */
    const busyUpload = conceptId !== null && uploadingConceptId === conceptId;
    const busyGenerate = conceptId !== null && generatingConceptId === conceptId;
    const hasAsset = conceptId ? conceptsWithImage.has(conceptId) : false;
    return (
      <div className="mt-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <label
            className={cn(
              "inline-flex h-11 items-center justify-center rounded-full bg-muted px-4 text-sm font-semibold text-foreground",
                assetWorkBusy
                ? "pointer-events-none opacity-50"
                : "cursor-pointer",
            )}
          >
            {busyUpload
              ? t("symbols:store.matrix.uploading")
              : hasAsset
                ? t("symbols:store.matrix.replace")
                : t("symbols:store.matrix.upload")}
            <input
              type="file"
              accept={IMAGE_ACCEPT_ATTRIBUTE}
              disabled={assetWorkBusy}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void (async () => {
                  if (conceptId) {
                    pickImageForConcept(conceptId, file);
                    return;
                  }
                  try {
                    const saved = await ensureImageConcept();
                    if (saved) pickImageForConcept(saved.conceptId, file, saved.state);
                  } catch (error) {
                    // Not an AsyncButton: the hidden file input has to toast itself.
                    toast.error(
                      error instanceof Error
                        ? error.message
                        : t("planner:conceptEditor.saveFailed"),
                    );
                  }
                })();
              }}
            />
          </label>
          <PremiumActionButton
            action="symbol_generation"
            hidePrice
            onClick={async () => {
              if (conceptId) {
                openImageWorkshop(conceptId, prompt);
                return;
              }
              const saved = await ensureImageConcept();
              if (saved) openImageWorkshop(saved.conceptId, prompt, saved.state);
            }}
            disabled={assetWorkBusy}
            className="h-11 w-full px-4 text-sm"
          >
            {busyGenerate
              ? t("symbols:generator.generating")
              : t("symbols:generator.generateWithAi")}
          </PremiumActionButton>
        </div>
      </div>
    );
  }

  function ensureImageConcept() {
    if (editingConceptId && state) {
      return Promise.resolve({ conceptId: editingConceptId, state });
    }
    return runSingleFlight(firstImageSaveRef.current, saveConcept);
  }

  /* ------------------------------------------------------------------ */
  /* Micro-step detail editor — a nested drawer with only the three       */
  /* things a step owns: name, its own timer, image description.          */
  /* Everything else is inherited from the parent activity by design.     */
  /* ------------------------------------------------------------------ */
  const [stepEditor, setStepEditor] = useState<{
    stepId: string;
    parentLabel: string;
    index: number;
    label: string;
    activityPrompt: string;
    ownTimer: boolean;
    seconds: number | null;
  } | null>(null);
  const [stepSaving, setStepSaving] = useState(false);
  /** Deleting a step always asks first — a step can carry artwork and voice. */
  const [confirmStepDelete, setConfirmStepDelete] = useState(false);

  function openStepEditor(step: Concept, index: number) {
    setConfirmStepDelete(false);
    const seconds = cleanMicroStepSeconds(step.microStepSeconds);

    setStepEditor({
      stepId: step.id,
      parentLabel: conceptForm.label,
      index,
      label: step.label,
      activityPrompt: step.activityPrompt ?? "",
      ownTimer: typeof seconds === "number" && seconds > 0,
      seconds: typeof seconds === "number" && seconds > 0 ? seconds : null,
    });
  }

  /**
   * PATCH semantics: everything the step already carries is sent back
   * unchanged, only the three editable fields move. Nothing is silently
   * reset just because this small form does not show it.
   */
  async function saveStepEditor() {
    if (!stepEditor) return;
    const row = (state?.concepts ?? []).find((c) => c.id === stepEditor.stepId);
    if (!row || !stepEditor.label.trim()) return;
    setStepSaving(true);
    try {
      const result = await updateConcept({
        data: {
          accessToken: await getAccessToken(),
          conceptId: row.id,
          label: stepEditor.label.trim(),
          conceptKey: row.conceptKey,
          tags: row.tags ?? [],
          activityPrompt: stepEditor.activityPrompt.trim() || null,
          defaultMinDurationSeconds: row.defaultMinDurationSeconds,
          defaultEstimatedDurationMinutes: row.defaultEstimatedDurationMinutes ?? null,
          defaultSafeSpace: row.defaultSafeSpace,
          location: row.location,
          cognitiveLoad: row.cognitiveLoad,
          behaviorNotes: row.behaviorNotes,
          locationId: row.locationId,
          energyImpact: row.energyImpact,
          hyperfocusRisk: row.hyperfocusRisk,
          requiresTransitionSupport: row.requiresTransitionSupport,
          cognitiveLoadInt: row.cognitiveLoadInt,
          color: row.color,
          // A step never owns steps of its own.
          microStepsMode: "off" as MicroStepsMode,
          microStepSeconds: stepEditor.ownTimer ? (stepEditor.seconds ?? null) : null,
          microStepsHandsOff: false,
          autologKind: null,
          propagateToAllFamilies,
        },
      });
      setState(result as SymbolsState);
      setStepEditor(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setStepSaving(false);
    }
  }

  /** New step: named by the parent right after it appears, like a new activity. */
  async function addMicroStep(parentId: string) {
    const label = t("symbols:microSteps.newStepLabel", {
      index: microStepsOfEditing.length + 1,
    });
    const result = await createConcept({
      data: {
        accessToken: await getAccessToken(),
        label,
        conceptKey: uniqueConceptKey(
          label,
          (state?.concepts ?? []).map((c) => c.conceptKey),
        ),
        tags: [],
        parentConceptId: parentId,
        stepPosition: nextStepPosition(
          microStepsOfEditing.map((c) => ({
            id: c.id,
            parentConceptId: c.parentConceptId ?? null,
            stepPosition: c.stepPosition ?? null,
            label: c.label,
          })),
        ),
        defaultMinDurationSeconds: 0,
        defaultSafeSpace: false,
      },
    });
    setState(result as SymbolsState);
  }

  /* AI proposal for steps: a DRAFT the parent edits, never a silent write. */
  const [stepDraft, setStepDraft] = useState<string[] | null>(null);

  async function proposeMicroSteps(parentId: string) {
    const result = (await suggestSteps({
      data: { accessToken: await getAccessToken(), conceptId: parentId },
    })) as { steps: string[] };
    setStepDraft(result.steps);
  }

  /** Write the edited draft as real steps, in the parent's order. */
  async function applyStepDraft(parentId: string) {
    const labels = (stepDraft ?? []).map((l) => l.trim()).filter(Boolean);
    if (labels.length === 0) return;
    const token = await getAccessToken();
    const takenKeys = (state?.concepts ?? []).map((c) => c.conceptKey);
    let position = nextStepPosition(
      microStepsOfEditing.map((c) => ({
        id: c.id,
        parentConceptId: c.parentConceptId ?? null,
        stepPosition: c.stepPosition ?? null,
        label: c.label,
      })),
    );
    let latest: SymbolsState | null = null;
    for (const label of labels) {
      const conceptKey = uniqueConceptKey(label, takenKeys);
      takenKeys.push(conceptKey);
      latest = (await createConcept({
        data: {
          accessToken: token,
          label,
          conceptKey,
          tags: [],
          parentConceptId: parentId,
          stepPosition: position,
          defaultMinDurationSeconds: 0,
          defaultSafeSpace: false,
        },
      })) as SymbolsState;
      position += 1;
    }
    if (latest) setState(latest);
    setStepDraft(null);
  }

  /** Move one step up or down and renumber, so positions stay 1..n. */
  async function moveMicroStep(stepId: string, direction: -1 | 1) {
    const current = microStepsOfEditing.map((c) => ({
      id: c.id,
      parentConceptId: c.parentConceptId ?? null,
      stepPosition: c.stepPosition ?? null,
      label: c.label,
    }));
    const index = current.findIndex((c) => c.id === stepId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= current.length) return;
    const reordered = current.slice();
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const renumbered = renumberSteps(reordered);
    setStatus("saving");
    try {
      const token = await getAccessToken();
      let latest: SymbolsState | null = null;
      for (const row of renumbered) {
        const source = microStepsOfEditing.find((c) => c.id === row.id);
        if (!source || (source.stepPosition ?? null) === row.stepPosition) continue;
        latest = (await updateConcept({
          data: {
            accessToken: token,
            conceptId: row.id,
            label: source.label,
            conceptKey: source.conceptKey,
            tags: source.tags ?? [],
            parentConceptId: editingConceptId,
            stepPosition: row.stepPosition,
            defaultMinDurationSeconds: source.defaultMinDurationSeconds,
            defaultSafeSpace: source.defaultSafeSpace,
          },
        })) as SymbolsState;
      }
      if (latest) setState(latest);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 700);
    } catch {
      setMessage(t("symbols:microSteps.reorderFailed"));
      setStatus("error");
    }
  }

  async function deleteConcept(conceptId: string) {
    setStatus("saving");
    try {
      const result = await removeConcept({
        data: { accessToken: await getAccessToken(), conceptId },
      });
      setState(result as SymbolsState);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch {
      setMessage("Could not remove concept.");
      setStatus("error");
    }
  }

  function fillSet(set: SymbolSet) {
    setEditingSetId(set.id);
    setSetForm({
      name: set.name,
      description: set.description ?? "",
      licenseNotes: set.licenseNotes ?? "",
      designPrompt: set.designPrompt ?? "",
    });
  }

  async function saveSet() {
    if (!setForm.name.trim()) return;
    setStatus("saving");
    try {
      const payload = {
        accessToken: await getAccessToken(),
        name: setForm.name,
        description: setForm.description || null,
        licenseNotes: setForm.licenseNotes || null,
        designPrompt: setForm.designPrompt || null,
      };
      const result = editingSetId
        ? await updateSet({ data: { ...payload, setId: editingSetId } })
        : await createSet({ data: payload });
      setState(result as SymbolsState);
      setSelectedSetId((result as SymbolsState).selectedSetId);
      setSetForm({ name: "", description: "", licenseNotes: "", designPrompt: "" });
      setEditingSetId(null);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch {
      setMessage("Could not save symbol set.");
      setStatus("error");
    }
  }

  async function openSet(setId: string) {
    setSelectedSetId(setId);
    setStatus("loading");
    try {
      await refresh(setId);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  async function activate(set: { id: string; coverageCount: number }) {
    if (!isAdmin) return;
    if (set.coverageCount < (state?.concepts.length ?? 0)) {
      const ok = window.confirm(
        "This set is missing images for some concepts. Missing concepts will use glyph fallbacks. Activate anyway?",
      );
      if (!ok) return;
    }
    setStatus("saving");
    try {
      const result = (await activateSet({
        data: { accessToken: await getAccessToken(), setId: set.id },
      })) as SymbolsState & {
        deviceSymbols?: {
          activeSymbolSet: { id: string | null; name: string | null; updatedAt: string | null };
          activeSymbols: Array<CloudActiveSymbol & { signedUrl?: string | null }>;
        };
      };
      setState(result);
      setSelectedSetId(set.id);

      // Wave 2 — IDB snapshot mirror removed. The realtime channel
      // re-publishes the new active set to /admin/queue and the kid
      // planner; no local cache write needed.

      pingSymbolsChanged();
      setMessage("Symbol set activated.");

      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch {
      setMessage("Could not activate symbol set.");
      setStatus("error");
    }
  }

  /**
   * Subscribed theme: drop our own image for one activity so the curator's
   * artwork (and every future update to it) shows again.
   */
  async function resetOverride(conceptId: string) {
    const setId = activeStoreSet?.id ?? selectedSetId;
    if (!setId) return;
    try {
      const next = (await resetOverrideFn({
        data: { accessToken: await getAccessToken(), setId, conceptId },
      })) as SymbolsState;
      setState(next);
      pingSymbolsChanged();
      toast.success(t("symbols:store.matrix.resetOverrideDone"));
    } catch {
      toast.error(t("symbols:store.matrix.resetOverrideFailed"));
    }
  }

  /**
   * Founder-only: read the real pixel size of artwork saved before dimensions
   * were tracked, so the "small image" badge stops guessing.
   */
  async function measureAssetDimensions() {
    const setId = activeStoreSet?.id ?? selectedSetId;
    if (!setId) return;
    const result = (await backfillDimensionsFn({
      data: { accessToken: await getAccessToken(), setId },
    })) as { measured: number; remaining: number; state: SymbolsState };
    setState(result.state);
    toast.success(
      t("symbols:store.matrix.measureDone", {
        count: result.measured,
        remaining: result.remaining,
      }),
    );
  }

  /* ── Theme Store handlers ─────────────────────────────────────────────── */

  const allStoreSets = useMemo<StoreSet[]>(() => {
    const owned = (state?.symbolSets ?? []).map((set) => ({
      id: set.id,
      name: set.name,
      description: set.description,
      designPrompt: set.designPrompt,
      designType: set.designType ?? "vector",
      hardConstraints: set.hardConstraints ?? null,

      licenseNotes: set.licenseNotes,
      visibility: set.visibility,
      contentType: set.contentType,
      moderationState: set.moderationState,
      flagCount: set.flagCount,
      coverageCount: set.coverageCount,
      ownedByMe: set.ownedByMe !== false,
      subscribed: set.subscribed === true,
      overrideCount: set.overrideCount ?? 0,
      isActive: set.isActive,
      previewAssets: set.previewAssets.map((a) => ({
        id: a.id,
        signedUrl: a.signedUrl,
        storagePath: a.storagePath ?? null,
        altText: a.altText || a.label,
        label: a.label,
      })),
    }));
    const shared = (state?.communitySets ?? []).map((set) => ({
      id: set.id,
      name: set.name,
      description: set.description,
      designPrompt: set.designPrompt,
      licenseNotes: null,
      visibility: set.visibility,
      contentType: set.contentType,
      moderationState: set.moderationState,
      flagCount: set.flagCount,
      coverageCount: set.coverageCount,
      ownedByMe: false,
      designType: set.designType ?? "vector",
      previewAssets: set.previewAssets,
    }));
    // The subscribed theme arrives through BOTH lists (own state + store
    // listing); the state entry wins because it knows `isActive`.
    const ownedIds = new Set(owned.map((set) => set.id));
    return sortStoreSets(
      [...owned, ...shared.filter((set) => !ownedIds.has(set.id))],
      i18n.language,
    );
  }, [state?.symbolSets, state?.communitySets, i18n.language]);

  const storeCounts = useMemo(() => {
    const counts: Partial<Record<SetFilterKey, number>> = {};
    for (const set of allStoreSets) {
      counts[set.visibility] = (counts[set.visibility] ?? 0) + 1;
      if (set.moderationState === "flagged") counts.flagged = (counts.flagged ?? 0) + 1;
    }
    return counts;
  }, [allStoreSets]);

  const visibleStoreSets = useMemo(() => {
    if (storeFilters.length === 0) return allStoreSets;
    return allStoreSets.filter((set) =>
      storeFilters.some((key) =>
        key === "flagged" ? set.moderationState === "flagged" : set.visibility === key,
      ),
    );
  }, [allStoreSets, storeFilters]);

  function toggleStoreFilter(key: SetFilterKey) {
    setStoreFilters((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  function openStoreSet(set: StoreSet) {
    setActiveStoreSet(set);
    if (set.moderationState === "flagged" && isFounder && !set.ownedByMe) {
      void openModeration(set);
      return;
    }
    setEditorOpen(true);
    // Own sets: pull this set's matrix in the background so the nested edit
    // drawer is ready the moment the parent taps the CTA.
    if ((set.ownedByMe || set.subscribed) && set.id !== selectedSetId) void openSet(set.id);
  }

  async function openModeration(set: StoreSet) {
    setModerationOpen(true);
    setModerationDetail(null);
    try {
      const flagged = (await listFlagged({
        data: { accessToken: await getAccessToken() },
      })) as FlaggedSetDetail[];
      setModerationDetail(flagged.find((entry) => entry.setId === set.id) ?? null);
    } catch {
      setModerationDetail(null);
    }
  }

  /** Read-only browse of a shared set — fetch on demand, never cached stale. */
  async function openBrowse(set: StoreSet) {
    setBrowseTiles([]);
    setBrowseLoading(true);
    setBrowseOpen(true);
    try {
      const tiles = (await loadSharedAssets({
        data: {
          accessToken: await getAccessToken(),
          setId: set.id,
          locale: i18n.language?.startsWith("en") ? "en" : "de",
        },
      })) as BrowseTile[];
      setBrowseTiles(tiles);
    } catch {
      setBrowseTiles([]);
    } finally {
      setBrowseLoading(false);
    }
  }

  async function saveStoreSet(input: {
    name: string;
    description: string;
    licenseNotes: string;
    designPrompt: string;
    designType: "vector" | "photo";
    hardConstraints: string;
  }) {
    if (!activeStoreSet) return;
    const result = await updateSet({
      data: {
        accessToken: await getAccessToken(),
        setId: activeStoreSet.id,
        name: input.name,
        description: input.description || null,
        licenseNotes: input.licenseNotes || null,
        designPrompt: input.designPrompt || null,
        designType: input.designType,
        hardConstraints: input.hardConstraints || null,
      },
    });
    setState(result as SymbolsState);
    setEditorOpen(false);
  }

  async function loadPublishPreview() {
    if (!activeStoreSet) throw new Error("no-set");
    return (await previewPublish({
      data: { accessToken: await getAccessToken(), setId: activeStoreSet.id },
    })) as PublishPreview;
  }

  async function runStoreAction(fn: (token: string, setId: string) => Promise<unknown>) {
    if (!activeStoreSet) return;
    await fn(await getAccessToken(), activeStoreSet.id);
    await refresh(selectedSetId ?? undefined);
    setEditorOpen(false);
    setModerationOpen(false);
  }

  /** Founder queue: canonical-concept proposals coming from any tenant. */
  async function openProposals() {
    const rows = (await listProposals({
      data: { accessToken: await getAccessToken() },
    })) as ConceptProposal[];
    setProposals(rows);
    setProposalsOpen(true);
  }

  async function handleResolveProposal(requestId: string, action: "approve" | "reject") {
    await resolveConceptRequest({
      data: { accessToken: await getAccessToken(), requestId, action },
    });
    const rows = (await listProposals({
      data: { accessToken: await getAccessToken() },
    })) as ConceptProposal[];
    setProposals(rows);
    await refresh(selectedSetId ?? undefined);
  }

  async function uploadMatrixImage(
    matrix: MatrixAsset,
    file: File | undefined,
    contentType: "ai_based" | "personal_photo",
  ) {
    if (!file || !selectedSetId) return;
    if (symbolUpload.busy) return; // one upload at a time
    setUploadingConceptId(matrix.conceptId);
    setFailedUpload(null);
    setStatus("saving");

    setMessage(t("symbols:store.matrix.optimizing"));
    try {
      const accessToken = await getAccessToken();
      let storagePath = "";
      // Unified pipeline: compress with the shared `symbol` preset, then PUT
      // straight into the private symbol-assets bucket via a scoped ticket.
      const optimized = await symbolUpload.upload({
        file,
        preset: "symbol",
        bucket: "symbol-assets",
        visibility: "private",
        requestTicket: async ({ fileName, mimeType, sizeBytes }) => {
          setMessage(t("symbols:store.matrix.uploadingOptimized"));
          const upload = await createUploadUrl({
            data: {
              accessToken,
              setId: selectedSetId,
              conceptId: matrix.conceptId,
              fileName,
              fileSizeBytes: sizeBytes,
              mimeType,
              contentType,
            },
          });
          storagePath = upload.storagePath;
          return { storagePath: upload.storagePath, token: upload.token };
        },
      });
      if (!optimized) return;
      const result = await saveAsset({
        data: {
          accessToken,
          setId: selectedSetId,
          conceptId: matrix.conceptId,
          storagePath,
          altText: matrix.label,
          visualComplexity: matrix.asset?.visualComplexity ?? 1,
          // Root cause of the share-block: this field used to be dropped here,
          // so the server fell back to the safe default (personal_photo).
          contentType,
          optimization: {
            originalSizeBytes: optimized.originalBytes,
            optimizedSizeBytes: optimized.bytes,
            width: optimized.width,
            height: optimized.height,
            mimeType: optimized.mimeType,
          },
        },
      });
      setState(result as SymbolsState);
      pingSymbolsChanged();
      flashDone(matrix.conceptId);
      setMessage(
        t("symbols:store.matrix.optimizedTo", {
          kb: Math.max(1, Math.round(optimized.bytes / 1024)),
        }),
      );
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch (err) {
      // The previous thumbnail stays untouched; the row offers an inline retry
      // with the same file and the same privacy declaration.
      // The REASON is shown, not just "failed" — a rejected file format (iPad
      // HEIC) and a dead network need different reactions from the founder.
      // A server-side size rejection must not read as "reload the page" —
      // reloading never helps, choosing a smaller picture does.
      const rawMessage = err instanceof Error ? err.message : String(err);
      const sizeRejected = /symbol-image-size-invalid|fileSizeBytes|too_big/i.test(rawMessage);
      let reason = err instanceof ImageUploadError ? err.reason : "upload";
      if (reason === "authorize" && sizeRejected) reason = "size";
      console.error("[uploadMatrixImage] failed", {
        reason,
        conceptId: matrix.conceptId,
        setId: selectedSetId,
        fileType: file.type || "(unknown)",
        fileBytes: file.size,
        message: err instanceof Error ? err.message : String(err),
      });
      setFailedUpload({ conceptId: matrix.conceptId, file, contentType, reason });
      setMessage(t(`symbols:store.matrix.uploadFailedReason.${reason}`));
      setStatus("error");
    } finally {
      setUploadingConceptId(null);
    }
  }

  /**
   * Retroactive privacy correction. Fixing a wrongly declared photo lifts the
   * community share lock on the whole set (the DB recalculates the rollup).
   */
  async function correctContentType(
    contentType: "ai_based" | "personal_photo",
    assetIds: string[] | null,
  ) {
    if (!selectedSetId) return;
    setContentTypeBusyAssetId(assetIds?.length === 1 ? assetIds[0]! : "all");
    setStatus("saving");
    try {
      const result = await setAssetContentType({
        data: { accessToken: await getAccessToken(), setId: selectedSetId, assetIds, contentType },
      });
      setState(result as SymbolsState);
      setMessage(t("symbols:store.matrix.privacySaved"));
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch {
      setMessage(t("symbols:store.matrix.privacyFailed"));
      setStatus("error");
    } finally {
      setContentTypeBusyAssetId(null);
    }
  }

  function friendlyGenerationError(code: string): string {
    switch (code) {
      case "ai-generation-credits-required":
        return "AI credits exhausted. Add credits in Settings → Workspace → Usage.";
      case "ai-generation-rate-limited":
        return "Rate limit hit. Try again in a minute.";
      case "ai-generation-unavailable":
        return "AI service is temporarily unavailable. Please retry.";
      case "ai-image-empty-response":
        return "AI returned no usable image. Adjust the prompt and retry.";
      case "ai-image-size-invalid":
        return "Generated image was empty or oversized.";
      case "symbol-ai-upload-failed":
        return "Image generated but upload to storage failed.";
      case "symbol-asset-create-failed":
        return "Image uploaded but could not be linked to the concept.";
      case "symbol-asset-conflict":
        return "Another live image exists for this concept. Reload and try again.";
      case "symbol-asset-not-found":
        return "That historical image could not be found.";
      case "symbol-asset-storage-missing":
        return t("symbols:generator.errors.storageMissing");
      case "symbol-asset-history-failed":
        return "Could not load previous generations.";
      case "concept-activity-prompt-required":
        return "Concept is missing an Activity Prompt.";
      case "ai-generation-not-configured":
        return "AI generation is not configured for this project.";
      default:
        return `Could not generate symbol (${code}).`;
    }
  }

  async function generateMatrixImage() {
    if (!generationTarget || !selectedSetId) return;
    setGeneratingConceptId(generationTarget.conceptId);
    setGenerationError(null);
    setStatus("saving");
    try {
      const trimmedDraft = activityPromptDraft.trim();
      const dbValue = (generationTarget.activityPrompt ?? "").trim();
      if (trimmedDraft !== dbValue) await persistActivityPrompt();
      const result = await generateAsset({
        data: {
          accessToken: await getAccessToken(),
          setId: selectedSetId,
          conceptId: generationTarget.conceptId,
          activityPromptOverride: null,
          modelKey: chosenImageModel.key,
        },
      });
      setState(result as SymbolsState);
      pingSymbolsChanged();
      flashDone(generationTarget.conceptId);
      setGenerationTarget(null);
      setMessage("AI symbol generated.");
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch (error) {
      const raw = error instanceof Error ? error.message : "Could not generate symbol.";
      const friendly = friendlyGenerationError(raw);
      setGenerationError(friendly);
      setMessage(friendly);
      setStatus("error");
    } finally {
      setGeneratingConceptId(null);
    }
  }

  async function copyPrompt(prompt: string) {
    await navigator.clipboard.writeText(prompt);
    setCopyState("copied");
    window.setTimeout(() => setCopyState("idle"), 2000);
  }

  // Seed editable draft + load history each time the generator opens for a new concept.
  useEffect(() => {
    if (!generationTarget || !selectedSetId) {
      setActivityPromptDraft("");
      setHistoryEntries([]);
      setHistoryStatus("idle");
      return;
    }
    // A prompt typed in an editor wins over the stored one; the "not saved"
    // badge below keeps that honest until the parent saves.
    setActivityPromptDraft(promptSeedRef.current ?? generationTarget.activityPrompt ?? "");
    promptSeedRef.current = null;

    let cancelled = false;
    setHistoryStatus("loading");
    (async () => {
      try {
        const accessToken = await getAccessToken();
        const result = await listAssetHistory({
          data: { accessToken, setId: selectedSetId, conceptId: generationTarget.conceptId },
        });
        if (cancelled) return;
        setHistoryEntries(result as typeof historyEntries);
        setHistoryStatus("idle");
      } catch {
        if (!cancelled) setHistoryStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generationTarget?.conceptId, selectedSetId]);

  async function persistActivityPrompt(): Promise<SymbolsState> {
    if (!generationTarget) throw new Error("concept-missing");
    const concept = state?.concepts.find((c) => c.id === generationTarget.conceptId);
    if (!concept) throw new Error("concept-missing");
    const payload = {
      accessToken: await getAccessToken(),
      conceptId: concept.id,
      label: concept.label,
      conceptKey: concept.conceptKey || undefined,
      tags: concept.tags,
      activityPrompt: activityPromptDraft.trim() || null,
      defaultMinDurationSeconds: concept.defaultMinDurationSeconds,
      defaultEstimatedDurationMinutes: concept.defaultEstimatedDurationMinutes,
      defaultSafeSpace: concept.defaultSafeSpace,
      location: concept.location,
      cognitiveLoad: concept.cognitiveLoad,
      behaviorNotes: concept.behaviorNotes,
      locationId: concept.locationId,
      energyImpact: concept.energyImpact,
      hyperfocusRisk: concept.hyperfocusRisk,
      requiresTransitionSupport: concept.requiresTransitionSupport,
      cognitiveLoadInt: concept.cognitiveLoadInt,
      color: concept.color,
    };
    const result = (await updateConcept({ data: payload })) as SymbolsState;
    // Batch the two setStates into a single commit so the AsyncButton's
    // subtree doesn't see a transient unmount under Suspense.
    const refreshedMatrix = result.matrixAssets.find(
      (m) => m.conceptId === generationTarget.conceptId,
    );
    startTransition(() => {
      setState(result);
      if (refreshedMatrix) setGenerationTarget(refreshedMatrix);
    });
    return result;
  }

  async function handleReactivateAsset(assetId: string) {
    if (!generationTarget || !selectedSetId) return;
    setReactivatingAssetId(assetId);
    setGenerationError(null);
    try {
      const accessToken = await getAccessToken();
      const result = await reactivateAsset({
        data: { accessToken, setId: selectedSetId, conceptId: generationTarget.conceptId, assetId },
      });
      setState(result as SymbolsState);
      // Refresh history strip.
      const refreshed = await listAssetHistory({
        data: { accessToken, setId: selectedSetId, conceptId: generationTarget.conceptId },
      });
      setHistoryEntries(refreshed as typeof historyEntries);
      pingSymbolsChanged();
      setMessage("Previous symbol re-activated.");
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch (error) {
      const raw = error instanceof Error ? error.message : "Could not re-activate symbol.";
      const friendly = friendlyGenerationError(raw);
      setGenerationError(friendly);
      // If the underlying object vanished from storage, refresh the history
      // strip so the dead thumbnail disappears immediately.
      if (raw === "symbol-asset-storage-missing") {
        try {
          const accessToken = await getAccessToken();
          const refreshed = await listAssetHistory({
            data: { accessToken, setId: selectedSetId, conceptId: generationTarget.conceptId },
          });
          setHistoryEntries(refreshed as typeof historyEntries);
        } catch {
          /* non-fatal */
        }
      }
    } finally {
      setReactivatingAssetId(null);
    }
  }

  /**
   * Permanently delete a RETIRED generation. The active image can never be
   * deleted — the server rejects it — so a family is never left with a broken
   * symbol on the tablets.
   */
  async function handleDeleteVersion(assetId: string) {
    if (!generationTarget || !selectedSetId) return;
    setDeletingVersionId(assetId);
    setGenerationError(null);
    try {
      const accessToken = await getAccessToken();
      const result = await deleteAssetVersion({
        data: { accessToken, setId: selectedSetId, conceptId: generationTarget.conceptId, assetId },
      });
      setState(result as SymbolsState);
      const refreshed = await listAssetHistory({
        data: { accessToken, setId: selectedSetId, conceptId: generationTarget.conceptId },
      });
      setHistoryEntries(refreshed as typeof historyEntries);
      pingSymbolsChanged();
      setMessage(t("symbols:generator.historyDeleted"));
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch (error) {
      const raw = error instanceof Error ? error.message : "";
      setGenerationError(
        raw === "symbol-asset-active-delete-blocked"
          ? t("symbols:generator.historyDeleteActiveBlocked")
          : t("symbols:generator.historyDeleteFailed"),
      );
    } finally {
      setDeletingVersionId(null);
    }
  }

  /**
   * Batch job status: poll while a job runs (fast while the drawer is open),
   * refresh the matrix when new pictures land. The job itself lives on the
   * server; this only watches it.
   */
  const batchSetId = matrixOpen ? selectedSetId : null;
  const batchDoneRef = useRef<number>(-1);
  useEffect(() => {
    if (!batchSetId) return;
    let stopped = false;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const job = (await batchStatusFn({
          data: { accessToken: await getAccessToken(), setId: batchSetId },
        })) as SymbolBatchJob | null;
        if (stopped) return;
        setBatchJob(job);
        if (job && job.done !== batchDoneRef.current) {
          if (batchDoneRef.current >= 0) {
            void refresh(batchSetId);
            pingSymbolsChanged();
          }
          batchDoneRef.current = job.done;
        }
        // In-session driver: push one step while watching (lease prevents doubles).
        if (job?.status === "running" && !batchDrivingRef.current) {
          batchDrivingRef.current = true;
          void (async () => {
            try {
              await driveBatchFn({ data: { accessToken: await getAccessToken(), setId: batchSetId } });
            } catch {
              /* status poll keeps reporting */
            } finally {
              batchDrivingRef.current = false;
            }
          })();
        }
        if (job?.status === "running") timer = window.setTimeout(tick, batchOpen ? 3000 : 6000);
      } catch {
        if (!stopped) timer = window.setTimeout(tick, 10000);
      }
    };
    void tick();
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchSetId, batchOpen, batchJob?.status]);

  /**
   * Sequential "generate all missing" queue: one symbol at a time (each costs a
   * Fish), cancellable between steps, and it stops on the first hard failure so
   * a broken prompt cannot burn the whole wallet.
   */
  useEffect(() => {
    if (generateQueue.length === 0 || !selectedSetId) return;
    if (generatingConceptId !== null) return;
    let cancelled = false;
    const conceptId = generateQueue[0]!;
    void (async () => {
      setGeneratingConceptId(conceptId);
      try {
        const result = await generateAsset({
          data: {
            accessToken: await getAccessToken(),
            setId: selectedSetId,
            conceptId,
            activityPromptOverride: null,
          },
        });
        if (cancelled) return;
        setState(result as SymbolsState);
        pingSymbolsChanged();
        setGenerateQueue((queue) => queue.slice(1));
      } catch (error) {
        if (cancelled) return;
        const raw = error instanceof Error ? error.message : "";
        setMessage(friendlyGenerationError(raw));
        setStatus("error");
        setGenerateQueue([]);
      } finally {
        if (!cancelled) setGeneratingConceptId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generateQueue, generatingConceptId, selectedSetId]);

  const dbActivityPrompt = (generationTarget?.activityPrompt ?? "").trim();
  const draftIsDirty = activityPromptDraft.trim() !== dbActivityPrompt;
  const combinedPrompt = generationTarget
    ? buildPromptPreview(
        selectedSet?.designPrompt,
        activityPromptDraft,
        selectedSet?.designType,
        selectedSet?.hardConstraints,
      )
    : "";
  // Style prompt optional — the set's render-style guardrails carry the rest.
  const canGenerate = Boolean(generationTarget && activityPromptDraft.trim().length > 0);

  // Anti-FOES: first paint = geometry-preserving skeleton, never empty text.
  if (status === "loading" && !state) {
    // Mirror skeletons: each section shows its own structure, not a grid.
    if (section === "routines") return <RoutinesSkeleton />;
    if (section === "sets") return <SetsSkeleton />;
    return <ActivitiesSkeleton />;
  }

  const batchMissing = (state?.matrixAssets ?? []).filter(
    (m) => !m.asset && m.activityPrompt,
  ).length;
  const batchVisible = batchJob && batchJob.id !== batchDismissedId ? batchJob : null;
  const batchRunning = batchJob && (batchJob.status === "running" || batchJob.status === "paused") ? batchJob : null;

  return (
    <section className="space-y-6">
      <SymbolBatchDrawer
        open={batchOpen}
        onOpenChange={setBatchOpen}
        setName={selectedSet?.name ?? ""}
        missingCount={batchMissing}
        model={chosenImageModel}
        onModelChange={(key) => {
          setImageModelKey(key);
          try {
            window.localStorage.setItem("elija.imageModel", key);
          } catch {
            /* ignore */
          }
        }}
        job={batchRunning ?? batchVisible}
        onStart={async (count) => {
          if (!selectedSetId) return;
          try {
            const job = (await startBatchFn({
              data: { accessToken: await getAccessToken(), setId: selectedSetId, modelKey: chosenImageModel.key, count },
            })) as SymbolBatchJob;
            batchDoneRef.current = job.done;
            setBatchJob(job);
          } catch (error) {
            if (error instanceof Response) return;
            const raw = error instanceof Error ? error.message : "";
            setMessage(friendlyGenerationError(raw));
            setStatus("error");
          }
        }}
        onCancel={async () => {
          if (!selectedSetId) return;
          setBatchJob((await cancelBatchFn({ data: { accessToken: await getAccessToken(), setId: selectedSetId } })) as SymbolBatchJob | null);
        }}
        onResume={async () => {
          if (!selectedSetId) return;
          setBatchJob((await resumeBatchFn({ data: { accessToken: await getAccessToken(), setId: selectedSetId } })) as SymbolBatchJob | null);
        }}
        onDismiss={() => {
          if (batchJob) setBatchDismissedId(batchJob.id);
          if (batchMissing === 0) setBatchOpen(false);
        }}
      />
      <DrawerNestedRoot
        open={!!generationTarget}
        onOpenChange={(open: boolean) => {
          if (!open && generatingConceptId === null && reactivatingAssetId === null) {
            setGenerationTarget(null);
            setGenerationError(null);
            setImageDoorFromEditor(false);
          }
        }}
      >
        <DrawerContent
          className={cn(
            "light-drawer light-hue-blue max-h-[92dvh] border-transparent text-slate-800",
            imageDoorFromEditor && layerClass("imageWorkshop", "content"),
          )}
          overlayClassName={
            imageDoorFromEditor ? layerClass("imageWorkshop", "overlay") : undefined
          }
        >
          <DrawerHeader className="agent-detail-hero mx-auto w-full max-w-4xl text-left">
            <div className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="light-drawer-chip inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
                <ImagePlus className="h-7 w-7" />
              </span>
              <div className="min-w-0 flex-1">
                <DrawerTitle className="text-xl font-bold text-slate-900">{t("symbols:generator.title")}</DrawerTitle>
                <DrawerDescription className="mt-1 text-base text-slate-700">
                  {generationTarget?.label} · {selectedSet?.name}
                </DrawerDescription>
              </div>
            </div>
          </DrawerHeader>

          <div className="mx-auto w-full max-w-4xl flex-1 space-y-4 overflow-y-auto px-4 pt-2 sm:px-6">
            {/* The Two Paths — say up front what each route costs and produces. */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="agent-detail-card self-start !p-3.5">
                <div className="relative z-[1] rounded-3xl bg-white">
                <p className="text-sm font-bold text-slate-900">
                  {t("symbols:generator.paths.autoTitle")}
                </p>
                <p className="mt-0.5 text-sm leading-5 text-muted-foreground">
                  {t("symbols:generator.paths.autoBody", { count: chosenImageModel.priceFish })}
                </p>
                {generatingConceptId !== null && generatingConceptId === generationTarget?.conceptId ? (
                  <ImageWorkProgress kind="generate" className="mt-2.5" />
                ) : (
                <PremiumActionButton
                  action="symbol_generation"
                  priceFish={chosenImageModel.priceFish}
                  tier={chosenImageModel.tier}
                  onClick={generateMatrixImage}
                  disabled={
                    generatingConceptId !== null || reactivatingAssetId !== null || !canGenerate
                  }
                  className="mt-2.5 h-11 w-full px-4 text-sm"
                  loadingText={t("symbols:generator.generating")}
                >
                  {generationError ? t("symbols:generator.retry") : t("symbols:generator.generate")}
                </PremiumActionButton>
                )}
                </div>
                <ImageModelPicker
                  value={chosenImageModel}
                  open={modelPickerOpen}
                  onOpenChange={setModelPickerOpen}
                  disabled={generatingConceptId !== null}
                  onChange={(key) => {
                    setImageModelKey(key);
                    try {
                      window.localStorage.setItem("elija.imageModel", key);
                    } catch {
                      /* ignore */
                    }
                  }}
                />
              </div>
              <div className="agent-detail-card !p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-bold text-foreground">
                    {t("symbols:generator.paths.manualTitle")}
                  </p>
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {t("symbols:generator.paths.free")}
                  </span>
                </div>
                <p className="mt-0.5 text-sm leading-5 text-muted-foreground">
                  {t("symbols:generator.paths.manualBody")}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await copyPrompt(combinedPrompt);
                    } finally {
                      // Even if the clipboard refused, the upload door must appear.
                      setPromptCopiedOnce(true);
                      window.setTimeout(() => uploadAfterCopyRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
                    }
                  }}
                  disabled={generatingConceptId !== null || reactivatingAssetId !== null}
                  className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-app-raised px-4 text-sm font-semibold text-white hover:bg-app-chrome disabled:opacity-40"
                >
                  {copyState === "copied" ? (
                    <>
                      <Check className="h-5 w-5 text-emerald-300" aria-hidden />
                      {t("symbols:generator.copied")}
                    </>
                  ) : promptCopiedOnce ? (
                    t("symbols:generator.copyAgain")
                  ) : (
                    t("symbols:generator.copy")
                  )}
                </button>
                {promptCopiedOnce && generationTarget ? (
                  <div ref={uploadAfterCopyRef} className="mt-2 space-y-1.5">
                    <label className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-bright px-4 text-sm font-semibold text-white">
                      <Upload className="h-4 w-4" aria-hidden />
                      {t("symbols:generator.uploadGenerated")}
                      <input
                        type="file"
                        accept={IMAGE_ACCEPT_ATTRIBUTE}
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (!file || !generationTarget) return;
                          const conceptId = generationTarget.conceptId;
                          setGenerationTarget(null);
                          pickImageForConcept(conceptId, file);
                        }}
                      />
                    </label>
                    <p className="text-sm text-muted-foreground">{t("symbols:generator.copiedHint")}</p>
                  </div>
                ) : null}
                {/* Trust: show EXACTLY what lands in the clipboard — presets,
                    style prompt, activity prompt and hard constraints. */}
                <div className="mt-2.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      {t("symbols:generator.combinedLabel")}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                      {combinedPrompt.length}
                    </span>
                  </div>
                  <pre className="max-h-56 overflow-y-auto rounded-2xl glass-slate p-3 text-sm leading-5 text-foreground whitespace-pre-wrap font-mono">
                    {combinedPrompt}
                  </pre>
                </div>
              </div>
            </div>

            {/* Area 1 — where the style comes from (full text lives in the combined prompt above) */}
            <p className="text-sm text-muted-foreground">
              {selectedSet?.designPrompt?.trim()
                ? t("symbols:generator.styleFromSet", { name: selectedSet?.name ?? "" })
                : t("symbols:generator.stylePreset")}
            </p>

            {/* Area 2 — Activity Concept Prompt (editable + save button in header) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground truncate">
                    {t("symbols:generator.activityLabel")}
                  </label>
                  {draftIsDirty ? (
                    <Badge
                      variant="warning"
                      className="h-5 px-1.5 py-0 text-xs uppercase tracking-wide whitespace-nowrap"
                    >
                      {t("symbols:generator.notSaved")}
                    </Badge>
                  ) : null}
                </div>
                {draftIsDirty ? (
                  <button
                    type="button"
                    disabled={savingPrompt || generatingConceptId !== null || reactivatingAssetId !== null}
                    onClick={async () => {
                      setSavingPrompt(true);
                      try {
                        await persistActivityPrompt();
                        toast.success(t("symbols:generator.savedPrompt"));
                      } catch {
                        toast.error(t("common:error"));
                      } finally {
                        setSavingPrompt(false);
                      }
                    }}
                    className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {savingPrompt ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                    {t("symbols:generator.savePrompt")}
                  </button>
                ) : null}
              </div>
              <TextDrawerField
                value={activityPromptDraft}
                onChange={setActivityPromptDraft}
                title={t("symbols:generator.activityLabel")}
                placeholder={t("symbols:generator.activityPlaceholder")}
                maxLength={1000}
                disabled={generatingConceptId !== null || reactivatingAssetId !== null}
                className="rounded-2xl border border-sky-200 bg-white text-slate-800 shadow-sm focus-visible:ring-2 focus-visible:ring-sky-300"
                triggerClassName="rounded-2xl min-h-[7rem] items-start border border-sky-200 bg-white text-slate-800 shadow-sm"
              />
              <p className="text-sm text-muted-foreground">
                {draftIsDirty
                  ? t("symbols:generator.activityHintUnsaved")
                  : t("symbols:generator.activityHintSaved")}
              </p>
            </div>

            {/* Pillar 3 — Previous Generations */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("symbols:generator.history")}
              </label>
              {historyStatus === "loading" ? (
                <p className="text-sm text-muted-foreground">
                  {t("symbols:generator.historyLoading")}
                </p>
              ) : historyStatus === "error" ? (
                <p className="text-sm text-destructive">{t("symbols:generator.historyError")}</p>
              ) : historyEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("symbols:generator.historyEmpty")}
                </p>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {historyEntries.map((entry) => {
                    const busy = reactivatingAssetId === entry.id;
                    const deleting = deletingVersionId === entry.id;
                    const confirming = confirmDeleteVersionId === entry.id;
                    return (
                      <div key={entry.id} className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            !entry.isActive && !busy && handleReactivateAsset(entry.id)
                          }
                          disabled={
                            entry.isActive ||
                            reactivatingAssetId !== null ||
                            generatingConceptId !== null
                          }
                          title={
                            entry.isActive
                              ? t("symbols:generator.historyActiveTitle")
                              : t("symbols:generator.historyReactivateTitle")
                          }
                          className={`relative h-16 w-16 overflow-hidden rounded-xl border ${entry.isActive ? "border-primary ring-2 ring-primary/40" : "border-border hover:border-bright/60"} bg-background disabled:cursor-default`}
                        >
                          {entry.signedUrl ? (
                            <img
                              src={entry.signedUrl}
                              alt={entry.altText || t("symbols:generator.historyAlt")}
                              className="h-full w-full object-contain"
                              draggable={false}
                              onError={(e) => {
                                // Hide broken thumbnails (object vanished from storage).
                                (e.currentTarget as HTMLImageElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                              —
                            </div>
                          )}
                          {entry.isActive ? (
                            <span className="absolute bottom-0 left-0 right-0 bg-bright/90 text-center text-xs font-semibold uppercase tracking-wide text-bright-foreground">
                              {t("symbols:generator.historyActive")}
                            </span>
                          ) : busy || deleting ? (
                            <span className="absolute inset-0 flex items-center justify-center bg-background/70">
                              <Loader2 className="h-4 w-4 animate-spin" />
                            </span>
                          ) : null}
                        </button>
                        {/* Retired versions can be deleted for good (two-tap
                          confirm). The active one is never deletable. */}
                        {!entry.isActive ? (
                          <button
                            type="button"
                            onClick={() =>
                              confirming
                                ? (setConfirmDeleteVersionId(null),
                                  void handleDeleteVersion(entry.id))
                                : setConfirmDeleteVersionId(entry.id)
                            }
                            onBlur={() => confirming && setConfirmDeleteVersionId(null)}
                            disabled={deletingVersionId !== null || reactivatingAssetId !== null}
                            title={t("symbols:generator.historyDelete")}
                            aria-label={t("symbols:generator.historyDelete")}
                            className={`absolute -right-1 -top-1 inline-flex h-6 items-center justify-center gap-1 rounded-full px-1.5 text-sm font-bold shadow ${
                              confirming
                                ? "bg-destructive text-destructive-foreground"
                                : "bg-card text-muted-foreground ring-1 ring-border"
                            } disabled:opacity-40`}
                          >
                            <Trash2 className="h-3 w-3" aria-hidden />
                            {confirming ? t("symbols:generator.historyDeleteConfirm") : null}
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {generationError ? (
              <div
                role="alert"
                className="rounded-2xl border border-destructive bg-destructive/15 px-4 py-3 text-sm font-semibold text-destructive"
              >
                {generationError}
              </div>
            ) : null}
            <p className="text-sm text-muted-foreground">{t("symbols:generator.replaceFooter")}</p>
          </div>

          <div className="sticky bottom-0 mx-auto flex w-full max-w-4xl p-4">
            <button
              type="button"
              onClick={() => {
                setGenerationTarget(null);
                setGenerationError(null);
              }}
              disabled={generatingConceptId !== null || reactivatingAssetId !== null}
              className="inline-flex h-11 w-full items-center justify-center rounded-full bg-white/90 px-4 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 disabled:opacity-40"
            >
              {t("symbols:generator.cancel")}
            </button>
          </div>
        </DrawerContent>
      </DrawerNestedRoot>
      {/* No header card: the drawer that hosts this workbench owns the title.
          Only the transient save-state line survives. */}
      {status === "saving" || status === "saved" || status === "error" ? (
        <p className="px-1 text-sm font-medium text-muted-foreground" aria-live="polite">
          {status === "saving"
            ? t("common:saving")
            : status === "saved"
              ? message || t("common:saved")
              : message || t("common:error")}
        </p>
      ) : null}

      <AdminSymbolMatrixContext.Provider value={state?.matrixAssets ?? null}>
        <>
          {section === "routines" ? (
            <div className="space-y-6">
              <KidViewRoutineDisplayToggle getAccessToken={getAccessToken} isAdmin />
              <RoutineLibraryPanel />
            </div>
          ) : null}

          {section === "activities" ? (
            /* `editorOnly`: Live/Plan want the drawer, not the library. The
               drawer is portalled, so hiding this subtree hides the list only. */
            <div className={cn("space-y-6", editorOnly && "hidden")}>
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => openGuidedCreate({ ...emptyConcept })}
                  className="inline-flex h-10 items-center justify-center rounded-full bg-bright px-5 text-sm font-semibold text-bright-foreground hover:bg-bright/90"
                >
                  {t("symbols:newConcept")}
                </button>
              </div>
              <AdminConfigDrawer
                open={conceptDrawerOpen}
                /* Live/Plan open this without a parent drawer, so a nested
                   Vaul root would have nothing to nest into. */
                nested={!editorOnly}
                {...(aboveKidView
                  ? {
                      overlayClassName: layerClass("kidActivityEditor", "overlay"),
                      contentClassName: layerClass("kidActivityEditor", "content"),
                    }
                  : {})}
                onOpenChange={(o) => {
                  if (!o) {
                    // A swipe must never silently eat a long prompt or memo.
                    if (conceptDirty) {
                      setDiscardOpen(true);
                      return;
                    }
                    closeConceptEditor();
                    return;
                  }
                  setConceptDrawerOpen(true);
                }}
                title={
                  editingConceptId
                    ? t("planner:conceptEditor.drawerTitleEdit")
                    : t("planner:conceptEditor.drawerTitleNew")
                }
                tone="deep"
                hideTitleOnMobile={Boolean(editingConceptId)}
                headerAction={
                  <>
                  {editingConceptId ? (
                    <ActivityActionPill
                      onGuided={() => setActivityDoor("guided")}
                      onDuplicate={() => setActivityDoor("duplicate")}
                    />
                  ) : null}
                  <AsyncButton
                    onClick={saveConcept}
                    disabled={status === "saving" || !conceptForm.label.trim()}
                    errorToast={t("planner:conceptEditor.saveFailed")}
                    className="h-11 rounded-full bg-sky-100 px-4 text-sm font-semibold text-sky-950 hover:bg-sky-200"
                  >
                    {savePhase === "voice"
                      ? t("planner:conceptEditor.savingVoice")
                      : savePhase === "saving"
                        ? t("planner:conceptEditor.saving")
                        : t("planner:conceptEditor.save")}
                  </AsyncButton>
                  </>
                }
              >
                {/* Flex column on the phone too, so the card order (name first,
                    picture second) is the SAME on every screen size. */}
                <div ref={editorMasonryRef} className="flex flex-col gap-3 pb-2 md:grid md:grid-cols-2 md:items-start md:gap-x-4">

                  {editingConceptId ? <div className="md:col-span-2">{editorHeader}</div> : null}
                  {dayBranch}
                  {editingConceptId && isBedtimeActivity({ isBedtime: conceptForm.isBedtime, label: conceptForm.label }) ? (
                    <div className="md:col-span-2">
                      <NightPhrasesEditor
                        label={conceptForm.label}
                        imageUrl={editorImageUrl}
                        wishes={(state?.concepts ?? []).map((c) => {
                          const m = (state?.matrixAssets ?? []).find((row) => row.conceptKey === c.conceptKey) as
                            | (MatrixAsset & { fallbackSignedUrl?: string | null })
                            | undefined;
                          return {
                            conceptId: c.id,
                            label: c.label,
                            glyph: m?.glyph,
                            imageUrl: m?.asset?.signedUrl ?? m?.fallbackSignedUrl ?? null,
                          };
                        })}
                      />
                    </div>
                  ) : null}
                  {editingConceptId && conceptForm.conceptKey && !isBedtimeActivity({ isBedtime: conceptForm.isBedtime, label: conceptForm.label }) ? (
                    <div className="md:col-span-2" id="activity-editor-focus">
                      <FocusPhrasesEditor
                        familyId={liveFamilyId ?? null}
                        conceptKey={conceptForm.conceptKey}
                        label={conceptForm.label}
                        imageUrl={editorImageUrl}
                        wishes={(state?.concepts ?? []).map((c) => {
                          const m = (state?.matrixAssets ?? []).find((row) => row.conceptKey === c.conceptKey) as
                            | (MatrixAsset & { fallbackSignedUrl?: string | null })
                            | undefined;
                          return {
                            conceptKey: c.conceptKey,
                            label: c.label,
                            glyph: m?.glyph,
                            imageUrl: m?.asset?.signedUrl ?? m?.fallbackSignedUrl ?? null,
                          };
                        })}
                      />
                    </div>
                  ) : null}
                  {editingConceptId ? (() => {
                    const c = (state?.concepts ?? []).find((x) => x.id === editingConceptId);
                    return c ? (
                      <TranslationCorrection
                        className="order-last md:col-span-2"
                        familyId={liveFamilyId}
                        entityType="activity_concept"
                        entityId={c.conceptKey}
                        source={c.label}
                      />
                    ) : null;
                  })() : null}
                  {(() => {
                    const version = editingConceptId
                      ? (state?.concepts ?? []).find((c) => c.id === editingConceptId)?.version
                      : null;
                    return version ? (
                      <p className="order-last text-center text-sm text-slate-600 md:col-span-2">
                        {t("planner:conceptVersion", { n: version })}
                      </p>
                    ) : null;
                  })()}

                  {/* ---------------------------------------------------------------
                3 · FEEL — how heavy is it, and what does it do to the battery?
                One coloured ladder instead of three overlapping fields.
                --------------------------------------------------------------- */}
                  <EditorCard
                    colorBoard
                    className="order-4"
                    icon={<Gauge className="h-4 w-4" />}
                    id="activity-editor-energy"
                    title={t("planner:conceptEditor.feel.title")}
                    hint={t("planner:conceptEditor.feel.hint")}
                    tone={ACTIVITY_EDITOR_TONE.energy}
                  >
                    <TwoAxisEnergyEditor
                      feel={conceptForm.startFeel}
                      battery={conceptForm.afterBattery}
                      afterglowOverride={conceptForm.afterglowOverride}
                      reason={(() => { const row = (state?.concepts ?? []).find((c) => c.id === editingConceptId); return row?.energyModelV2NeedsReview ? twoAxisReasonText(t, row.twoAxisReviewReason) : null; })()}
                      onChange={({ feel, battery, afterglowOverride }) => {
                        const r = resolveTwoAxis({ feel, battery, afterglowOverride });
                        setConceptForm((form) => ({
                          ...form,
                          startFeel: feel,
                          afterBattery: battery,
                          afterglowOverride,
                          energyStepV2: r.step,
                          afterglowTendency: r.afterglow,
                          energyImpact: r.step.startsWith("charge") ? "charge" : r.step.startsWith("drain") ? "drain" : "neutral",
                        }));
                      }}
                    />
                  </EditorCard>


                  {/* ---------------------------------------------------------------
                2 · DURATION — two big values, small units.
                --------------------------------------------------------------- */}
                  <EditorCard
                    colorBoard
                    className="order-5"
                    icon={<TimerIcon className="h-4 w-4" />}
                    id="activity-editor-duration"
                    title={t("planner:conceptEditor.duration.title")}
                    hint={t("planner:conceptEditor.duration.hint")}
                    tone={ACTIVITY_EDITOR_TONE.duration}
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
                          {t("planner:conceptEditor.timerLabel")}
                        </p>
                        <NumberDrawerField
                          variant="duration"
                          value={
                            conceptForm.defaultMinDurationSeconds > 0
                              ? Math.round(conceptForm.defaultMinDurationSeconds / 60)
                              : null
                          }
                          onChange={(v) =>
                            setConceptForm((form) => ({
                              ...form,
                              defaultMinDurationSeconds: v == null ? 0 : Number(v) * 60,
                            }))
                          }
                          unit="Min"
                          min={0}
                          max={240}
                          step={1}
                          placeholder={t("planner:conceptEditor.timerPlaceholder")}
                          triggerClassName="h-14 w-full rounded-2xl border-border bg-background px-4 text-lg font-semibold"
                        />
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
                          {t("planner:conceptEditor.estLabel")}
                        </p>
                        <NumberDrawerField
                          variant="duration"
                          value={conceptForm.defaultEstimatedDurationMinutes ?? null}
                          onChange={(v) =>
                            setConceptForm((form) => ({
                              ...form,
                              defaultEstimatedDurationMinutes: v == null ? null : Number(v),
                            }))
                          }
                          unit="Min"
                          min={0}
                          max={1440}
                          step={5}
                          placeholder={t("planner:conceptEditor.estPlaceholder")}
                          triggerClassName="h-14 w-full rounded-2xl border-border bg-background px-4 text-lg font-semibold"
                        />
                      </div>
                    </div>
                  </EditorCard>

                  {/* Card colour is no longer chosen by hand: plan cards are tinted
                from the activity's energy step (green charges, red drains,
                white neutral). See packages/core/src/energy/energyColor.ts. */}

                  {/* ---------------------------------------------------------------
                AUTO-LOG — the day keeps its own record. Ticking this activity
                off makes the bear ask one question; the answer lands as a pill
                right on the card.
                --------------------------------------------------------------- */}
                  {!editingIsMicroStep ? (
                    <EditorCard
                      colorBoard
                      className="order-7"
                      icon={<Brain className="h-4 w-4" />}
                      tone={ACTIVITY_EDITOR_TONE.autolog}
                      id="activity-editor-autolog"
                      title={t("symbols:autolog.title")}
                      hint={t("symbols:autolog.hint")}
                    >
                      <ChipScroller ariaLabel={t("symbols:autolog.title")}>
                        {(["", "none", ...AUTOLOG_KINDS] as ("" | "none" | AutoLogKind)[]).map(
                          (kind) => (
                            <PillButton
                              key={kind || "inherit"}
                              size="sm"
                              tone={conceptForm.autologKind === kind ? "success" : "neutral"}
                              aria-pressed={conceptForm.autologKind === kind}
                              onClick={() =>
                                setConceptForm((form) => ({ ...form, autologKind: kind }))
                              }
                            >
                              {kind === ""
                                ? t("symbols:autolog.kind.inherit")
                                : kind === "none"
                                  ? t("symbols:autolog.kind.none")
                                  : t(`symbols:autolog.kind.${kind}`)}
                            </PillButton>
                          ),
                        )}
                      </ChipScroller>
                      <p className="mt-2 text-sm text-slate-700">
                        {autoLogEffectiveKind
                          ? t("symbols:autolog.preview", {
                              question: t(autoLogPrompt(autoLogEffectiveKind).questionKey),
                            })
                          : t("symbols:autolog.previewNone")}
                      </p>
                      {conceptForm.autologKind === "" && autoLogEffectiveKind ? (
                        <p className="mt-1 text-sm text-slate-700">
                          {t("symbols:autolog.inherited", {
                            kind: t(`symbols:autolog.kind.${autoLogEffectiveKind}`),
                          })}
                        </p>
                      ) : null}
                      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                        {t("symbols:autolog.pictureHint")}
                      </p>
                    </EditorCard>
                  ) : null}

                  {/* ---------------------------------------------------------------
                1 · IDENTITY — what is this? Picture + name + categories.
                --------------------------------------------------------------- */}
                  <EditorCard
                    colorBoard
                    className="order-1 md:col-span-2"
                    icon={<Tag className="h-4 w-4" />}
                    id="activity-editor-identity"
                    title={t("planner:conceptEditor.identity.title")}
                    hint={t("planner:conceptEditor.identity.hint")}
                    tone={ACTIVITY_EDITOR_TONE.identity}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-900/[0.08] ring-1 ring-black/[0.06]">
                        {editorImageUrl ? (
                          <img
                            src={editorImageUrl}
                            alt=""
                            aria-hidden
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="h-6 w-6 text-slate-700" aria-hidden />
                        )}
                      </span>
                      <SmartInput
                        id="activity-editor-label-field"
                        value={conceptForm.label}
                        onChange={(next) => setConceptForm((form) => ({ ...form, label: next }))}
                        placeholder={t("planner:conceptEditor.labelPlaceholder")}
                        aria-label={t("planner:conceptEditor.labelPlaceholder")}
                        hideLabel
                        singleLine
                        className="min-w-0 flex-1"
                        triggerClassName="h-14 w-full rounded-2xl glass-slate px-4 text-lg font-semibold text-foreground"
                      />

                    </div>
                    {/* A name that already exists: hint, never a blocker. */}
                    {duplicateLabelWarning(
                      conceptForm.label,
                      (state?.concepts ?? [])
                        .filter((c) => c.id !== editingConceptId)
                        .map((c) => c.label),
                    ) ? (
                      <p className="mt-2 flex items-center gap-2 rounded-2xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                        {t("symbols:concepts.duplicateNameHint")}
                      </p>
                    ) : null}
                    {/* The picture still shows the old motif after a rename. */}
                    {editorImageUrl &&
                    editorImageLabel &&
                    conceptForm.label.trim() !== editorImageLabel ? (
                      <p className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-sky-100 px-3 py-2 text-sm font-medium text-sky-950">
                        <ImageIcon className="h-4 w-4 shrink-0" aria-hidden />
                        {t("symbols:concepts.staleImageHint", { label: editorImageLabel })}
                      </p>
                    ) : null}
                    <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-700">
                      {t("planner:conceptEditor.categories.label")}
                    </p>
                    <div className="mt-2">
                      <TagChipRow
                        value={conceptForm.tags}
                        options={availableTags.map((tg) => ({
                          tag: tg.tag,
                          lucideIcon: tg.lucideIcon,
                        }))}
                        onChange={(tags) => setConceptForm((form) => ({ ...form, tags }))}
                        i18n={{
                          ariaLabel: t("planner:conceptEditor.tagsAria"),
                          add: t("planner:conceptEditor.categories.add"),
                          addTitle: t("planner:conceptEditor.categories.addTitle"),
                          addDescription: t("planner:conceptEditor.categories.addDescription"),
                          addPlaceholder: t("planner:conceptEditor.categories.addPlaceholder"),
                          create: t("planner:conceptEditor.categories.create"),
                          showAll: t("planner:conceptEditor.chipsShowAll"),
                          showLess: t("planner:conceptEditor.chipsShowLess"),
                        }}
                      />
                    </div>
                  </EditorCard>

                  {/* ---------------------------------------------------------------
                4 · PLACE — rooms as a tap-once chip lane.
                --------------------------------------------------------------- */}
                  <EditorCard
                    colorBoard
                    className="order-3"
                    icon={<MapPin className="h-4 w-4" />}
                    title={t("planner:conceptEditor.place.title")}
                    hint={t("planner:conceptEditor.place.hint")}
                    tone={ACTIVITY_EDITOR_TONE.place}
                  >
                    <LocationChipRow
                      value={conceptForm.locationId}
                      options={locations.map((l) => ({
                        id: l.id,
                        label: l.label,
                        zone: l.zone,
                        lucideIcon: (l as { lucideIcon?: string | null }).lucideIcon ?? null,
                      }))}
                      zoneOrder={Object.keys(ZONE_LABELS) as LocationZone[]}
                      zoneLabels={ZONE_LABELS}
                      onChange={(id) => setConceptForm((form) => ({ ...form, locationId: id }))}
                      onCreate={async (label, zone) => {
                        try {
                          const res = await createLocation({
                            data: { accessToken: await getAccessToken(), label, zone },
                          });
                          await refresh();
                          return res?.id ?? null;
                        } catch {
                          setMessage("Could not create location.");
                          return null;
                        }
                      }}
                      i18n={{
                        ariaLabel: t("planner:conceptEditor.place.title"),
                        none: t("planner:conceptEditor.location.none"),
                        add: t("planner:conceptEditor.location.addLocation"),
                        addTitle: t("planner:conceptEditor.location.drawerTitle"),
                        addDescription: t("planner:conceptEditor.location.drawerDescription"),
                        addPlaceholder: t("planner:conceptEditor.location.newLabelPlaceholder"),
                        create: t("planner:conceptEditor.location.create"),
                        showAll: t("planner:conceptEditor.chipsShowAll"),
                        showLess: t("planner:conceptEditor.chipsShowLess"),
                      }}
                    />
                  </EditorCard>

                  {/* ---------------------------------------------------------------
                5 · BEHAVIOR — two switches, plain sentences.
                --------------------------------------------------------------- */}
                  <EditorCard
                    colorBoard
                    className="order-6"
                    icon={<Zap className="h-4 w-4" />}
                    title={t("planner:conceptEditor.behavior.title")}
                    hint={t("planner:conceptEditor.behavior.hint")}
                    tone={ACTIVITY_EDITOR_TONE.behavior}
                  >
                    <div className="divide-y divide-border/60">
                      {[
                        ["hyperfocusRisk", "hyperfocus"] as const,
                        ["requiresTransitionSupport", "transition"] as const,
                      ].map(([field, key]) => (
                        <div
                          key={field}
                          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="text-base font-semibold text-foreground">
                              {t(`planner:conceptEditor.behavior.${key}.title`)}
                            </p>
                            <p className="text-sm text-slate-700">
                              {t(`planner:conceptEditor.behavior.${key}.hint`)}
                            </p>
                          </div>
                          <Switch
                            checked={conceptForm[field]}
                            onCheckedChange={(checked) =>
                              setConceptForm((form) => ({ ...form, [field]: checked }))
                            }
                            aria-label={t(`planner:conceptEditor.behavior.${key}.title`)}
                          />
                        </div>
                      ))}
                    </div>
                  </EditorCard>



                  {/* ---------------------------------------------------------------
                SPOONFEEDING — micro-steps. One activity, a handful of tiny
                pictures. Each step IS an activity (with a parent), so it has
                its own picture, bear voice and veto.
                --------------------------------------------------------------- */}
                  {editingConceptId && !editingIsMicroStep ? (
                    <EditorCard
                      colorBoard
                      className="order-8"
                      icon={<Footprints className="h-4 w-4" />}
                      tone={ACTIVITY_EDITOR_TONE.microsteps}
                      id="activity-editor-microsteps"
                      title={t("symbols:microSteps.title")}
                      hint={t("symbols:microSteps.hint")}
                    >
                      {/* Actions live in the body, full width: in the header they
                    squeezed the title into a column of single letters. */}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <AsyncButton
                          variant="secondary"
                          className="h-11 w-full rounded-full"
                          errorToast={t("symbols:microSteps.suggestFailed")}
                          onClick={() => proposeMicroSteps(editingConceptId)}
                        >
                          <ListOrdered className="h-4 w-4" />
                          {t("symbols:microSteps.suggest")}
                        </AsyncButton>
                        <AsyncButton
                          variant="secondary"
                          className="h-11 w-full rounded-full"
                          errorToast={t("symbols:microSteps.addFailed")}
                          onClick={() => addMicroStep(editingConceptId)}
                        >
                          <Plus className="h-4 w-4" />
                          {t("symbols:microSteps.add")}
                        </AsyncButton>
                      </div>

                      {/* When do the steps reach the child? */}
                      <ChipScroller className="mt-3" ariaLabel={t("symbols:microSteps.modeAria")}>
                        {(["off", "on_request", "always"] as MicroStepsMode[]).map((mode) => (
                          <PillButton
                            key={mode}
                            size="sm"
                            tone={conceptForm.microStepsMode === mode ? "success" : "neutral"}
                            aria-pressed={conceptForm.microStepsMode === mode}
                            onClick={() =>
                              setConceptForm((form) => ({ ...form, microStepsMode: mode }))
                            }
                          >
                            {t(`symbols:microSteps.mode.${mode}`)}
                          </PillButton>
                        ))}
                      </ChipScroller>
                      <p className="mt-2 text-sm text-slate-700">
                        {t(`symbols:microSteps.modeHint.${conceptForm.microStepsMode}`)}
                      </p>

                      {microStepsOfEditing.length === 0 ? (
                        <p className="mt-3 text-base text-slate-700">
                          {t("symbols:microSteps.empty")}
                        </p>
                      ) : (
                        <ul className="mt-3 space-y-2">
                          {microStepsOfEditing.map((step, index) => (
                            <li
                              key={step.id}
                              /* Apple-Health row: number, name (shrinkable), reorder
                           column. The grid template is what stops the squeeze. */
                              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border/60 bg-background/70 px-3 py-2"
                            >
                              <button
                                type="button"
                                onClick={() => openStepEditor(step, index)}
                                aria-label={step.label}
                                className="focus-ring relative shrink-0 rounded-xl"
                              >
                                {/* Live artwork: switching the theme swaps these
                              pictures without a reload (matrix context). */}
                                <UniversalIcon
                                  source={{ kind: "concept", conceptId: step.id }}
                                  size="md"
                                  className="animate-fade-in rounded-xl"
                                />
                                <span className="absolute -left-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-sky-100 text-sm font-bold text-sky-900 ring-2 ring-background">
                                  {index + 1}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openStepEditor(step, index)}
                                className="focus-ring flex min-h-11 min-w-0 flex-col justify-center rounded-xl text-left"
                              >
                                <span className="truncate text-base font-semibold text-foreground">
                                  {step.label}
                                </span>
                                <span className="truncate text-xs font-semibold uppercase tracking-wide text-slate-700">
                                  {(() => {
                                    const own = cleanMicroStepSeconds(step.microStepSeconds);
                                    const timer =
                                      typeof own === "number" && own > 0
                                        ? t("symbols:microSteps.rowTimerOwn", { seconds: own })
                                        : t("symbols:microSteps.rowTimerGeneral");
                                    return conceptsWithImage.has(step.id)
                                      ? timer
                                      : `${t("symbols:microSteps.rowNoImage")} · ${timer}`;
                                  })()}
                                </span>
                              </button>
                              <span className="flex shrink-0 items-center gap-1">
                                <PillButton
                                  size="sm"
                                  tone="neutral"
                                  aria-label={t("symbols:microSteps.moveUp")}
                                  title={t("symbols:microSteps.moveUp")}
                                  disabled={index === 0}
                                  onClick={() => void moveMicroStep(step.id, -1)}
                                  className="h-11 w-11 justify-center px-0"
                                >
                                  <ArrowUp className="h-4 w-4" />
                                </PillButton>
                                <PillButton
                                  size="sm"
                                  tone="neutral"
                                  aria-label={t("symbols:microSteps.moveDown")}
                                  title={t("symbols:microSteps.moveDown")}
                                  disabled={index === microStepsOfEditing.length - 1}
                                  onClick={() => void moveMicroStep(step.id, 1)}
                                  className="h-11 w-11 justify-center px-0"
                                >
                                  <ArrowDown className="h-4 w-4" />
                                </PillButton>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Optional calm timer per step — never a countdown pressure. */}
                      <div className="mt-4">
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
                          {t("symbols:microSteps.timerLabel")}
                        </p>
                        <NumberDrawerField
                          variant="duration"
                          value={
                            conceptForm.microStepSeconds && conceptForm.microStepSeconds > 0
                              ? conceptForm.microStepSeconds
                              : null
                          }
                          onChange={(v) =>
                            setConceptForm((form) => ({
                              ...form,
                              microStepSeconds: v == null ? null : Number(v),
                            }))
                          }
                          unit="s"
                          min={0}
                          max={1800}
                          step={5}
                          placeholder={t("symbols:microSteps.timerPlaceholder")}
                          triggerClassName="h-14 w-full rounded-2xl border-border bg-background px-4 text-lg font-semibold"
                        />
                        <p className="mt-1 text-sm text-slate-700">
                          {t("symbols:microSteps.timerHint")}
                        </p>
                      </div>

                      {/* Hands-off: with a timer running, the page turns by itself so
                    a child with wet or busy hands never has to touch glass. */}
                      <div className="mt-4 flex items-start justify-between gap-3 rounded-2xl border border-border/60 bg-background/70 p-3">
                        <div className="min-w-0">
                          <p className="text-base font-semibold text-foreground">
                            {t("symbols:microSteps.handsOff.title")}
                          </p>
                          <p className="mt-0.5 text-sm text-slate-700">
                            {conceptForm.microStepsHandsOff
                              ? t("symbols:microSteps.handsOff.on")
                              : t("symbols:microSteps.handsOff.off")}
                          </p>
                        </div>
                        <Switch
                          checked={conceptForm.microStepsHandsOff}
                          aria-label={t("symbols:microSteps.handsOff.title")}
                          onCheckedChange={(next) =>
                            setConceptForm((form) => ({ ...form, microStepsHandsOff: next }))
                          }
                        />
                      </div>

                      {/* Honesty: hands-off without a single timer turns no page at
                    all. Say so here instead of letting the child wait. */}
                      {conceptForm.microStepsHandsOff &&
                      !handsOffIsArmed({
                        handsOff: true,
                        parentSeconds: conceptForm.microStepSeconds,
                        stepSecondsList: microStepsOfEditing.map((s) => s.microStepSeconds),
                      }) ? (
                        <p className="mt-2 rounded-2xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-300">
                          {t("symbols:microSteps.handsOff.needsTimer")}
                        </p>
                      ) : null}

                      {/* AI proposal — editable, nothing is saved until "Übernehmen". */}
                      <DrawerNestedRoot
                        open={stepDraft !== null}
                        onOpenChange={(open: boolean) => {
                          if (!open) setStepDraft(null);
                        }}
                      >
                        <DrawerContent className="max-h-[92vh]">
                          <DrawerHeader>
                            <DrawerTitle>{t("symbols:microSteps.draftTitle")}</DrawerTitle>
                            <DrawerDescription>
                              {t("symbols:microSteps.draftHint")}
                            </DrawerDescription>
                          </DrawerHeader>
                          <div className="space-y-2 overflow-y-auto px-4 pb-2">
                            {(stepDraft ?? []).map((label, index) => (
                              <div key={index} className="flex items-center gap-2">
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky-100 text-sm font-bold text-sky-900">
                                  {index + 1}
                                </span>
                                <SmartInput
                                  value={label}
                                  aria-label={t("symbols:microSteps.draftStepAria", {
                                    index: index + 1,
                                  })}
                                  onChange={(next) =>
                                    setStepDraft((draft) =>
                                      (draft ?? []).map((row, i) => (i === index ? next : row)),
                                    )
                                  }
                                  className="h-12 flex-1 text-base"
                                />
                                <PillButton
                                  size="sm"
                                  tone="neutral"
                                  aria-label={t("symbols:microSteps.draftRemove")}
                                  title={t("symbols:microSteps.draftRemove")}
                                  onClick={() =>
                                    setStepDraft((draft) =>
                                      (draft ?? []).filter((_, i) => i !== index),
                                    )
                                  }
                                >
                                  <Trash2 className="h-3 w-3" />
                                </PillButton>
                              </div>
                            ))}
                          </div>
                          <DrawerFooter>
                            <AsyncButton
                              errorToast={t("symbols:microSteps.addFailed")}
                              onClick={() => applyStepDraft(editingConceptId)}
                            >
                              {t("symbols:microSteps.draftApply")}
                            </AsyncButton>
                            <Button variant="ghost" onClick={() => setStepDraft(null)}>
                              {t("common:actions.cancel")}
                            </Button>
                          </DrawerFooter>
                        </DrawerContent>
                      </DrawerNestedRoot>
                    </EditorCard>
                  ) : null}

                  {/* Veto & Mitbestimmung — the same release switch as the list pill,
                reachable from the editor (the route parents take from Plan). */}
                  {(() => {
                    if (!editingConceptId) return null;
                    const editing = (state?.concepts ?? []).find((c) => c.id === editingConceptId);
                    if (!editing) return null;
                    return (
                      <EditorCard
                        colorBoard
                        className="order-9"
                        tone={ACTIVITY_EDITOR_TONE.childChoice}
                        icon={<HeartHandshake className="h-4 w-4" />}
                        title={t("symbols:childChoice.editorTitle")}
                        hint={t("symbols:childChoice.editorHint")}
                      >
                        <div className="flex flex-wrap gap-2" role="group" aria-label={t("symbols:childChoice.modeTitle")}>
                          {CHILD_CHOICE_MODES.map((mode) => (
                            <PillButton
                              key={mode}
                              size="sm"
                              tone={conceptForm.childChoiceMode === mode ? "success" : "neutral"}
                              active={conceptForm.childChoiceMode === mode}
                              disabled={!isAdmin}
                              onClick={() => setConceptForm((current) => ({ ...current, childChoiceMode: mode }))}
                            >
                              <HeartHandshake className="h-3 w-3" />
                              {t(`symbols:childChoice.mode.${mode}`)}
                            </PillButton>
                          ))}
                        </div>
                        <p className="mt-2 text-sm text-slate-700">
                          {t(`symbols:childChoice.modeHint.${conceptForm.childChoiceMode}`)}
                        </p>
                        <div className="mt-4 flex min-h-11 items-center justify-between gap-4 border-t border-border/60 pt-4">
                          <div>
                            <p className="text-base font-semibold text-slate-900">
                              {t("symbols:flowChoice.label")}
                            </p>
                            <p className="text-sm text-slate-700">
                              {t("symbols:flowChoice.hint")}
                            </p>
                          </div>
                          <Switch
                            checked={conceptForm.flowChoiceReleased}
                            disabled={!isAdmin}
                            aria-label={t("symbols:flowChoice.label")}
                            onCheckedChange={(checked) =>
                              setConceptForm((current) => ({ ...current, flowChoiceReleased: checked }))
                            }
                          />
                        </div>
                        <div className="mt-4 flex min-h-11 items-center justify-between gap-4 border-t border-border/60 pt-4">
                          <div>
                            <p className="text-base font-semibold text-slate-900">
                              {t("symbols:nightRest.label")}
                            </p>
                            <p className="text-sm text-slate-700">{t("symbols:nightRest.hint")}</p>
                          </div>
                          <Switch
                            checked={conceptForm.isBedtime}
                            disabled={!isAdmin}
                            aria-label={t("symbols:nightRest.label")}
                            onCheckedChange={(checked) =>
                              setConceptForm((current) => ({ ...current, isBedtime: checked }))
                            }
                          />
                        </div>
                        <div className="mt-4 flex min-h-11 items-center justify-between gap-4 border-t border-border/60 pt-4">
                          <div>
                            <p className="text-base font-semibold text-slate-900">{t("symbols:iconPicker.focusLabel")}</p>
                            <p className="text-sm text-slate-700">{t("symbols:iconPicker.focusHint")}</p>
                          </div>
                          <IconPickerDrawer
                            value={conceptForm.focusIcon ?? ""}
                            allowClear
                            fallbackGlyph="💬"
                            title={t("symbols:iconPicker.focusLabel")}
                            triggerClassName="h-12 w-12 rounded-full"
                            onChange={(name) => setConceptForm((current) => ({ ...current, focusIcon: name }))}
                          />
                        </div>
                        {/* Voice status: has the bear recorded THIS wording yet? A
                      missing or stale voice is repairable right here — no
                      re-save detour. */}
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          {editing.voiceState === "ready" ? (
                            <PillButton
                              size="sm"
                              tone="success"
                              onClick={() => setVoiceReRecordConceptId(editing.id)}
                            >
                              <Volume2 className="h-3 w-3" />
                              {t("symbols:voice.state.ready")}
                            </PillButton>
                          ) : (
                            <AsyncButton
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!isAdmin}
                              onClick={() => recordVoiceForConcept(editing.id)}
                              successToast={t("symbols:voice.recordDone")}
                            >
                              <VolumeX className="mr-2 h-3 w-3" />
                              {t("symbols:voice.recordNow")}
                            </AsyncButton>
                          )}
                          <span className="text-sm text-slate-700">
                            {t("symbols:voice.stateHint")}
                          </span>
                        </div>
                        <VoiceReRecordDrawer
                          open={voiceReRecordConceptId === editing.id}
                          onOpenChange={(next) => {
                            if (!next) setVoiceReRecordConceptId(null);
                          }}
                          conceptId={editing.id}
                          locale={i18n.language?.startsWith("en") ? "en" : "de"}
                          scope={scopeFor(editing.conceptKey) === "standard" ? "standard" : "family"}
                          nested
                          onRecorded={() => void refresh()}
                        />
                      </EditorCard>
                    );
                  })()}

                  {/* ---------------------------------------------------------------
                6 · IMAGE PROMPT — the single most important field for the look
                of the child's card, so it ships with a worked example. It opens
                expanded while empty and collapses once a prompt exists (e.g. on
                standard activities parents adopt) so it can't intimidate.
                --------------------------------------------------------------- */}
                  <EditorCard
                    colorBoard
                    className="order-2 md:col-span-2"
                    id="activity-editor-picture"
                    icon={<ImageIcon className="h-4 w-4" />}


                    title={t("planner:conceptEditor.prompt.title")}
                    hint={t("planner:conceptEditor.prompt.hint")}
                    tone={ACTIVITY_EDITOR_TONE.picture}
                    action={
                      conceptForm.activityPrompt.trim() ? (
                        <button
                          type="button"
                          onClick={() => setPromptOpen((open) => !open)}
                          aria-expanded={promptOpen}
                          className="inline-flex h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-slate-700 hover:bg-muted/60"
                        >
                          {promptOpen
                            ? t("planner:conceptEditor.prompt.collapse")
                            : t("planner:conceptEditor.prompt.expand")}
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 transition-transform",
                              promptOpen && "rotate-180",
                            )}
                            aria-hidden
                          />
                        </button>
                      ) : null
                    }
                  >
                    {editorImageUrl ? (
                      <button
                        type="button"
                        onClick={() => setImageViewOpen(true)}
                        className="mb-3 flex min-h-11 items-center gap-3 rounded-2xl text-left text-base font-semibold text-slate-800 underline-offset-4 hover:underline"
                      >
                        <img src={editorImageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-contain ring-1 ring-black/10" />
                        {t("planner:conceptEditor.prompt.viewImage")}
                      </button>
                    ) : null}
                    {promptOpen || !conceptForm.activityPrompt.trim() ? (
                      <>
                        <div className="rounded-2xl bg-slate-900/[0.06] p-3 ring-1 ring-black/[0.06]">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                            {t("planner:conceptEditor.prompt.guideTitle")}
                          </p>
                          <ul className="mt-2 space-y-1 text-sm text-slate-700">
                            {(["subject", "action"] as const).map((k) => (
                              <li key={k}>• {t(`planner:conceptEditor.prompt.guide.${k}`)}</li>
                            ))}
                          </ul>
                          <p className="mt-2 text-sm italic text-slate-700">
                            {t("planner:conceptEditor.prompt.example")}
                          </p>
                        </div>
                        <TextDrawerField
                          value={conceptForm.activityPrompt}
                          onChange={(value) =>
                            setConceptForm((form) => ({ ...form, activityPrompt: value }))
                          }
                          label={t("planner:conceptEditor.prompt.title")}
                          placeholder={t("planner:conceptEditor.promptPlaceholder")}
                          triggerClassName="mt-3 w-full rounded-2xl"
                        />
                        {renderImageDoors(editingConceptId, conceptForm.activityPrompt)}
                      </>
                    ) : (
                      <p className="line-clamp-2 rounded-2xl bg-slate-900/[0.06] px-3 py-2 text-base text-slate-800 ring-1 ring-black/[0.06]">
                        {conceptForm.activityPrompt}
                      </p>
                    )}
                  </EditorCard>

                  {/* ---------------------------------------------------------------
                7 · PARENT MEMO — free text for caregivers, never sent to the
                LLM as context; the extractor below turns it into fields.
                --------------------------------------------------------------- */}
                  <EditorCard
                    colorBoard
                    className="order-10"
                    icon={<NotebookPen className="h-4 w-4" />}
                    title={t("planner:conceptEditor.memo.title")}
                    hint={t("planner:conceptEditor.memo.hint")}
                    tone={ACTIVITY_EDITOR_TONE.memo}
                  >
                    <div>
                      <TextDrawerField
                        value={conceptForm.behaviorNotes}
                        onChange={(value) =>
                          setConceptForm((form) => ({
                            ...form,
                            behaviorNotes: value.slice(0, 2000),
                          }))
                        }
                        label={t("planner:conceptEditor.memo.title")}
                        placeholder={t("planner:conceptEditor.memo.placeholder")}
                        maxLength={2000}
                        triggerClassName="w-full rounded-2xl"
                      />

                      {/* Phase 6.0 — AI Metadata Extractor */}
                      <div className="mt-3 flex w-full flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          onClick={runExtract}
                          disabled={
                            extractStatus === "loading" ||
                            conceptForm.behaviorNotes.trim().length < 4
                          }
                          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-bright px-3 text-base font-semibold text-bright-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40 sm:h-9 sm:w-auto sm:text-sm"
                        >
                          {extractStatus === "loading"
                            ? t("planner:conceptEditor.memo.extracting")
                            : t("planner:conceptEditor.memo.extract")}
                        </button>
                        <span className="text-sm text-muted-foreground">
                          {t("planner:conceptEditor.memo.extractHint")}
                        </span>
                      </div>
                      {extractStatus === "error" && extractError ? (
                        <p className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                          {extractError}
                        </p>
                      ) : null}

                      {extracted ? (
                        <div className="mt-3 rounded-2xl border ring-1 ring-bright/30 bg-bright-soft/60 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-foreground">
                                {t("planner:conceptEditor.memo.proposedTitle")}
                              </p>
                              {extracted.proposed.rationale ? (
                                <p className="mt-1 text-sm italic text-muted-foreground">
                                  "{extracted.proposed.rationale}"
                                </p>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              onClick={dismissExtraction}
                              className="text-sm font-semibold text-muted-foreground hover:text-foreground"
                            >
                              {t("planner:conceptEditor.memo.dismissAll")}
                            </button>
                          </div>

                          <div className="mt-3 space-y-1.5">
                            {(
                              [
                                ["locationId", t("planner:conceptEditor.memo.fieldLocation")],
                                [
                                  "cognitiveLoadInt",
                                  t("planner:conceptEditor.memo.fieldCognitive"),
                                ],
                                ["energyImpact", t("planner:conceptEditor.memo.fieldEnergy")],
                                ["hyperfocusRisk", t("planner:conceptEditor.memo.fieldHyperfocus")],
                                [
                                  "requiresTransitionSupport",
                                  t("planner:conceptEditor.memo.fieldTransition"),
                                ],
                              ] as const
                            ).map(([key, label]) => {
                              const before = extracted.snapshot[key];
                              const after = (extracted.proposed as ExtractFields)[key];
                              const changed = before !== after;
                              const checked = acceptedFields.has(key);
                              const fmt = (v: unknown) => {
                                if (v === null || v === "" || v === undefined)
                                  return t("planner:conceptEditor.memo.valNone");
                                if (key === "locationId" && typeof v === "string") {
                                  return (
                                    locations.find((l) => l.id === v)?.label ??
                                    t("planner:conceptEditor.memo.valUnknown")
                                  );
                                }
                                if (typeof v === "boolean")
                                  return v
                                    ? t("planner:conceptEditor.memo.yes")
                                    : t("planner:conceptEditor.memo.no");
                                return String(v);
                              };
                              return (
                                <label
                                  key={key}
                                  className={`flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-sm ${
                                    changed ? "bg-background" : "opacity-60"
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={!changed}
                                      onChange={(e) => {
                                        setAcceptedFields((prev) => {
                                          const next = new Set(prev);
                                          if (e.target.checked) next.add(key);
                                          else next.delete(key);
                                          return next;
                                        });
                                      }}
                                      className="h-4 w-4 accent-primary"
                                    />
                                    <span className="font-semibold text-foreground">{label}</span>
                                  </span>
                                  <span className="flex items-center gap-1.5 text-muted-foreground">
                                    <span className="line-through">{fmt(before)}</span>
                                    <span aria-hidden>→</span>
                                    <span
                                      className={changed ? "font-semibold text-foreground" : ""}
                                    >
                                      {fmt(after)}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>

                          <div className="mt-3 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={dismissExtraction}
                              className="h-8 rounded-full bg-muted px-3 text-sm font-semibold text-foreground"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={applyExtraction}
                              disabled={acceptedFields.size === 0}
                              className="h-8 rounded-full bg-bright px-3 text-sm font-semibold text-bright-foreground disabled:opacity-40"
                            >
                              Apply {acceptedFields.size}{" "}
                              {acceptedFields.size === 1 ? "change" : "changes"}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </EditorCard>

                  {footerBranch}

                  {isFounder &&
                  editingConceptId &&
                  scopeFor(conceptForm.conceptKey) === "standard" ? (
                    <FounderOnlyCard
                      className="mt-6"
                      title={t("symbols:founderBox.title")}
                      hint={t("symbols:founderBox.hint")}
                    >
                      <p className="text-xs font-semibold uppercase tracking-wide text-violet-800">
                        {t("symbols:scope.propagate.title")}
                      </p>
                      <div className="space-y-2">
                        {[false, true].map((toAll) => (
                          <button
                            key={String(toAll)}
                            type="button"
                            onClick={() => setPropagateToAllFamilies(toAll)}
                            aria-pressed={propagateToAllFamilies === toAll}
                            className={`flex min-h-[3rem] w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-base font-bold ${
                              propagateToAllFamilies === toAll
                                ? "bg-primary text-primary-foreground"
                                : "bg-background text-foreground"
                            }`}
                          >
                            <span>
                              {t(
                                toAll
                                  ? "symbols:scope.propagate.all"
                                  : "symbols:scope.propagate.mine",
                              )}
                            </span>
                            {propagateToAllFamilies === toAll ? (
                              <Check className="h-5 w-5 shrink-0" aria-hidden />
                            ) : null}
                          </button>
                        ))}
                      </div>
                      <p className="text-sm text-slate-700">{t("symbols:scope.propagate.hint")}</p>
                    </FounderOnlyCard>
                  ) : null}

                  {/* Visibility right where the decision matters: above Save. */}
                  {editingConceptId
                    ? (() => {
                        const scopeStatus = scopeFor(conceptForm.conceptKey);
                        return (
                          <div className="mt-6 rounded-3xl bg-white/10 p-4 ring-1 ring-white/15">
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-100">
                              {t("symbols:scope.title")}
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <ConceptScopeStatusPill status={scopeStatus} />
                              <PillButton
                                size="sm"
                                onClick={() =>
                                  setScopeTarget({
                                    conceptId: editingConceptId,
                                    label: conceptForm.label,
                                    conceptKey: conceptForm.conceptKey,
                                  })
                                }
                              >
                                {t("symbols:scope.openHint", {
                                  label: t(`symbols:scope.status.${scopeStatus}`),
                                })}
                              </PillButton>
                            </div>
                            <p className="mt-2 text-sm text-slate-100">
                              {t(`symbols:scope.explain.${scopeStatus}`)}
                            </p>
                          </div>
                        );
                      })()
                    : null}

                  <div className="mt-6">
                    {savePhase === "voice" ? (
                      <div className="mt-2">
                        <p className="text-sm text-slate-100">
                          {t("planner:conceptEditor.savingVoiceHint")}
                        </p>
                        {/* Indeterminate, calm; still (motion-reduced) a filled bar. */}
                        <div
                          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/20"
                          role="progressbar"
                          aria-label={t("planner:conceptEditor.savingVoice")}
                        >
                          <div className="h-full w-1/3 rounded-full bg-bright motion-safe:animate-[voice-progress_1.4s_ease-in-out_infinite] motion-reduce:w-full" />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </AdminConfigDrawer>

              <ImageViewDrawer open={imageViewOpen && Boolean(editorImageUrl)} onOpenChange={setImageViewOpen}>
                <ImageViewContent className="max-h-[96dvh] border-transparent bg-slate-950 text-slate-50">
                  <ImageViewTitle className="sr-only">{t("planner:conceptEditor.prompt.viewImage")}</ImageViewTitle>
                  <div className="flex items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    {editorImageUrl ? (
                      <img src={editorImageUrl} alt={conceptForm.label} className="max-h-[82dvh] w-auto max-w-full rounded-2xl object-contain" />
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => setImageViewOpen(false)}
                    aria-label={t("planner:conceptEditor.prompt.closeImage")}
                    className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </ImageViewContent>
              </ImageViewDrawer>

              <MultiThemeBatchDrawer
                open={multiOpen && guidedOpen}
                onOpenChange={setMultiOpen}
                activityLabel={conceptForm.label}
                loading={multiLoading}
                rows={multiThemeSets.map((set) => {
                  const entry = multiEntries.find((e) => e.setId === set.id);
                  const known = guidedThemes.find((th) => th.id === set.id);
                  return {
                    id: set.id,
                    name: set.name,
                    previews: known?.previews ?? [],
                    pictureUrl: entry?.pictureUrl ?? known?.pictureUrl ?? null,
                    generatable: set.contentType !== "personal_photo",
                    hasPicture: entry?.hasPicture ?? false,
                    busy: entry?.busy ?? false,
                    job: entry?.job ?? null,
                  };
                })}
                model={chosenImageModel}
                onModelChange={(key) => {
                  setImageModelKey(key);
                  try {
                    window.localStorage.setItem("elija.imageModel", key);
                  } catch {
                    /* storage blocked */
                  }
                }}
                onStart={async (setIds) => {
                  if (!editingConceptId) return;
                  const entries = (await multiStartFn({
                    data: {
                      accessToken: await getAccessToken(),
                      conceptId: editingConceptId,
                      setIds,
                      modelKey: chosenImageModel.key,
                    },
                  })) as typeof multiEntries;
                  multiDoneRef.current = entries.reduce((n, e) => n + (e.job?.done ?? 0), 0);
                  setMultiEntries(entries);
                }}
              />
              <GuidedActivityCreator
                open={guidedOpen}
                batchCompletion={{
                  pictures: multiOpen ? [] : multiCompletion.readySetIds.map((setId) => ({
                    setId,
                    url: multiEntries.find((entry) => entry.setId === setId)?.pictureUrl ?? multiEntries.find((entry) => entry.setId === setId)?.job?.previews.find((preview) => preview.url)?.url ?? null,
                  })),
                  onDismiss: multiCompletion.dismiss,
                  onView: () => setMultiOpen(true),
                }}
                editing={guidedEditing}
                isFounder={isFounder}
                initialStep={guidedStep}
                insertsIntoPlan={Boolean(onCreated) && !guidedEditing}
                form={conceptForm}
                onChange={(patch) => setConceptForm((form) => ({ ...form, ...patch }))}
                created={Boolean(editingConceptId)}
                imageUrl={editorImageUrl}
                founderAll={founderAll}
                onFounderAll={setFounderAll}
                categories={
                  <TagChipRow
                    alwaysOpen
                    value={conceptForm.tags}
                    options={availableTags.map((tg) => ({ tag: tg.tag, lucideIcon: tg.lucideIcon }))}
                    onChange={(tags) => setConceptForm((form) => ({ ...form, tags }))}
                    i18n={{
                      ariaLabel: t("planner:conceptEditor.tagsAria"),
                      add: t("planner:conceptEditor.categories.add"),
                      addTitle: t("planner:conceptEditor.categories.addTitle"),
                      addDescription: t("planner:conceptEditor.categories.addDescription"),
                      addPlaceholder: t("planner:conceptEditor.categories.addPlaceholder"),
                      create: t("planner:conceptEditor.categories.create"),
                      showAll: t("planner:conceptEditor.chipsShowAll"),
                      showLess: t("planner:conceptEditor.chipsShowLess"),
                    }}
                  />
                }
                energy={
                  <TwoAxisEnergyEditor
                    feel={conceptForm.startFeel}
                    battery={conceptForm.afterBattery}
                    afterglowOverride={conceptForm.afterglowOverride}
                    reason={null}
                    onChange={({ feel, battery, afterglowOverride }) => {
                      const r = resolveTwoAxis({ feel, battery, afterglowOverride });
                      setConceptForm((form) => ({
                        ...form,
                        startFeel: feel,
                        afterBattery: battery,
                        afterglowOverride,
                        energyStepV2: r.step,
                        afterglowTendency: r.afterglow,
                        energyImpact: r.step.startsWith("charge") ? "charge" : r.step.startsWith("drain") ? "drain" : "neutral",
                      }));
                    }}
                  />
                }
                picture={{
                  promptReady: isActivityImagePromptReady(conceptForm.activityPrompt),
                  busy:
                    editingConceptId !== null &&
                    (uploadingConceptId === editingConceptId || generatingConceptId === editingConceptId),
                  theme: guidedThemes.find((th) => th.id === selectedSet?.id) ?? null,
                  themes: guidedThemes,
                  onPickTheme: async (id) => {
                    if (id === selectedSet?.id) return;
                    await refresh(id);
                  },
                  onFile: (file) => {
                    void (async () => {
                      try {
                        const saved = await ensureImageConcept();
                        if (saved) pickImageForConcept(saved.conceptId, file, saved.state);
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : t("planner:conceptEditor.saveFailed"));
                      }
                    })();
                  },
                  onGenerate: async () => {
                    const saved = await ensureImageConcept();
                    if (saved) openImageWorkshop(saved.conceptId, conceptForm.activityPrompt, saved.state);
                  },
                  multi: {
                    themeCount: multiThemeSets.filter((set) => set.contentType !== "personal_photo").length,
                    progress: (() => {
                      const live = multiEntries.map((e) => e.job).filter((j): j is SymbolBatchJob => Boolean(j && (j.status === "running" || j.status === "paused")));
                      if (!live.length) return null;
                      const p = multiThemeProgress(live);
                      return { handled: p.handled, total: p.total, running: p.running };
                    })(),
                    onOpen: async () => {
                      const saved = await ensureImageConcept();
                      if (!saved) return;
                      setMultiOpen(true);
                      setMultiLoading(true);
                      try {
                        await loadMultiStatus(saved.conceptId);
                      } finally {
                        setMultiLoading(false);
                      }
                    },
                  },
                }}
                onFinish={async () => {
                  const saved = await saveConcept();
                  if (!saved) throw new Error(t("planner:conceptEditor.saveFailed"));
                  if (isFounder && founderAll && scopeFor(conceptForm.conceptKey) !== "standard") {
                    const result = await setConceptScopeAction({
                      data: { accessToken: await getAccessToken(), conceptId: saved.conceptId, action: "make_standard" },
                    });
                    setState(result as SymbolsState);
                  }
                  if (!guidedEditing) clearGuidedDraft();
                  setGuidedEditing(false);
                  flushPendingCreated();
                  leaveGuided();
                }}
                onFreeMode={() => {
                  if (guidedEditing) {
                    setGuidedEditing(false);
                    setGuidedOpen(false);
                    setConceptDrawerOpen(true);
                    return;
                  }
                  clearGuidedDraft();
                  setGuidedResume(null);
                  setGuidedOpen(false);
                  flushPendingCreated();
                  setConceptDrawerOpen(true);
                  setFocusLabel(!conceptForm.label);
                }}
                onClose={(step) => {
                  if (guidedEditing) {
                    // Editing: closing returns to the free editor, edits kept.
                    setGuidedEditing(false);
                    setGuidedOpen(false);
                    setConceptDrawerOpen(true);
                    return;
                  }
                  try {
                    if (conceptForm.label.trim()) {
                      window.localStorage.setItem(
                        draftKey,
                        serializeGuidedDraft(step, { ...conceptForm }, Date.now()),
                      );
                      toast.success(t("symbols:guided.draftSaved"));
                    }
                  } catch {
                    /* private mode — nothing to keep */
                  }
                  leaveGuided();
                }}
                onDiscardCreated={async () => {
                  if (editingConceptId) await deleteConcept(editingConceptId);
                  pendingCreatedRef.current = null;
                  clearGuidedDraft();
                  leaveGuided();
                }}
                resume={
                  guidedResume
                    ? {
                        label: String(guidedResume.form.label ?? ""),
                        onContinue: () => {
                          setConceptForm({ ...emptyConcept, ...(guidedResume.form as Partial<typeof emptyConcept>) });
                          setGuidedStep(resumeStep(guidedResume.step));
                          setGuidedResume(null);
                        },
                        onFresh: () => {
                          clearGuidedDraft();
                          setGuidedResume(null);
                        },
                      }
                    : null
                }
              />

              {/* Discard guard — only ever shown when something really changed. */}
              <DrawerNestedRoot open={discardOpen} onOpenChange={(o: boolean) => setDiscardOpen(o)}>
                <DrawerContent className="mx-auto max-w-md">
                  <DrawerHeader>
                    <DrawerTitle>{t("symbols:concepts.discard.title")}</DrawerTitle>
                    <DrawerDescription>
                      {t("symbols:concepts.discard.description")}
                    </DrawerDescription>
                  </DrawerHeader>
                  <DrawerFooter className="gap-2">
                    <button
                      type="button"
                      onClick={() => setDiscardOpen(false)}
                      className="inline-flex h-12 items-center justify-center rounded-full bg-bright px-5 text-base font-semibold text-bright-foreground hover:bg-bright/90"
                    >
                      {t("symbols:concepts.discard.keep")}
                    </button>
                    <button
                      type="button"
                      onClick={closeConceptEditor}
                      className="inline-flex h-12 items-center justify-center rounded-full bg-destructive px-5 text-base font-semibold text-destructive-foreground hover:bg-destructive/90"
                    >
                      {t("symbols:concepts.discard.confirm")}
                    </button>
                  </DrawerFooter>
                </DrawerContent>
              </DrawerNestedRoot>

              {/* Locations management — opens in a drawer, per project pickers rule */}
              <>
                <div className="rounded-3xl glass-slate p-4 text-card-foreground shadow-sm ring-1 ring-black/[0.04]">
                  <button
                    type="button"
                    onClick={() => setShowLocations(true)}
                    className="flex w-full items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-sm font-semibold text-foreground">
                        {t("symbols:locations.title")}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {t("symbols:locations.subtitle", { count: locations.length })}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-muted-foreground">
                      {t("common:manage")}
                    </span>
                  </button>
                </div>

                <DrawerNestedRoot open={showLocations} onOpenChange={setShowLocations}>
                  <DrawerContent className="max-h-[90dvh]">
                    <DrawerHeader className="text-left">
                      <DrawerTitle>{t("symbols:locations.title")}</DrawerTitle>
                      <DrawerDescription>
                        {t("symbols:locations.subtitle", { count: locations.length })}
                      </DrawerDescription>
                    </DrawerHeader>
                    <div className="space-y-3 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                      <p className="rounded-2xl bg-slate-900/[0.06] p-3 text-base text-slate-800 ring-1 ring-black/[0.06]">
                        {t("symbols:locations.routingHint")}
                      </p>

                      {/* Add / edit — one field, a zone chip lane, one action. */}
                      <div className="rounded-2xl bg-slate-900/[0.06] p-3 ring-1 ring-black/[0.06]">
                        <SmartInput
                          value={locForm.label}
                          onChange={(value) => setLocForm((f) => ({ ...f, label: value }))}
                          placeholder={t(
                            editingLocId
                              ? "symbols:locations.editLabel"
                              : "symbols:locations.newLabel",
                          )}
                          className="h-12 rounded-2xl text-base"
                        />
                        <ChipScroller className="mt-2" ariaLabel={t("symbols:locations.zoneAria")}>
                          {(Object.keys(ZONE_LABELS) as LocationZone[]).map((z) => (
                            <button
                              key={z}
                              type="button"
                              aria-pressed={locForm.zone === z}
                              onClick={() => setLocForm((f) => ({ ...f, zone: z }))}
                              className={cn(
                                "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold",
                                locForm.zone === z
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-background text-slate-700 hover:bg-muted",
                              )}
                            >
                              {ZONE_LABELS[z]}
                            </button>
                          ))}
                        </ChipScroller>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={saveLocation}
                            disabled={!locForm.label.trim()}
                            className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground disabled:opacity-40"
                          >
                            {t(editingLocId ? "symbols:locations.update" : "symbols:locations.add")}
                          </button>
                          {editingLocId ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLocId(null);
                                setLocForm({ label: "", zone: "ground_floor" });
                              }}
                              className="inline-flex h-12 items-center justify-center rounded-full bg-muted px-5 text-base font-semibold text-foreground"
                            >
                              {t("common:cancel")}
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        {locations.length === 0 ? (
                          <p className="rounded-2xl bg-slate-900/[0.06] p-3 text-center text-base text-slate-800 ring-1 ring-black/[0.06] sm:col-span-2">
                            {t("symbols:locations.empty")}
                          </p>
                        ) : null}
                        {locations.map((loc) => (
                          <div
                            key={loc.id}
                            className="flex items-center gap-3 rounded-2xl bg-slate-900/[0.06] p-2 ring-1 ring-black/[0.06]"
                          >
                            <IconChip size="sm" tone="blue">
                              <MapPin className="h-4 w-4" />
                            </IconChip>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-base font-semibold text-foreground">
                                {loc.label}
                              </p>
                              <p className="text-sm text-slate-700">{ZONE_LABELS[loc.zone]}</p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                aria-label={t("common:edit")}
                                onClick={() => {
                                  setEditingLocId(loc.id);
                                  setLocForm({ label: loc.label, zone: loc.zone });
                                }}
                                className="flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
                              >
                                <Pencil className="h-4 w-4" aria-hidden />
                              </button>
                              <button
                                type="button"
                                aria-label={t("common:remove")}
                                onClick={() => deleteLocation(loc.id)}
                                className="flex h-11 w-11 items-center justify-center rounded-full text-slate-700 hover:bg-muted"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </DrawerContent>
                </DrawerNestedRoot>
              </>

              {availableTags.length > 0 && isAdmin ? (
                <>
                  <div className="rounded-3xl glass-slate p-4 text-card-foreground shadow-sm ring-1 ring-black/[0.04]">
                    <button
                      type="button"
                      onClick={() => setShowTagIcons(true)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="text-sm font-semibold text-foreground">
                          {t("symbols:tagIcons.title")}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {t("symbols:tagIcons.subtitle", { count: availableTags.length })}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-muted-foreground">
                        {t("common:manage")}
                      </span>
                    </button>
                  </div>

                  {/* Managing categories happens in a drawer — never as an inline
                accordion that pushes the whole library down. */}
                  <DrawerNestedRoot open={showTagIcons} onOpenChange={setShowTagIcons}>
                    <DrawerContent className="max-h-[90dvh]">
                      <DrawerHeader className="text-left">
                        <DrawerTitle>{t("symbols:tagIcons.title")}</DrawerTitle>
                        <DrawerDescription>
                          {t("symbols:tagIcons.subtitle", { count: availableTags.length })}
                        </DrawerDescription>
                      </DrawerHeader>
                      <div className="overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                        {/* One row = one category. Tapping the row opens the real
                      editor — no more two unlabelled squares per line. */}
                        <div className="grid gap-2 sm:grid-cols-2">
                          {availableTags.map((tg) => (
                            <button
                              key={tg.tag}
                              type="button"
                              onClick={() => setTagEditorFor(tg.tag)}
                              className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl glass-slate p-3 text-left ring-1 ring-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <IconChip size="sm" tone="violet">
                                <LucideDynamicIcon
                                  name={tg.lucideIcon ?? undefined}
                                  className="h-4 w-4"
                                  fallback={
                                    <span aria-hidden className="text-base leading-none">
                                      {tg.top?.glyph ?? "\u25a1"}
                                    </span>
                                  }
                                />
                              </IconChip>
                              {tg.coverUrl ? (
                                <img
                                  src={tg.coverUrl}
                                  alt=""
                                  aria-hidden
                                  className="h-11 w-11 shrink-0 rounded-2xl object-cover"
                                />
                              ) : null}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-base font-semibold text-foreground">
                                  {tg.parentLabel ?? tg.tag}
                                </p>
                                <p className="text-sm text-slate-700">
                                  {t("symbols:tagEditor.reach", {
                                    reach: tg.kidReach ?? 0,
                                    total: tg.usageCount,
                                  })}
                                  {tg.kidVisible === false
                                    ? ` \u00b7 ${t("symbols:tagEditor.hidden")}`
                                    : ""}
                                </p>
                              </div>
                              <span className="shrink-0 text-sm font-semibold text-slate-700">
                                {t("common:edit")}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </DrawerContent>
                  </DrawerNestedRoot>
                </>
              ) : null}

              {/* The whole category — names, symbol, picture, child visibility —
              lives in ONE editor drawer, shaped like the activity editor. */}
              <TagEditorDrawer
                row={tagEditorRow}
                coverOptions={tagCoverOptions}
                isFounder={isFounder}
                onOpenChange={(open: boolean) => !open && setTagEditorFor(null)}
                onSave={async (patch) => {
                  const result = await upsertTagSetting({
                    data: { accessToken: await getAccessToken(), ...patch },
                  });
                  setState(result as SymbolsState);
                }}
                onUploadCover={async (tagName, file, shared) => {
                  const accessToken = await getAccessToken();
                  let storagePath = "";
                  const optimized = await tagCoverUpload.upload({
                    file,
                    preset: "symbol",
                    bucket: "symbol-assets",
                    visibility: "private",
                    requestTicket: async ({ fileName, mimeType, sizeBytes }) => {
                      const ticket = await createTagCoverUrl({
                        data: {
                          accessToken,
                          tagName,
                          fileName,
                          mimeType,
                          fileSizeBytes: sizeBytes,
                          shared,
                        },
                      });
                      storagePath = ticket.storagePath;
                      return { storagePath: ticket.storagePath, token: ticket.token };
                    },
                  });
                  if (!optimized) return null;
                  // Local preview until the next state read returns a signed url.
                  return { storagePath, previewUrl: URL.createObjectURL(file) };
                }}
              />

              {availableTags.length > 0 ? (
                <div className="rounded-3xl glass-slate p-4 text-card-foreground shadow-sm ring-1 ring-black/[0.04]">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("symbols:filterByTag")}
                  </p>
                  <TagFilterBar tags={availableTags} selected={filterTag} onSelect={setFilterTag} />
                  <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pt-3">
                    <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                      {t("symbols:aiMeta")}
                    </span>
                    {(
                      [
                        ["all", t("symbols:aiMetaFilter.all")],
                        ["with", t("symbols:aiMetaFilter.with")],
                        ["without", t("symbols:aiMetaFilter.without")],
                      ] as const
                    ).map(([key, label]) => (
                      <PillButton
                        key={key}
                        size="sm"
                        tone="success"
                        active={aiMetaFilter === key}
                        onClick={() => setAiMetaFilter(key)}
                      >
                        {label}
                      </PillButton>
                    ))}
                  </div>
                  {/* Energy: pale tint at rest, saturated Live-toolbox tone when
                  selected. Same glyph language as the planner, no outlines. */}
                  <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto">
                    <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("symbols:energyFilter.title")}
                    </span>
                    {ENERGY_FILTERS.map((key) => {
                      const tone = key === "all" ? null : (key as EnergyTone);
                      const isActive = energyFilter === key;
                      if (!tone) {
                        return (
                          <PillButton
                            key={key}
                            size="sm"
                            tone="primary"
                            active={isActive}
                            onClick={() => setEnergyFilter(key)}
                          >
                            {t(`symbols:energyFilter.${key}`)}
                          </PillButton>
                        );
                      }
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setEnergyFilter(key)}
                          aria-pressed={isActive}
                          className={cn(
                            "focus-ring inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors",
                            isActive ? ENERGY_TONE_CHIP[tone] : ENERGY_TONE_CHIP_SOFT[tone],
                          )}
                        >
                          <span aria-hidden className="text-base leading-none">
                            {ENERGY_TONE_GLYPH[tone]}
                          </span>
                          {t(`symbols:energyFilter.${key}`)}
                        </button>
                      );
                    })}
                  </div>
                  <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto">
                    <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("symbols:childChoice.modeTitle")}
                    </span>
                    {(["all", ...CHILD_CHOICE_MODES] as const).map((mode) => (
                      <PillButton
                        key={mode}
                        size="sm"
                        tone="primary"
                        active={childChoiceModeFilter === mode}
                        onClick={() => setChildChoiceModeFilter(mode)}
                      >
                        {t(`symbols:childChoice.modeFilter.${mode}`)}
                      </PillButton>
                    ))}
                  </div>

                  {/* Spoonfeeding triage — footprints glyph, exactly as in Kid View. */}
                  <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto">
                    <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("symbols:microStepFilter.title")}
                    </span>
                    {MICRO_STEP_FILTERS.map((key) => (
                      <PillButton
                        key={key}
                        size="sm"
                        tone="primary"
                        active={microStepFilter === key}
                        onClick={() => setMicroStepFilter(key)}
                      >
                        {key !== "all" ? <Footprints className="h-3.5 w-3.5" aria-hidden /> : null}
                        {t(`symbols:microStepFilter.${key}`)}
                      </PillButton>
                    ))}
                  </div>

                  {/* "Asks & remembers" triage — which activities keep a record. */}
                  <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto">
                    <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("symbols:autologFilter.title")}
                    </span>
                    {(["all", "with", "without"] as const).map((key) => (
                      <PillButton
                        key={key}
                        size="sm"
                        tone="primary"
                        active={autoLogFilter === key}
                        onClick={() => setAutoLogFilter(key)}
                      >
                        {key !== "all" ? <Brain className="h-3.5 w-3.5" aria-hidden /> : null}
                        {t(`symbols:autologFilter.${key}`)}
                      </PillButton>
                    ))}
                  </div>

                  {/* Catch-up: record every activity that is still silent in one run. */}
                  {isAdmin && voiceCounts.missing + voiceCounts.stale > 0 ? (
                    <div className="mt-3">
                      <AsyncButton
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={recordAllMissingVoices}
                        successToast={t("symbols:voice.backfillDone")}
                      >
                        <Volume2 className="mr-2 h-4 w-4" />
                        {t("symbols:voice.backfillButton", {
                          count: voiceCounts.missing + voiceCounts.stale,
                        })}
                      </AsyncButton>
                    </div>
                  ) : null}

                  {/* Search + scope: find one activity by name, or see only your own. */}
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden
                      />
                      <input
                        type="search"
                        value={conceptQuery}
                        onChange={(event) => setConceptQuery(event.target.value)}
                        placeholder={t("symbols:concepts.searchPlaceholder")}
                        aria-label={t("symbols:concepts.searchPlaceholder")}
                        className="h-11 w-full rounded-full bg-muted pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground"
                      />
                    </div>
                    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                      <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t("symbols:concepts.scopeFilter.title")}
                      </span>
                      {(["all", "own", "standard"] as const).map((key) => (
                        <PillButton
                          key={key}
                          size="sm"
                          tone="primary"
                          active={scopeFilter === key}
                          onClick={() => setScopeFilter(key)}
                        >
                          {t(`symbols:concepts.scopeFilter.${key}`)}
                        </PillButton>
                      ))}
                      <PillButton
                        size="sm"
                        tone="primary"
                        active={imageFilter === "missing"}
                        onClick={() =>
                          setImageFilter((current) => (current === "missing" ? "all" : "missing"))
                        }
                      >
                        {t("symbols:concepts.imageFilter.missing")}
                      </PillButton>
                    </div>
                  </div>

                  {/* Voice triage: after renaming a batch, go straight to the gaps. */}
                  <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto">
                    <span className="mr-1 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("symbols:voice.filter.title")}
                    </span>
                    {(["all", "ready", "stale", "missing"] as const).map((key) => (
                      <PillButton
                        key={key}
                        size="sm"
                        tone="primary"
                        active={voiceFilter === key}
                        onClick={() => setVoiceFilter(key)}
                      >
                        {t(`symbols:voice.filter.${key}`, { count: voiceCounts[key] })}
                      </PillButton>
                    ))}
                    {/* Sort by what the child actually picks — evidence, not guesswork. */}
                    <PillButton
                      size="sm"
                      tone="primary"
                      active={childChoiceSort}
                      onClick={() => setChildChoiceSort((v) => !v)}
                    >
                      {t("symbols:childChoice.sort")}
                    </PillButton>
                  </div>

                  {/* Escape hatch: as soon as anything is filtered, offer the way back. */}
                  {anyFilterActive ? (
                    <div className="mt-3 flex justify-end border-t border-black/[0.06] pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 rounded-full px-5"
                        onClick={resetConceptFilters}
                      >
                        <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
                        {t("symbols:concepts.resetFilters")}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* "17 of 96" — always say how much of the library is on screen. */}
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-base text-muted-foreground">
                  {t("symbols:childChoice.inheritHint")}
                </p>
                <p className="text-sm font-semibold tabular-nums text-muted-foreground">
                  {t("symbols:concepts.shownCount", {
                    shown: filteredConcepts.length,
                    total: topLevelCount,
                  })}
                </p>
              </div>

              {(() => {
                const visible = childChoiceSort
                  ? rankByChildChoice(filteredConcepts, childChoiceStats)
                  : filteredConcepts;
                const seen = new Set<string>();
                const anchors = new Map<string, string>();
                for (const concept of visible) {
                  const letter = anchorLetter(concept.label);
                  if (letter === "#" || seen.has(letter)) continue;
                  seen.add(letter);
                  anchors.set(concept.id, letter);
                }
                return (
                  <div className="relative">
                    {/* A–Z fast track — only meaningful while alphabetical. */}
                    {!childChoiceSort && visible.length > 12 ? (
                      <AlphaIndexRail
                        present={seen}
                        anchorAttribute="data-concept-letter"
                        label={t("symbols:concepts.alphabet")}
                      />
                    ) : null}
                    <div className="grid gap-3 md:grid-cols-2">
                      {visible.map((concept) => (
                        <SurfaceCard
                          as="article"
                          key={concept.id}
                          interactive
                          className="relative overflow-hidden"
                          data-concept-letter={anchors.get(concept.id)}
                        >
                          {/* The activity's own picture, right-aligned and fading left so
                    all text stays flush left. Decorative only. */}
                          <ConceptCardArtwork conceptId={concept.id} />
                          <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                            <div className="min-w-0">
                              <h3 className="text-lg font-bold tracking-tight">{concept.label}</h3>
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                {/* Voice state with its own icon — never colour alone. */}
                                {(() => {
                                  const voice = parseVoiceState(concept.voiceState);
                                  const Icon =
                                    voice === "ready"
                                      ? Volume2
                                      : voice === "stale"
                                        ? RefreshCw
                                        : VolumeX;
                                  if (voice !== "ready" && isAdmin) {
                                    return (
                                      // Stop the card's own open-editor click: the tap is
                                      // meant as "record it now", not "edit".
                                      <span onClick={(event) => event.stopPropagation()}>
                                        <AsyncButton
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          onClick={() => recordVoiceForConcept(concept.id)}
                                          successToast={t("symbols:voice.recordDone")}
                                        >
                                          <Icon className="mr-2 h-3 w-3" />
                                          {t("symbols:voice.recordNow")}
                                        </AsyncButton>
                                      </span>
                                    );
                                  }
                                  return (
                                    <Pill
                                      size="sm"
                                      tone={
                                        voice === "ready"
                                          ? "success"
                                          : voice === "stale"
                                            ? "warning"
                                            : "neutral"
                                      }
                                    >
                                      <Icon className="h-3 w-3" />
                                      {t(`symbols:voice.state.${voice}`)}
                                    </Pill>
                                  );
                                })()}

                                {/* Same footprints glyph the child taps in Kid View. */}
                                <MicroStepBadge
                                  count={microStepCounts.get(concept.id) ?? 0}
                                  label={t("symbols:microStepFilter.badge", {
                                    count: microStepCounts.get(concept.id) ?? 0,
                                  })}
                                />

                                {/* The day asks and remembers after this activity. */}
                                {concept.autologKind ? (
                                  <AutoLogBadge
                                    label={t("symbols:autolog.badge", {
                                      kind: t(`symbols:autolog.kind.${concept.autologKind}`),
                                    })}
                                  />
                                ) : null}
                              </div>

                              {concept.tags.length > 0 ? (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {concept.tags.map((tag) => (
                                    <Pill key={tag} size="sm" className="uppercase tracking-wide">
                                      {tag}
                                    </Pill>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-2 text-sm text-muted-foreground">
                                  {t("symbols:concepts.untagged")}
                                </p>
                              )}
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {concept.defaultMinDurationSeconds > 0 ? (
                                  <Pill size="sm">
                                    <TimerIcon className="h-3 w-3" />
                                    {Math.round(concept.defaultMinDurationSeconds / 60)} min
                                  </Pill>
                                ) : null}
                                {hasAiMeta(concept) ? (
                                  <Pill size="sm" tone="success">
                                    <Check className="h-3 w-3" /> {t("symbols:aiMeta")}
                                  </Pill>
                                ) : null}
                                {/* Energy at a glance — the axis parents actually plan by. */}
                                <EnergyImpactChip
                                  delta={
                                    concept.energyDelta ??
                                    effectiveEnergyDelta({
                                      energyImpact: concept.energyImpact,
                                      cognitiveLoad: concept.cognitiveLoadInt,
                                    })
                                  }
                                  label={t("planner:energy.explainer.scaleTitle")}
                                />
                                {concept.afterglowTendency && concept.afterglowTendency !== "none" ? (
                                  <Pill size="sm">
                                    <Waves className="h-3 w-3" aria-hidden="true" />
                                    {concept.afterglowTendency === "often"
                                      ? t("planner:energy.modelV2.afterglow.often.label")
                                      : t("planner:energy.modelV2.afterglow.may.label")}
                                  </Pill>
                                ) : null}
                                {/* Standard vocabulary vs. our own — tap to change. */}
                                <ConceptScopeStatusPill
                                  status={scopeFor(concept.conceptKey)}
                                  onClick={
                                    isAdmin
                                      ? () => {
                                          setScopeError(null);
                                          setScopeTarget({
                                            conceptId: concept.id,
                                            label: concept.label,
                                            conceptKey: concept.conceptKey,
                                          });
                                        }
                                      : undefined
                                  }
                                />
                                <Pill size="sm" tone="success">
                                  <HeartHandshake className="h-3 w-3" />
                                  {t(`symbols:childChoice.mode.${resolveChildChoiceMode(concept)}`)}
                                </Pill>
                                {childChoiceRank.get(concept.id) ? (
                                  <Pill size="sm" tone="primary">
                                    {t("symbols:childChoice.rank", {
                                      rank: childChoiceRank.get(concept.id),
                                    })}
                                  </Pill>
                                ) : null}
                              </div>
                              {/* Learning, in plain words — never a silent energy rewrite. */}
                              {(() => {
                                const insight = buildChildChoiceInsight(
                                  concept.energyDelta ?? null,
                                  {
                                    activityConceptId: concept.id,
                                    chosenCount: concept.childChoiceStats?.chosenCount ?? 0,
                                    vetoCount: concept.childChoiceStats?.vetoCount ?? 0,
                                  },
                                );
                                if (!insight.summary) return null;
                                const lastVetoAt = concept.childChoiceStats?.lastVetoAt ?? null;
                                return (
                                  <div className="mt-2 space-y-1">
                                    <p className="text-sm text-slate-700">
                                      {t(insight.summary.key, insight.summary.values)}
                                    </p>
                                    {/* The veto made visible to the parent, in words. */}
                                    {lastVetoAt ? (
                                      <p className="text-sm text-slate-700">
                                        {t("symbols:childChoice.lastVeto", {
                                          date: new Date(lastVetoAt).toLocaleDateString(),
                                        })}
                                      </p>
                                    ) : null}
                                    {insight.energyProposal ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-sm text-slate-700">
                                          {t(
                                            insight.energyProposal.reasonKey,
                                            insight.energyProposal.values,
                                          )}
                                        </p>
                                        {isAdmin ? (
                                          <AsyncButton
                                            size="sm"
                                            variant="outline"
                                            className="h-9"
                                            errorToast={t("symbols:childChoice.failed")}
                                            onClick={() =>
                                              acceptChildChoiceEnergy(
                                                concept.id,
                                                insight.energyProposal!.to,
                                              )
                                            }
                                          >
                                            {t("symbols:childChoice.acceptProposal")}
                                          </AsyncButton>
                                        ) : null}
                                      </div>
                                    ) : null}
                                  </div>
                                );
                              })()}
                              {/* Keep the sentence clear of the artwork half of the card. */}
                              {concept.activityPrompt ? (
                                <p className="mt-3 line-clamp-2 max-w-[95%] text-sm text-muted-foreground sm:max-w-[62%]">
                                  {concept.activityPrompt}
                                </p>
                              ) : null}
                            </div>
                            {/* Actions sit ON the artwork: their own frosted tray keeps
                      them readable over any image colour. */}
                            <div className="flex shrink-0 flex-col gap-1.5 rounded-full bg-background/70 p-1 ring-1 ring-black/[0.06] backdrop-blur-md sm:flex-row">
                              <PillButton
                                size="sm"
                                onClick={() => fillConcept(concept)}
                                aria-label={t("common:edit")}
                                className="h-11 w-11 justify-center px-0"
                              >
                                <Pencil className="h-4 w-4" />
                              </PillButton>
                              {/* Duplicate — every family builds variants, not just us. */}
                              <AsyncButton
                                size="sm"
                                variant="outline"
                                aria-label={t("symbols:concepts.duplicate")}
                                title={t("symbols:concepts.duplicate")}
                                disabled={!isAdmin || duplicatingId === concept.id}
                                errorToast={t("symbols:concepts.duplicateFailed")}
                                className="h-11 w-11 rounded-full p-0"
                                onClick={() => duplicateConceptRow(concept.id)}
                              >
                                <Copy className="h-4 w-4" />
                              </AsyncButton>
                              <PillButton
                                size="sm"
                                tone="destructive"
                                onClick={() => deleteConcept(concept.id)}
                                aria-label={t("common:remove")}
                                className="h-11 w-11 justify-center px-0"
                              >
                                <Trash2 className="h-4 w-4" />
                              </PillButton>
                            </div>
                          </div>
                        </SurfaceCard>
                      ))}
                      {filteredConcepts.length === 0 ? (
                        <div className="rounded-3xl glass-slate p-6 text-center ring-1 ring-black/[0.04] md:col-span-2">
                          <p className="text-base text-muted-foreground">
                            {t("symbols:concepts.noMatch")}
                          </p>
                          {anyFilterActive ? (
                            <Button
                              type="button"
                              variant="outline"
                              className="mt-3 h-11 rounded-full px-5"
                              onClick={resetConceptFilters}
                            >
                              {t("symbols:concepts.resetFilters")}
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : null}

          {section === "sets" ? (
            <div className="space-y-4">
              {/* Theme Store — catalog first. Every edit happens in a drawer.
              The title/subtitle live on the drawer header, so this section
              only renders the primary action (no duplicate heading). */}
              <div className="flex justify-end">
                <AsyncButton
                  className="h-11 rounded-full px-5 font-bold"
                  onClick={async () => {
                    const result = await createSet({
                      data: {
                        accessToken: await getAccessToken(),
                        name: t("symbols:store.newSetName"),
                        description: null,
                        licenseNotes: null,
                        designPrompt: null,
                      },
                    });
                    setState(result as SymbolsState);
                  }}
                  errorToast={t("symbols:store.toast.saveFailed")}
                >
                  {t("symbols:store.newSet")}
                </AsyncButton>
              </div>

              {isFounder ? (
                <AsyncButton
                  variant="outline"
                  className="h-10 w-full rounded-full"
                  onClick={openProposals}
                  errorToast={t("symbols:store.proposals.failed")}
                >
                  {t("symbols:store.proposals.open")}
                </AsyncButton>
              ) : null}

              <SetFilterBar
                selected={storeFilters}
                onToggle={toggleStoreFilter}
                showFlagged={isFounder}
                counts={storeCounts}
              />

              <div className="grid gap-4 lg:grid-cols-2">
                {visibleStoreSets.map((set) => (
                  <SetCard
                    key={set.id}
                    set={set}
                    totalConcepts={state?.concepts.length ?? 0}
                    onOpen={openStoreSet}
                  />
                ))}
                {visibleStoreSets.length === 0 ? (
                  <p className="rounded-3xl bg-muted/40 p-6 text-center text-sm text-muted-foreground lg:col-span-2">
                    {t("symbols:store.empty")}
                  </p>
                ) : null}
              </div>
              {/* The matrix now lives in a nested drawer inside the set drawer —
              this page is a pure catalog. */}
            </div>
          ) : null}
        </>

        {/* Theme Store drawers — the single place a set is edited, published,
          installed, reported or moderated. */}
        <SetEditorDrawer
          // Keyed by set id: switching sets forces a clean remount so no draft or
          // matrix row from the previous set can bleed into the new one.
          key={activeStoreSet?.id ?? "no-set"}
          set={activeStoreSet}
          open={editorOpen}
          onOpenChange={setEditorOpen}
          totalConcepts={state?.concepts.length ?? 0}
          canActivate={isAdmin}
          onSave={saveStoreSet}
          onActivate={async () => {
            // Subscription model: activating points the family at the ORIGINAL
            // theme — no copy is made, so curated updates keep arriving.
            if (!activeStoreSet) return;
            await activate({
              id: activeStoreSet.id,
              coverageCount: activeStoreSet.coverageCount,
            });
            setEditorOpen(false);
          }}
          previewLoading={
            Boolean(activeStoreSet?.ownedByMe || activeStoreSet?.subscribed) &&
            activeStoreSet?.id !== state?.selectedSetId
          }
          previewTiles={
            // Server truth only: `state.selectedSetId` is whatever set the loaded
            // matrixAssets actually belong to, so no old artwork can flash through.
            (activeStoreSet?.ownedByMe || activeStoreSet?.subscribed) &&
            activeStoreSet?.id === state?.selectedSetId
              ? (state?.matrixAssets ?? [])
                  .filter((m) => m.asset?.signedUrl)
                  .map((m) => ({
                    id: m.conceptId,
                    signedUrl: m.asset?.signedUrl ?? null,
                    storagePath: m.asset?.storagePath ?? null,
                    altText: m.asset?.altText || m.label,
                    label: m.label,
                  }))
              : activeStoreSet?.previewAssets
          }
          onOpenBrowse={
            activeStoreSet && !activeStoreSet.ownedByMe
              ? () => void openBrowse(activeStoreSet)
              : undefined
          }
          browseSlot={
            activeStoreSet && !activeStoreSet.ownedByMe ? (
              <SymbolSetBrowseDrawer
                open={browseOpen}
                onOpenChange={setBrowseOpen}
                setName={activeStoreSet.name}
                tiles={browseTiles}
                loading={browseLoading}
              />
            ) : null
          }
          onOpenMatrixFiltered={(filter) => {
            if (!activeStoreSet) return;
            if (activeStoreSet.id !== selectedSetId) void openSet(activeStoreSet.id);
            setMatrixFilter(filter);
            setMatrixOpen(true);
          }}
          onOpenMatrix={() => {
            if (!activeStoreSet) return;
            if (activeStoreSet.id !== selectedSetId) void openSet(activeStoreSet.id);
            setMatrixOpen(true);
          }}
          matrixSlot={
            activeStoreSet?.ownedByMe || activeStoreSet?.subscribed ? (
              <SymbolMatrixDrawer
                key={activeStoreSet.id}
                originVisibility={activeStoreSet.originVisibility ?? null}
                open={matrixOpen}
                onOpenChange={(next) => {
                  setMatrixOpen(next);
                  if (!next) {
                    setMatrixFilter("all");
                    setFailedUpload(null);
                    setGenerateQueue([]);
                  }
                }}
                setName={activeStoreSet.name}
                // Only ever render rows that belong to the open set.
                rows={
                  activeStoreSet.id === selectedSetId
                    ? (state?.matrixAssets ?? []).map((row) => ({
                        ...row,
                        scopeStatus: scopeFor(row.conceptKey),
                      }))
                    : []
                }
                canEditScope={isAdmin}
                onOpenScope={(row) => {
                  setScopeError(null);
                  setScopeTarget({
                    conceptId: row.conceptId,
                    label: row.label,
                    conceptKey: row.conceptKey,
                  });
                }}
                totalConcepts={state?.concepts.length ?? 0}
                mappedCount={activeStoreSet.coverageCount}
                designPrompt={activeStoreSet.designPrompt}
                generatingConceptId={generatingConceptId}
                uploadingConceptId={uploadingConceptId}
                justDoneConceptId={justDoneConceptId}
                contentTypeBusyAssetId={contentTypeBusyAssetId}
                /* Pictures stay editable in subscribed themes too — the per-row
                  check below keeps a curator's original read-only. */
                canEditPrivacy={isAdmin}
                isFounder={isFounder}
                subscribed={activeStoreSet.subscribed === true}
                onResetOverride={(row) => void resetOverride(row.conceptId)}
                onMeasureSizes={isFounder ? measureAssetDimensions : undefined}
                failedConceptId={failedUpload?.conceptId ?? null}
                failedReason={failedUpload?.reason ?? null}
                filter={matrixFilter}
                onFilterChange={setMatrixFilter}
                queueRemaining={batchRunning ? Math.max(1, batchRunning.total - batchRunning.done - batchRunning.failed) : 0}
                batchMissingCount={batchMissing}
                batchProgressPercent={batchRunning ? batchProgress(batchRunning).percent : null}
                batchLabel={
                  batchRunning
                    ? t("symbols:batch.buttonRunning", {
                        done: batchRunning.done + batchRunning.failed,
                        total: batchRunning.total,
                      })
                    : null
                }
                onCancelQueue={() => undefined}
                onGenerateAllMissing={() => setBatchOpen(true)}
                onRetryUpload={(row) => {
                  const retry = failedUpload;
                  if (!retry || retry.conceptId !== row.conceptId) return;
                  const matrix = state?.matrixAssets.find((m) => m.conceptId === row.conceptId);
                  if (matrix) void uploadMatrixImage(matrix, retry.file, retry.contentType);
                }}
                onSetContentType={(row, contentType) => {
                  if (!row.asset) return;
                  void correctContentType(contentType, [row.asset.id]);
                }}
                onMarkAllAiBased={() => void correctContentType("ai_based", null)}
                onPickFile={(row, file) => {
                  // Privacy gate: the parent declares what this image is BEFORE
                  // any byte leaves the device.
                  const matrix = state?.matrixAssets.find((m) => m.conceptId === row.conceptId);
                  if (matrix) setPendingUpload({ matrix, file });
                }}
                onGenerate={(row) => {
                  const matrix = state?.matrixAssets.find((m) => m.conceptId === row.conceptId);
                  if (!matrix) return;
                  setGenerationTarget(matrix);
                  setCopyState("idle");
                  setPromptCopiedOnce(false);
                  setGenerationError(null);
                }}
              />
            ) : null
          }
          loadPublishPreview={loadPublishPreview}
          onPublish={() =>
            runStoreAction((accessToken, setId) => publishSet({ data: { accessToken, setId } }))
          }
          onUnpublish={() =>
            runStoreAction((accessToken, setId) => unpublishSet({ data: { accessToken, setId } }))
          }
          onDelete={() =>
            runStoreAction((accessToken, setId) => deleteSet({ data: { accessToken, setId } }))
          }
          onInstall={async () => {
            // 1-Click Install: clone into a child-named private copy AND make it
            // the family's active theme in one atomic server call. Tapping twice
            // simply re-activates the existing copy (idempotent server-side).
            if (!activeStoreSet) return;
            const result = (await installAndActivate({
              data: {
                accessToken: await getAccessToken(),
                setId: activeStoreSet.id,
                locale: i18n.language.startsWith("en") ? "en" : "de",
              },
            })) as { installedSetId: string; reused: boolean; mappedAssets: number };
            setSelectedSetId(result.installedSetId);
            await refresh(result.installedSetId);
            pingSymbolsChanged();
            setEditorOpen(false);
            toast.success(
              result.reused
                ? t("symbols:store.toast.installedReused")
                : t("symbols:store.toast.installedMapped", { count: result.mappedAssets }),
            );
          }}
          onReport={() => {
            setEditorOpen(false);
            setReportOpen(true);
          }}
          isFounder={isFounder}
          onSetOfficial={async (official) => {
            if (!activeStoreSet) return;
            await setOfficial({
              data: { accessToken: await getAccessToken(), setId: activeStoreSet.id, official },
            });
            await refresh(selectedSetId ?? undefined);
            setEditorOpen(false);
          }}
          onProposeConcept={async (item) => {
            await proposeConcept({
              data: {
                accessToken: await getAccessToken(),
                conceptKey: item.conceptKey,
                label: item.label,
              },
            });
          }}
        />

        <SetReportDrawer
          setName={activeStoreSet?.name ?? ""}
          open={reportOpen}
          onOpenChange={setReportOpen}
          onSubmit={async (reason) => {
            if (!activeStoreSet) return;
            await reportSet({
              data: { accessToken: await getAccessToken(), setId: activeStoreSet.id, reason },
            });
            setReportOpen(false);
          }}
        />

        <SetModerationDrawer
          detail={moderationDetail}
          open={moderationOpen}
          onOpenChange={setModerationOpen}
          onArchive={() =>
            runStoreAction((accessToken, setId) =>
              moderateSet({ data: { accessToken, setId, action: "archive" } }),
            )
          }
          onDismiss={() =>
            runStoreAction((accessToken, setId) =>
              moderateSet({ data: { accessToken, setId, action: "dismiss" } }),
            )
          }
        />

        <ConceptScopeDrawer
          open={!!scopeTarget}
          onOpenChange={(next) => {
            if (!next) {
              setScopeTarget(null);
              setScopeError(null);
            }
          }}
          conceptLabel={scopeTarget?.label ?? ""}
          status={scopeTarget ? scopeFor(scopeTarget.conceptKey) : "private"}
          role={scopeRole}
          isOrigin={
            scopeTarget ? state?.conceptScopes?.[scopeTarget.conceptKey]?.isOrigin === true : false
          }
          busy={scopeBusy}
          error={scopeError}
          onAction={(action) => void applyScopeAction(action)}
        />

        <ConceptProposalsDrawer
          proposals={proposals}
          open={proposalsOpen}
          onOpenChange={setProposalsOpen}
          onResolve={handleResolveProposal}
        />

        <ActivityActionDoors
          door={activityDoor}
          onClose={() => setActivityDoor(null)}
          label={conceptForm.label}
          imageUrl={editorImageUrl}
          layer={{
            contentClassName: layerClass("imageWorkshop", "content"),
            overlayClassName: layerClass("imageWorkshop", "overlay"),
          }}
          onConfirmGuided={() => {
            setActivityDoor(null);
            setGuidedEditing(true);
            setGuidedResume(null);
            setGuidedStep("name");
            setConceptDrawerOpen(false);
            setGuidedOpen(true);
          }}
          onConfirmDuplicate={async () => {
            if (!editingConceptId) return;
            await duplicateConceptRow(editingConceptId);
            setActivityDoor(null);
            toast.success(t("symbols:concepts.duplicated", { defaultValue: "Aktivität dupliziert" }));
          }}
        />
        <LightDrawerShell
          open={demoStepThemeInfoOpen}
          onOpenChange={setDemoStepThemeInfoOpen}
          nested
          icon={Footprints}
          title={t("symbols:microSteps.demoTheme.title")}
          contentClassName={layerClass("imageWorkshop", "content")}
          overlayClassName={layerClass("imageWorkshop", "overlay")}
        >
          <p className="px-4 pb-6 text-lg leading-relaxed text-slate-700">
            {t("symbols:microSteps.demoTheme.body")}
          </p>
        </LightDrawerShell>
        {/* Micro-step detail — nested above the activity editor so closing it
          lands the parent right back on the step list they came from. */}
        <DrawerNestedRoot
          open={stepEditor !== null}
          onOpenChange={(open: boolean) => {
            if (!open && !stepSaving) setStepEditor(null);
          }}
        >
          {/* Same calm navy tone as the activity editor underneath: white glass
            cards only read as cards on a dark surface. */}
          <DrawerContent
            className={`${layerClass("stepEditor", "content")} drawer-on-dark max-h-[92dvh] border-transparent bg-slate-900 text-slate-50 [&>div:first-child]:bg-white/25`}
            overlayClassName={layerClass("stepEditor", "overlay")}
          >
            <DrawerHeader className="border-b border-white/15 text-left">
              <DrawerTitle className="flex items-center gap-3">
                {/* The parent activity's own picture — instant orientation. */}
                {editingConceptId ? (
                  <UniversalIcon
                    source={{ kind: "concept", conceptId: editingConceptId }}
                    size="sm"
                    className="animate-fade-in shrink-0 rounded-xl"
                  />
                ) : null}
                <Footprints className="h-5 w-5 shrink-0 text-sky-300" aria-hidden />
                <span className="text-slate-50">
                  {t("symbols:microSteps.stepEditor.title", {
                    index: (stepEditor?.index ?? 0) + 1,
                  })}
                </span>
              </DrawerTitle>
              <DrawerDescription className="text-slate-100">
                {t("symbols:microSteps.stepEditor.of", { parent: stepEditor?.parentLabel ?? "" })}
              </DrawerDescription>
            </DrawerHeader>
            <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
              <EditorCard
                colorBoard
                icon={<Pencil className="h-4 w-4" />}
                title={t("symbols:microSteps.stepEditor.nameTitle", {
                  index: (stepEditor?.index ?? 0) + 1,
                })}
                hint={t("symbols:microSteps.stepEditor.nameHint")}
                tone={ACTIVITY_EDITOR_TONE.stepName}
              >
                {/* Step artwork next to its name; empty stays empty (no
                  placeholder box pretending a picture exists). */}
                <div className="flex items-center gap-3">
                  {stepEditor && conceptsWithImage.has(stepEditor.stepId) ? (
                    <UniversalIcon
                      source={{ kind: "concept", conceptId: stepEditor.stepId }}
                      size="md"
                      className="animate-fade-in shrink-0 rounded-xl"
                    />
                  ) : null}
                  <SmartInput
                    value={stepEditor?.label ?? ""}
                    aria-label={t("symbols:microSteps.stepEditor.nameTitle", {
                      index: (stepEditor?.index ?? 0) + 1,
                    })}
                    onChange={(next) =>
                      setStepEditor((prev) => (prev ? { ...prev, label: next } : prev))
                    }
                    className="h-14 w-full text-lg"
                  />
                </div>
              </EditorCard>

              {isPublicDemoFamily ? (
                /* Public demo: steps are pinned to the Klar theme. Explain it
                  instead of hiding the choice — a missing button reads as a bug. */
                <button
                  type="button"
                  onClick={() => setDemoStepThemeInfoOpen(true)}
                  className="flex min-h-11 w-full items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-left text-base text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Palette className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                  <span className="flex-1">{t("symbols:microSteps.demoTheme.line")}</span>
                  <Info className="h-4 w-4 shrink-0 text-slate-50" aria-hidden />
                </button>
              ) : null}
              <EditorCard
                colorBoard
                icon={<TimerIcon className="h-4 w-4" />}
                tone={ACTIVITY_EDITOR_TONE.stepTimer}
                title={t("symbols:microSteps.stepEditor.timerTitle")}
                hint={t("symbols:microSteps.stepEditor.timerHint")}
              >
                <ChipScroller ariaLabel={t("symbols:microSteps.stepEditor.timerTitle")}>
                  {([false, true] as const).map((own) => (
                    <PillButton
                      key={String(own)}
                      size="sm"
                      tone={(stepEditor?.ownTimer ?? false) === own ? "success" : "neutral"}
                      aria-pressed={(stepEditor?.ownTimer ?? false) === own}
                      onClick={() =>
                        setStepEditor((prev) => (prev ? { ...prev, ownTimer: own } : prev))
                      }
                    >
                      {own
                        ? t("symbols:microSteps.stepEditor.timerOwn")
                        : t("symbols:microSteps.stepEditor.timerGeneral")}
                    </PillButton>
                  ))}
                </ChipScroller>
                {stepEditor?.ownTimer ? (
                  <NumberDrawerField
                    variant="duration"
                    value={stepEditor.seconds && stepEditor.seconds > 0 ? stepEditor.seconds : null}
                    onChange={(v) =>
                      setStepEditor((prev) =>
                        prev ? { ...prev, seconds: v == null ? null : Number(v) } : prev,
                      )
                    }
                    unit="s"
                    min={0}
                    max={1800}
                    step={5}
                    placeholder={t("symbols:microSteps.timerPlaceholder")}
                    triggerClassName="mt-3 h-14 w-full rounded-2xl border-border bg-background px-4 text-lg font-semibold"
                  />
                ) : (
                  <p className="mt-3 text-sm text-slate-700">
                    {conceptForm.microStepSeconds && conceptForm.microStepSeconds > 0
                      ? t("symbols:microSteps.stepEditor.generalValue", {
                          seconds: conceptForm.microStepSeconds,
                        })
                      : t("symbols:microSteps.stepEditor.generalNone")}
                  </p>
                )}
              </EditorCard>

              <EditorCard
                colorBoard
                icon={<ImageIcon className="h-4 w-4" />}
                tone={ACTIVITY_EDITOR_TONE.stepPicture}
                title={t("planner:conceptEditor.prompt.title")}
                hint={t("planner:conceptEditor.prompt.hint")}
              >
                <TextDrawerField
                  value={stepEditor?.activityPrompt ?? ""}
                  onChange={(value) =>
                    setStepEditor((prev) => (prev ? { ...prev, activityPrompt: value } : prev))
                  }
                  label={t("planner:conceptEditor.prompt.title")}
                  placeholder={t("planner:conceptEditor.promptPlaceholder")}
                  triggerClassName="w-full rounded-2xl"
                />
                {renderImageDoors(stepEditor?.stepId ?? null, stepEditor?.activityPrompt ?? "")}
              </EditorCard>

              {/* Founder curation is decided per save — show WHICH choice is
                live here, so a step never lands in the wrong place silently. */}
              {isFounder && scopeFor(conceptForm.conceptKey) === "standard" ? (
                <div className="rounded-2xl bg-violet-100 p-3 ring-1 ring-violet-300">
                  <p className="text-xs font-bold uppercase tracking-wide text-violet-900">
                    {t("symbols:scope.propagate.title")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {([false, true] as const).map((toAll) => (
                      <PillButton
                        key={String(toAll)}
                        size="sm"
                        tone={propagateToAllFamilies === toAll ? "success" : "neutral"}
                        aria-pressed={propagateToAllFamilies === toAll}
                        onClick={() => setPropagateToAllFamilies(toAll)}
                      >
                        {propagateToAllFamilies === toAll ? (
                          <Check className="h-4 w-4" aria-hidden />
                        ) : null}
                        {t(toAll ? "symbols:scope.propagate.all" : "symbols:scope.propagate.mine")}
                      </PillButton>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <DrawerFooter>
              <AsyncButton
                className="h-12 w-full rounded-full"
                disabled={!stepEditor?.label.trim()}
                onClick={saveStepEditor}
              >
                <Check className="h-4 w-4" />
                {t("symbols:microSteps.stepEditor.save")}
              </AsyncButton>
              {confirmStepDelete ? (
                <div className="rounded-2xl bg-rose-100 p-3 ring-1 ring-rose-300">
                  <p className="text-sm font-semibold text-rose-900">
                    {t("symbols:microSteps.stepEditor.deleteConfirm")}
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <AsyncButton
                      variant="destructive"
                      className="h-11 w-full rounded-full"
                      onClick={async () => {
                        const id = stepEditor?.stepId;
                        if (!id) return;
                        await deleteConcept(id);
                        setConfirmStepDelete(false);
                        setStepEditor(null);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      {t("symbols:microSteps.stepEditor.deleteYes")}
                    </AsyncButton>
                    <button
                      type="button"
                      onClick={() => setConfirmStepDelete(false)}
                      className="inline-flex h-11 w-full items-center justify-center rounded-full bg-muted px-4 text-sm font-semibold text-foreground"
                    >
                      {t("symbols:microSteps.stepEditor.deleteCancel")}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmStepDelete(true)}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-muted px-4 text-sm font-semibold text-rose-800"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  {t("symbols:microSteps.stepEditor.delete")}
                </button>
              )}
            </DrawerFooter>
          </DrawerContent>
        </DrawerNestedRoot>

        <UploadContentTypeDrawer
          elevated={imageDoorFromEditor}
          open={Boolean(pendingUpload)}
          onOpenChange={(next) => {
            if (!next) setPendingUpload(null);
          }}
          fileName={pendingUpload?.file.name ?? null}
          onChoose={(contentType) => {
            const target = pendingUpload;
            setPendingUpload(null);
            if (target) void uploadMatrixImage(target.matrix, target.file, contentType);
          }}
        />
      </AdminSymbolMatrixContext.Provider>
    </section>
  );
}
