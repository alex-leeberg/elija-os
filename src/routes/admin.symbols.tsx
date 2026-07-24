import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { startTransition, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Timer as TimerIcon, Check, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { RoutineLibraryPanel } from "@/components/admin/RoutineLibraryPanel";
import { KidViewRoutineDisplayToggle } from "@/components/admin/KidViewRoutineDisplayToggle";
import { LucideDynamicIcon, SAFE_TAG_ICONS } from "@/components/admin/LucideDynamicIcon";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { TagFilterBar, matchesSingleTag, type AvailableTag } from "@/components/admin/TagFilterBar";
import { TagInput } from "@/components/admin/TagInput";
import { LocationDrawerField } from "@/components/admin/LocationDrawerField";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTagDisplayMode } from "@/lib/preferences/useTagDisplayMode";
import { supabase } from "@/integrations/supabase/client";
import { optimizeSymbolImage } from "@/lib/symbols/imageOptimization";
import {
  activateAdminSymbolSet,
  createAdminActivityConcept,
  createAdminSymbolAssetUploadUrl,
  createAdminSymbolSet,
  deleteAdminActivityConcept,
  generateAndSaveAdminSymbolAsset,
  getAdminSymbols,
  listAdminSymbolAssetHistory,
  reactivateAdminSymbolAsset,
  saveAdminSymbolAsset,
  updateAdminActivityConcept,
  updateAdminSymbolSet,
  upsertAdminFamilyTagSetting,
} from "@/server/adminSymbols.functions";
import {
  createAdminLocation,
  deleteAdminLocation,
  updateAdminLocation,
} from "@/server/adminLocations.functions";
import {
  extractConceptMetadataFn,
  resolveAiProposalFn,
} from "@/server/aiOrchestrator.functions";
import { AdminSymbolMatrixContext } from "@/lib/symbols/useConceptImageMap";
import { SymbolsTabSkeleton } from "@/components/admin/skeletons/SymbolsTabSkeleton";
import type { CloudActiveSymbol } from "@/lib/sync/cloudTypes";


export const Route = createFileRoute("/admin/symbols")({ component: AdminSymbols });

type CognitiveLoad = "easy" | "medium" | "hard";
type CognitiveLoadInt = 1 | 2 | 3;
type EnergyImpact = "charge" | "drain" | "neutral";
type LocationZone = "ground_floor" | "upstairs" | "basement" | "outside" | "vehicle" | "external" | "other";

type FamilyLocation = {
  id: string;
  label: string;
  zone: LocationZone;
  shortCode: number;
  sortOrder: number;
  updatedAt: string;
};

type Concept = {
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
  hyperfocusRisk: boolean;
  requiresTransitionSupport: boolean;
  cognitiveLoadInt: CognitiveLoadInt | null;
  /** Epic 2 — Pastel tint for Admin/Parent views only. */
  color: ConceptColor | null;
};

type ConceptColor = "blue" | "pink" | "mint" | "peach" | "lavender";
const CONCEPT_COLORS: ConceptColor[] = ["blue", "pink", "mint", "peach", "lavender"];

type SymbolSet = {
  id: string;
  name: string;
  description: string | null;
  licenseNotes: string | null;
  designPrompt: string | null;
  isActive: boolean;
  coverageCount: number;
  previewAssets: Array<{ id: string; label: string; signedUrl: string | null; altText: string }>;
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
  };
};

type SymbolsState = {
  currentUser: { role: "admin" | "caregiver" };
  activeSymbolSetId: string | null;
  selectedSetId: string | null;
  concepts: Concept[];
  symbolSets: SymbolSet[];
  matrixAssets: MatrixAsset[];
  availableTags: AvailableTag[];
  locations: FamilyLocation[];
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
  hyperfocusRisk: false,
  requiresTransitionSupport: false,
  cognitiveLoadInt: 0 as 0 | CognitiveLoadInt,
  color: "" as "" | ConceptColor,
};

function buildPromptPreview(designPrompt?: string | null, activityPrompt?: string | null) {
  return `${(designPrompt ?? "").trim()}\n\nActivity concept: ${(activityPrompt ?? "").trim()}\n\nHard constraints: single AAC-style symbol, no text, no letters, no watermark, centered object, clean background, child-safe, low visual clutter, square composition suitable for 512x512 display.`.trim();
}

function AdminSymbols() {
  const { t } = useTranslation(["symbols", "common", "planner"]);
  const loadSymbols = useServerFn(getAdminSymbols);
  const createConcept = useServerFn(createAdminActivityConcept);
  const updateConcept = useServerFn(updateAdminActivityConcept);
  const removeConcept = useServerFn(deleteAdminActivityConcept);
  const createSet = useServerFn(createAdminSymbolSet);
  const updateSet = useServerFn(updateAdminSymbolSet);
  const activateSet = useServerFn(activateAdminSymbolSet);
  const createUploadUrl = useServerFn(createAdminSymbolAssetUploadUrl);
  const saveAsset = useServerFn(saveAdminSymbolAsset);
  const generateAsset = useServerFn(generateAndSaveAdminSymbolAsset);
  const listAssetHistory = useServerFn(listAdminSymbolAssetHistory);
  const reactivateAsset = useServerFn(reactivateAdminSymbolAsset);
  const [state, setState] = useState<SymbolsState | null>(null);
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [conceptForm, setConceptForm] = useState(emptyConcept);
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [conceptDrawerOpen, setConceptDrawerOpen] = useState(false);
  const [setForm, setSetForm] = useState({ name: "", description: "", licenseNotes: "", designPrompt: "" });
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">("loading");
  const [message, setMessage] = useState("");
  const [generationTarget, setGenerationTarget] = useState<MatrixAsset | null>(null);
  const [generatingConceptId, setGeneratingConceptId] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");
  const [activityPromptDraft, setActivityPromptDraft] = useState("");
  const [historyEntries, setHistoryEntries] = useState<
    Array<{ id: string; storagePath: string; signedUrl: string | null; altText: string; isActive: boolean; source: string | null; createdAt: string; updatedAt: string }>
  >([]);
  const [historyStatus, setHistoryStatus] = useState<"idle" | "loading" | "error">("idle");
  const [reactivatingAssetId, setReactivatingAssetId] = useState<string | null>(null);
  const [filterTag, setFilterTag] = useState<string | null>(null);
  const [aiMetaFilter, setAiMetaFilter] = useState<"all" | "with" | "without">("all");
  const [showTagIcons, setShowTagIcons] = useState(false);
  const { mode: tagDisplayMode, setMode: setTagDisplayMode } = useTagDisplayMode();
  const [tagPickerFor, setTagPickerFor] = useState<string | null>(null);
  const [tagSavingFor, setTagSavingFor] = useState<string | null>(null);
  const upsertTagSetting = useServerFn(upsertAdminFamilyTagSetting);
  const createLocation = useServerFn(createAdminLocation);
  const updateLocation = useServerFn(updateAdminLocation);
  const removeLocation = useServerFn(deleteAdminLocation);
  const [showLocations, setShowLocations] = useState(false);
  const [locForm, setLocForm] = useState<{ label: string; zone: LocationZone }>({ label: "", zone: "ground_floor" });
  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const locations = state?.locations ?? [];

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
      if (acceptedFields.has("hyperfocusRisk")) next.hyperfocusRisk = extracted.proposed.hyperfocusRisk;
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
          status: accepted.length === 0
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


  const ZONE_LABELS: Record<LocationZone, string> = {
    ground_floor: "Ground floor",
    upstairs: "Upstairs",
    basement: "Keller / Basement",
    outside: "Outside",
    vehicle: "Vehicle",
    external: "Außer Haus / External",
    other: "Other",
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
        await updateLocation({ data: { accessToken: await getAccessToken(), locationId: editingLocId, label, zone: locForm.zone } });
      } else {
        await createLocation({ data: { accessToken: await getAccessToken(), label, zone: locForm.zone } });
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
      setMessage(err instanceof Error && err.message === "location-in-use" ? "Location is used by concepts — reassign first." : "Could not delete location.");
      setStatus("error");
    }
  }
  void refreshAfter;

  const selectedSet = useMemo(
    () => state?.symbolSets.find((set) => set.id === selectedSetId) ?? state?.symbolSets[0] ?? null,
    [selectedSetId, state?.symbolSets],
  );
  const isAdmin = state?.currentUser.role === "admin";
  const availableTags = state?.availableTags ?? [];
  const tagSuggestions = useMemo(() => availableTags.map((t) => t.tag), [availableTags]);
  const hasAiMeta = (c: Concept) =>
    !!(c.behaviorNotes && c.behaviorNotes.trim()) ||
    !!c.energyImpact ||
    !!c.hyperfocusRisk ||
    !!c.locationId ||
    !!c.cognitiveLoadInt ||
    !!c.requiresTransitionSupport;
  const filteredConcepts = useMemo(() => {
    if (!state) return [];
    return state.concepts.filter((c) => {
      if (!matchesSingleTag(c.tags, filterTag)) return false;
      if (aiMetaFilter === "with" && !hasAiMeta(c)) return false;
      if (aiMetaFilter === "without" && hasAiMeta(c)) return false;
      return true;
    });
  }, [state, filterTag, aiMetaFilter]);


  useEffect(() => {
    let isMounted = true;
    async function load() {
      try {
        const result = await loadSymbols({ data: { accessToken: await getAccessToken() } });
        if (!isMounted) return;
        setState(result as SymbolsState);
        setSelectedSetId((result as SymbolsState).selectedSetId);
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
    const result = await loadSymbols({ data: { accessToken: await getAccessToken(), selectedSetId: nextSetId } });
    setState(result as SymbolsState);
    setSelectedSetId((result as SymbolsState).selectedSetId);
    return result as SymbolsState;
  }

  function fillConcept(concept: Concept) {
    setEditingConceptId(concept.id);
    setConceptDrawerOpen(true);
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
      hyperfocusRisk: !!concept.hyperfocusRisk,
      requiresTransitionSupport: !!concept.requiresTransitionSupport,
      cognitiveLoadInt: (concept.cognitiveLoadInt ?? 0) as 0 | CognitiveLoadInt,
      color: (concept.color ?? "") as "" | ConceptColor,
    });
  }

  async function saveConcept() {
    if (!conceptForm.label.trim()) return;
    setStatus("saving");
    try {
      const payload = {
        accessToken: await getAccessToken(),
        label: conceptForm.label,
        conceptKey: conceptForm.conceptKey || undefined,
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
        hyperfocusRisk: conceptForm.hyperfocusRisk,
        requiresTransitionSupport: conceptForm.requiresTransitionSupport,
        cognitiveLoadInt: conceptForm.cognitiveLoadInt || null,
        color: conceptForm.color || null,
      };
      const result = editingConceptId
        ? await updateConcept({ data: { ...payload, conceptId: editingConceptId } })
        : await createConcept({ data: payload });
      setState(result as SymbolsState);
      setConceptForm(emptyConcept);
      setEditingConceptId(null);
      setConceptDrawerOpen(false);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch {
      setMessage("Could not save concept.");
      setStatus("error");
    }
  }

  async function deleteConcept(conceptId: string) {
    setStatus("saving");
    try {
      const result = await removeConcept({ data: { accessToken: await getAccessToken(), conceptId } });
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
    setSetForm({ name: set.name, description: set.description ?? "", licenseNotes: set.licenseNotes ?? "", designPrompt: set.designPrompt ?? "" });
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

  async function activate(set: SymbolSet) {
    if (!isAdmin) return;
    if (set.coverageCount < (state?.concepts.length ?? 0)) {
      const ok = window.confirm("This set is missing images for some concepts. Missing concepts will use glyph fallbacks. Activate anyway?");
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

      setMessage("Symbol set activated.");

      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch {
      setMessage("Could not activate symbol set.");
      setStatus("error");
    }
  }

  async function uploadMatrixImage(matrix: MatrixAsset, file: File | undefined) {
    if (!file || !selectedSetId) return;
    setStatus("saving");
    setMessage("Optimizing image…");
    try {
      const optimized = await optimizeSymbolImage(file);
      const accessToken = await getAccessToken();
      const upload = await createUploadUrl({
        data: {
          accessToken,
          setId: selectedSetId,
          conceptId: matrix.conceptId,
          fileName: optimized.fileName,
          fileSizeBytes: optimized.optimizedSizeBytes,
          mimeType: optimized.mimeType,
        },
      });
      setMessage("Uploading optimized image…");
      const { error } = await supabase.storage.from("symbol-assets").uploadToSignedUrl(upload.storagePath, upload.token, optimized.blob, {
        contentType: optimized.mimeType,
      });
      if (error) throw error;
      const result = await saveAsset({
        data: {
          accessToken,
          setId: selectedSetId,
          conceptId: matrix.conceptId,
          storagePath: upload.storagePath,
          altText: matrix.label,
          visualComplexity: matrix.asset?.visualComplexity ?? 1,
          optimization: {
            originalSizeBytes: optimized.originalSizeBytes,
            optimizedSizeBytes: optimized.optimizedSizeBytes,
            width: optimized.width,
            height: optimized.height,
            mimeType: optimized.mimeType,
          },
        },
      });
      setState(result as SymbolsState);
      setMessage(`Optimized to ${Math.max(1, Math.round(optimized.optimizedSizeBytes / 1024))} KB.`);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 900);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err ?? "unknown error");
      setMessage(`Upload failed: ${detail}`);
      setStatus("error");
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
      case "symbol-set-design-prompt-required":
        return "Set is missing a Design Prompt.";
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
      const override = trimmedDraft && trimmedDraft !== dbValue ? trimmedDraft : null;
      const result = await generateAsset({
        data: {
          accessToken: await getAccessToken(),
          setId: selectedSetId,
          conceptId: generationTarget.conceptId,
          activityPromptOverride: override,
        },
      });
      setState(result as SymbolsState);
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
    setActivityPromptDraft(generationTarget.activityPrompt ?? "");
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

  async function handleSaveActivityPrompt() {
    if (!generationTarget) return;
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
    const refreshedMatrix = result.matrixAssets.find((m) => m.conceptId === generationTarget.conceptId);
    startTransition(() => {
      setState(result);
      if (refreshedMatrix) setGenerationTarget(refreshedMatrix);
    });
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

  const dbActivityPrompt = (generationTarget?.activityPrompt ?? "").trim();
  const draftIsDirty = activityPromptDraft.trim() !== dbActivityPrompt;
  const combinedPrompt = generationTarget
    ? buildPromptPreview(selectedSet?.designPrompt, activityPromptDraft)
    : "";
  const canGenerate = Boolean(
    generationTarget && selectedSet?.designPrompt && activityPromptDraft.trim().length > 0,
  );

  // Anti-FOES: first paint = geometry-preserving skeleton, never empty text.
  if (status === "loading" && !state) {
    return <SymbolsTabSkeleton />;
  }

  return (
    <section className="space-y-6">
      <Drawer
        open={!!generationTarget}
        onOpenChange={(open: boolean) => {
          if (!open && generatingConceptId === null && reactivatingAssetId === null) {
            setGenerationTarget(null);
            setGenerationError(null);
          }
        }}
      >
        <DrawerContent className="max-h-[92dvh] border-border bg-card text-card-foreground">

          <DrawerHeader className="text-left">
            <DrawerTitle>{t("symbols:generator.title")}</DrawerTitle>
            <DrawerDescription>{generationTarget?.label} · {selectedSet?.name}</DrawerDescription>
          </DrawerHeader>

          <div className="flex-1 overflow-y-auto px-4 space-y-4">

            {/* Area 1 — Symbol Set Style Prompt (read-only) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("symbols:generator.styleLabel")}
              </label>
              <div className="max-h-40 overflow-y-auto rounded-2xl border border-border bg-muted/40 p-3 text-sm leading-6 text-foreground whitespace-pre-wrap">
                {selectedSet?.designPrompt?.trim() || t("symbols:generator.styleEmpty")}
              </div>
            </div>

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
                      className="h-5 px-1.5 py-0 text-[10px] uppercase tracking-wide whitespace-nowrap"
                    >
                      {t("symbols:generator.notSaved")}
                    </Badge>
                  ) : null}
                </div>
                <AsyncButton
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!draftIsDirty || generatingConceptId !== null || reactivatingAssetId !== null}
                  onClick={handleSaveActivityPrompt}
                  successToast={t("symbols:generator.saveSuccess")}
                  errorToast={t("symbols:generator.saveError")}
                >
                  {t("symbols:generator.saveToConcept")}
                </AsyncButton>
              </div>
              <TextDrawerField
                value={activityPromptDraft}
                onChange={setActivityPromptDraft}
                title={t("symbols:generator.activityLabel")}
                placeholder={t("symbols:generator.activityPlaceholder")}
                maxLength={1000}
                disabled={generatingConceptId !== null || reactivatingAssetId !== null}
                triggerClassName="rounded-2xl min-h-[7rem] items-start"
              />
              <p className="text-[11px] text-muted-foreground">
                {t("symbols:generator.activityHintPrefix")}
                <span className="font-semibold">{t("symbols:generator.saveToConcept")}</span>
                {t("symbols:generator.activityHintSuffix")}
              </p>
            </div>

            {/* Pillar 3 — Previous Generations */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("symbols:generator.history")}
              </label>
              {historyStatus === "loading" ? (
                <p className="text-xs text-muted-foreground">{t("symbols:generator.historyLoading")}</p>
              ) : historyStatus === "error" ? (
                <p className="text-xs text-destructive">{t("symbols:generator.historyError")}</p>
              ) : historyEntries.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t("symbols:generator.historyEmpty")}</p>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {historyEntries.map((entry) => {
                    const busy = reactivatingAssetId === entry.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => !entry.isActive && !busy && handleReactivateAsset(entry.id)}
                        disabled={entry.isActive || reactivatingAssetId !== null || generatingConceptId !== null}
                        title={entry.isActive ? t("symbols:generator.historyActiveTitle") : t("symbols:generator.historyReactivateTitle")}
                        className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border ${entry.isActive ? "border-primary ring-2 ring-primary/40" : "border-border hover:border-primary/60"} bg-background disabled:cursor-default`}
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
                          <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">—</div>
                        )}
                        {entry.isActive ? (
                          <span className="absolute bottom-0 left-0 right-0 bg-primary/90 text-center text-[9px] font-semibold uppercase tracking-wide text-primary-foreground">
                            {t("symbols:generator.historyActive")}
                          </span>
                        ) : busy ? (
                          <span className="absolute inset-0 flex items-center justify-center bg-background/70">
                            <Loader2 className="h-4 w-4 animate-spin" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {generationError ? (
              <div role="alert" className="rounded-2xl border border-destructive bg-destructive/15 px-4 py-3 text-sm font-semibold text-destructive">
                {generationError}
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {t("symbols:generator.replaceFooter")}
            </p>
          </div>

          <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-border bg-card p-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => { setGenerationTarget(null); setGenerationError(null); }}
              disabled={generatingConceptId !== null || reactivatingAssetId !== null}
              className="inline-flex h-10 items-center justify-center rounded-full border border-border bg-background px-4 text-sm font-semibold text-foreground disabled:opacity-40"
            >
              {t("symbols:generator.cancel")}
            </button>
            <button
              type="button"
              onClick={() => copyPrompt(combinedPrompt)}
              disabled={generatingConceptId !== null || reactivatingAssetId !== null}
              className="inline-flex h-10 items-center justify-center rounded-full border border-border bg-background px-4 text-sm font-semibold text-foreground disabled:opacity-40"
            >
              {copyState === "copied" ? t("symbols:generator.copied") : t("symbols:generator.copy")}
            </button>
            <button
              type="button"
              onClick={generateMatrixImage}
              disabled={generatingConceptId !== null || reactivatingAssetId !== null || !canGenerate}
              className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
            >
              {generatingConceptId !== null ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("symbols:generator.generating")}
                </span>
              ) : generationError ? t("symbols:generator.retry") : t("symbols:generator.generate")}
            </button>
          </div>
        </DrawerContent>
      </Drawer>
      <div className="rounded-[28px] border border-border bg-card p-6 text-card-foreground shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-normal">{t("symbols:title")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("symbols:subtitle")}</p>
          </div>
          {/* Anti-FOES: never render "Wird geladen…" text — the page-level
              SymbolsTabSkeleton already covers the first paint. Keep only the
              transient "Saving / Saved / Error" affordances; idle and loading
              render nothing. */}
          {status === "saving" || status === "saved" || status === "error" ? (
            <p
              className="text-sm font-medium text-muted-foreground"
              aria-live="polite"
            >
              {status === "saving"
                ? t("common:saving")
                : status === "saved"
                  ? message || t("common:saved")
                  : message || t("common:error")}
            </p>
          ) : null}
        </div>
      </div>

      <AdminSymbolMatrixContext.Provider value={state?.matrixAssets ?? null}>
      <Tabs defaultValue="concepts" className="space-y-6">
        <TabsList className="rounded-full bg-card p-1">
          <TabsTrigger value="concepts" className="rounded-full px-5">{t("symbols:tabs.concepts")}</TabsTrigger>
          <TabsTrigger value="routines" className="rounded-full px-5">{t("symbols:tabs.routines")}</TabsTrigger>
          <TabsTrigger value="sets" className="rounded-full px-5">{t("symbols:tabs.sets")}</TabsTrigger>
        </TabsList>

        <TabsContent value="routines" className="space-y-6">
          <KidViewRoutineDisplayToggle getAccessToken={getAccessToken} isAdmin />
          <RoutineLibraryPanel />
        </TabsContent>

        <TabsContent value="concepts" className="space-y-6">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingConceptId(null);
                setConceptForm(emptyConcept);
                setConceptDrawerOpen(true);
              }}
              className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              {t("symbols:newConcept")}
            </button>
          </div>
          <AdminConfigDrawer
            open={conceptDrawerOpen}
            onOpenChange={(o) => {
              setConceptDrawerOpen(o);
              if (!o) {
                setEditingConceptId(null);
                setConceptForm(emptyConcept);
              }
            }}
            title={editingConceptId ? t("planner:conceptEditor.drawerTitleEdit") : t("planner:conceptEditor.drawerTitleNew")}
          >
          <div className="rounded-[28px] bg-card p-6 text-card-foreground shadow-sm">
{/* keep existing form body */}
            <h3 className="text-xl font-semibold tracking-normal">{editingConceptId ? t("planner:conceptEditor.titleEdit") : t("planner:conceptEditor.titleNew")}</h3>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_140px_140px_auto]">
              <input value={conceptForm.label} onChange={(event) => setConceptForm((form) => ({ ...form, label: event.target.value }))} placeholder={t("planner:conceptEditor.labelPlaceholder")} className="h-12 rounded-2xl border border-border bg-background px-4 text-base font-semibold text-foreground outline-none focus:border-primary" />
              <input value={conceptForm.conceptKey} onChange={(event) => setConceptForm((form) => ({ ...form, conceptKey: event.target.value }))} placeholder={t("planner:conceptEditor.keyPlaceholder")} className="h-12 rounded-2xl border border-border bg-background px-4 text-base text-foreground outline-none focus:border-primary" />
              <div className="relative">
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
                  triggerClassName="h-12 w-full rounded-2xl border-border bg-background px-4"
                />
                <span className="pointer-events-none absolute -top-2 left-3 bg-card px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t("planner:conceptEditor.timerLabel")}</span>
              </div>
              <div className="relative">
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
                  triggerClassName="h-12 w-full rounded-2xl border-border bg-background px-4"
                />
                <span className="pointer-events-none absolute -top-2 left-3 bg-card px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t("planner:conceptEditor.estLabel")}</span>
              </div>
              <button type="button" onClick={saveConcept} disabled={status === "saving"} className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">{t("planner:conceptEditor.save")}</button>
            </div>
            <div className="mt-3">
              <TagInput
                value={conceptForm.tags}
                onChange={(tags) => setConceptForm((form) => ({ ...form, tags }))}
                suggestions={tagSuggestions}
                placeholder={t("planner:conceptEditor.tagsPlaceholder")}
                ariaLabel={t("planner:conceptEditor.tagsAria")}
              />
              <p className="mt-2 text-xs text-muted-foreground">{t("planner:conceptEditor.tagsHint")}</p>
            </div>
            <textarea value={conceptForm.activityPrompt} onChange={(event) => setConceptForm((form) => ({ ...form, activityPrompt: event.target.value }))} placeholder={t("planner:conceptEditor.promptPlaceholder")} className="mt-3 min-h-28 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none focus:border-primary" />
            <p className="mt-2 text-xs text-muted-foreground">{t("planner:conceptEditor.promptHint")}</p>

            {/* Phase 5.1 — Monotropism routing context: spatial + cognitive + energy + behavior toggles. */}
            <div className="mt-5 rounded-2xl border border-border bg-background/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("planner:conceptEditor.routing.title")}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t("planner:conceptEditor.routing.subtitle")}</p>

              {/* Location — nested Vaul drawer (Epic 3.2) */}
              <div className="mt-3">
                <label className="text-xs font-semibold text-foreground">{t("planner:conceptEditor.location.label")}</label>
                <div className="mt-1">
                  <LocationDrawerField
                    value={conceptForm.locationId}
                    onChange={(id) => setConceptForm((form) => ({ ...form, locationId: id }))}
                    locations={locations.map((l) => ({ id: l.id, label: l.label, zone: l.zone }))}
                    zoneOrder={Object.keys(ZONE_LABELS) as LocationZone[]}
                    zoneLabels={ZONE_LABELS}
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
                      label: t("planner:conceptEditor.location.label"),
                      none: t("planner:conceptEditor.location.none"),
                      placeholder: t("planner:conceptEditor.location.placeholder"),
                      drawerTitle: t("planner:conceptEditor.location.drawerTitle"),
                      drawerDescription: t("planner:conceptEditor.location.drawerDescription"),
                      addLocation: t("planner:conceptEditor.location.addLocation"),
                      newLabelPlaceholder: t("planner:conceptEditor.location.newLabelPlaceholder"),
                      create: t("planner:conceptEditor.location.create"),
                      cancel: t("planner:conceptEditor.location.cancel"),
                    }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{t("planner:conceptEditor.location.hint")}</p>
              </div>

              {/* Cognitive load 1/2/3 pills */}
              <div className="mt-4">
                <label className="text-xs font-semibold text-foreground">Cognitive load</label>
                <div className="mt-1 flex gap-2">
                  {([1, 2, 3] as const).map((lv) => {
                    const active = conceptForm.cognitiveLoadInt === lv;
                    const labels: Record<1 | 2 | 3, string> = { 1: "1 · Easy", 2: "2 · Medium", 3: "3 · Hard" };
                    return (
                      <button
                        key={lv}
                        type="button"
                        onClick={() => setConceptForm((form) => ({ ...form, cognitiveLoadInt: active ? 0 : lv }))}
                        className={`h-11 flex-1 rounded-2xl border px-3 text-sm font-semibold transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/60"}`}
                      >
                        {labels[lv]}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">AI shapes the day by trailing hard blocks (3) with easier recovery (1).</p>
              </div>

              {/* Energy impact radio */}
              <div className="mt-4">
                <label className="text-xs font-semibold text-foreground">Energy impact</label>
                <div className="mt-1 flex gap-2">
                  {(["charge", "neutral", "drain"] as const).map((nrg) => {
                    const active = conceptForm.energyImpact === nrg;
                    return (
                      <button
                        key={nrg}
                        type="button"
                        onClick={() => setConceptForm((form) => ({ ...form, energyImpact: active ? "" : nrg }))}
                        className={`h-11 flex-1 rounded-2xl border px-3 text-sm font-semibold capitalize transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/60"}`}
                      >
                        {nrg}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">AI runs an energy ledger — it won't queue two consecutive draining tasks.</p>
              </div>

              {/* Behavior toggles */}
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-background p-3">
                  <input
                    type="checkbox"
                    checked={conceptForm.hyperfocusRisk}
                    onChange={(e) => setConceptForm((form) => ({ ...form, hyperfocusRisk: e.target.checked }))}
                    className="mt-1 h-4 w-4"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-foreground">Hyperfocus risk</span>
                    <span className="block text-[11px] text-muted-foreground">AI follows it with a high-motivation anchor to allow exit.</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-background p-3">
                  <input
                    type="checkbox"
                    checked={conceptForm.requiresTransitionSupport}
                    onChange={(e) => setConceptForm((form) => ({ ...form, requiresTransitionSupport: e.target.checked }))}
                    className="mt-1 h-4 w-4"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-foreground">Needs transition support</span>
                    <span className="block text-[11px] text-muted-foreground">AI inserts a bridging activity before this block.</span>
                  </span>
                </label>
              </div>

              {/* Parent memo (NOT sent to AI) */}
              <div className="mt-4">
                <label className="text-xs font-semibold text-foreground" htmlFor="concept-behavior-notes">
                  Parent memo <span className="font-normal text-muted-foreground">(used for AI extraction below)</span>
                </label>
                <textarea
                  id="concept-behavior-notes"
                  value={conceptForm.behaviorNotes}
                  onChange={(event) => setConceptForm((form) => ({ ...form, behaviorNotes: event.target.value.slice(0, 2000) }))}
                  placeholder="Free-text reminders for caregivers. Stays private — never sent to the LLM, so it can't bloat tokens or trigger hallucinations."
                  className="mt-1 min-h-24 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none focus:border-primary"
                />
                <p className="mt-1 text-right text-[11px] text-muted-foreground">{conceptForm.behaviorNotes.length} / 2000</p>

                {/* Phase 6.0 — AI Metadata Extractor */}
                <div className="mt-3 flex w-full flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={runExtract}
                    disabled={extractStatus === "loading" || conceptForm.behaviorNotes.trim().length < 4}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-base font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40 sm:h-9 sm:w-auto sm:text-xs"
                  >
                    {extractStatus === "loading" ? "✨ Extracting…" : "✨ Extract with AI"}
                  </button>
                  <span className="text-[11px] text-muted-foreground">
                    Translates the memo into Monotropism fields. You review every change.
                  </span>
                </div>
                {extractStatus === "error" && extractError ? (
                  <p className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{extractError}</p>
                ) : null}

                {extracted ? (
                  <div className="mt-3 rounded-2xl border border-primary/40 bg-primary/5 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-foreground">AI proposed changes</p>
                        {extracted.proposed.rationale ? (
                          <p className="mt-1 text-[11px] italic text-muted-foreground">"{extracted.proposed.rationale}"</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={dismissExtraction}
                        className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Dismiss all
                      </button>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {([
                        ["locationId", "Location"],
                        ["cognitiveLoadInt", "Cognitive load"],
                        ["energyImpact", "Energy"],
                        ["hyperfocusRisk", "Hyperfocus risk"],
                        ["requiresTransitionSupport", "Transition support"],
                      ] as const).map(([key, label]) => {
                        const before = extracted.snapshot[key];
                        const after = (extracted.proposed as ExtractFields)[key];
                        const changed = before !== after;
                        const checked = acceptedFields.has(key);
                        const fmt = (v: unknown) => {
                          if (v === null || v === "" || v === undefined) return "—";
                          if (key === "locationId" && typeof v === "string") {
                            return locations.find((l) => l.id === v)?.label ?? "Unknown";
                          }
                          if (typeof v === "boolean") return v ? "Yes" : "No";
                          return String(v);
                        };
                        return (
                          <label
                            key={key}
                            className={`flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-[12px] ${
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
                              <span className={changed ? "font-semibold text-foreground" : ""}>{fmt(after)}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={dismissExtraction}
                        className="h-8 rounded-full border border-border bg-background px-3 text-[11px] font-semibold text-foreground"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={applyExtraction}
                        disabled={acceptedFields.size === 0}
                        className="h-8 rounded-full bg-primary px-3 text-[11px] font-semibold text-primary-foreground disabled:opacity-40"
                      >
                        Apply {acceptedFields.size} {acceptedFields.size === 1 ? "change" : "changes"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Epic 2 — Concept color (Admin/Parent views only; stripped for Kid View) */}
            <div className="mt-5 rounded-2xl border border-border bg-background/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Card color</p>
              <p className="mt-1 text-xs text-muted-foreground">Pastel tint shown on Plan / Live / Mobile Drawer. Kid View never sees this.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setConceptForm((f) => ({ ...f, color: "" }))}
                  className={`h-10 rounded-full border-2 px-4 text-xs font-semibold ${conceptForm.color === "" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground"}`}
                >
                  None
                </button>
                {CONCEPT_COLORS.map((c) => {
                  const active = conceptForm.color === c;
                  const swatch: Record<ConceptColor, string> = {
                    blue: "bg-sky-200 dark:bg-sky-800",
                    pink: "bg-pink-200 dark:bg-pink-800",
                    mint: "bg-emerald-200 dark:bg-emerald-800",
                    peach: "bg-orange-200 dark:bg-orange-800",
                    lavender: "bg-violet-200 dark:bg-violet-800",
                  };
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setConceptForm((f) => ({ ...f, color: c }))}
                      aria-label={c}
                      className={`h-10 w-10 rounded-full border-2 ${swatch[c]} ${active ? "border-primary ring-2 ring-primary/50" : "border-border"}`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={saveConcept}
                disabled={status === "saving"}
                className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {status === "saving" ? "Saving…" : "Save concept"}
              </button>
            </div>
          </div>
          </AdminConfigDrawer>

          {/* Locations management — collapsible */}
          <div className="rounded-[24px] border border-border bg-card p-4 text-card-foreground shadow-sm">
            <button
              type="button"
              onClick={() => setShowLocations((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">{t("symbols:locations.title")}</p>
                <p className="text-xs text-muted-foreground">{t("symbols:locations.subtitle", { count: locations.length })}</p>
              </div>
              <span className="text-xs font-semibold text-muted-foreground">{showLocations ? t("common:hide") : t("common:manage")}</span>
            </button>
            {showLocations ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-dashed border-border bg-muted/40 p-3 text-[11px] text-muted-foreground">
                  <p className="mb-1 font-semibold text-foreground">🧮 AI Routing Math (Spatial Cost)</p>
                  <ul className="space-y-0.5">
                    <li>• Same location → <span className="font-mono">0 cost</span></li>
                    <li>• Different location, same zone → <span className="font-mono">1 cost</span></li>
                    <li>• Different zone → <span className="font-mono">2 cost</span></li>
                  </ul>
                  <p className="mt-2 italic">The AI balances these costs against Energy (Charge / Drain). A highly motivating "Charge" activity (like riding the car) will override spatial costs.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={locForm.label}
                    onChange={(e) => setLocForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder={editingLocId ? "Edit location label" : "New location label"}
                    className="h-10 flex-1 min-w-[180px] rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
                  />
                  <select
                    value={locForm.zone}
                    onChange={(e) => setLocForm((f) => ({ ...f, zone: e.target.value as LocationZone }))}
                    className="h-10 rounded-xl border border-border bg-background px-2 text-sm text-foreground"
                  >
                    {(Object.keys(ZONE_LABELS) as LocationZone[]).map((z) => (
                      <option key={z} value={z}>{ZONE_LABELS[z]}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={saveLocation}
                    className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
                  >
                    {editingLocId ? "Update" : "Add"}
                  </button>
                  {editingLocId ? (
                    <button
                      type="button"
                      onClick={() => { setEditingLocId(null); setLocForm({ label: "", zone: "ground_floor" }); }}
                      className="h-10 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {locations.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground sm:col-span-2">
                      No locations yet. Add rooms (Bathroom, Kitchen…) so the AI can route by space.
                    </p>
                  ) : null}
                  {locations.map((loc) => (
                    <div key={loc.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{loc.label}</p>
                        <p className="text-[11px] text-muted-foreground">{ZONE_LABELS[loc.zone]} · code {loc.shortCode}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => { setEditingLocId(loc.id); setLocForm({ label: loc.label, zone: loc.zone }); }}
                          className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-foreground"
                        >
                          {t("common:edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteLocation(loc.id)}
                          className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground"
                        >
                          {t("common:remove")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {availableTags.length > 0 && isAdmin ? (
            <div className="rounded-[24px] border border-border bg-card p-4 text-card-foreground shadow-sm">
              <button
                type="button"
                onClick={() => setShowTagIcons((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <div>
                  <p className="text-sm font-semibold text-foreground">{t("symbols:tagIcons.title")}</p>
                  <p className="text-xs text-muted-foreground">{t("symbols:tagIcons.subtitle", { count: availableTags.length })}</p>
                </div>
                <span className="text-xs font-semibold text-muted-foreground">{showTagIcons ? t("common:hide") : t("common:manage")}</span>
              </button>
              {showTagIcons ? (
                <div className="mt-4">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {availableTags.map((t) => (
                      <div key={t.tag} className="flex items-center gap-3 rounded-2xl border border-border bg-background p-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card">
                          <LucideDynamicIcon
                            name={t.lucideIcon ?? undefined}
                            className="h-4 w-4 text-foreground"
                            fallback={<span aria-hidden className="text-base leading-none">{t.top?.glyph ?? "□"}</span>}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold capitalize">{t.tag}</p>
                          <p className="text-[10px] text-muted-foreground">{t.lucideIcon ?? "no icon"} · {t.usageCount}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTagPickerFor(tagPickerFor === t.tag ? null : t.tag)}
                          className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold"
                        >
                          {tagPickerFor === t.tag ? "Close" : "Pick"}
                        </button>
                      </div>
                    ))}
                  </div>
                  {tagPickerFor ? (
                    <div className="mt-3 rounded-2xl border border-border bg-background p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold capitalize">Icon for: {tagPickerFor}</p>
                        <button
                          type="button"
                          disabled={tagSavingFor === tagPickerFor}
                          onClick={async () => {
                            const tag = tagPickerFor;
                            if (!tag) return;
                            setTagSavingFor(tag);
                            try {
                              const result = await upsertTagSetting({ data: { accessToken: await getAccessToken(), tagName: tag, lucideIcon: null } });
                              setState(result as SymbolsState);
                            } finally {
                              setTagSavingFor(null);
                            }
                          }}
                          className="text-xs font-semibold text-muted-foreground underline"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
                        {SAFE_TAG_ICONS.map((iconName) => (
                          <button
                            key={iconName}
                            type="button"
                            disabled={tagSavingFor === tagPickerFor}
                            onClick={async () => {
                              const tag = tagPickerFor;
                              if (!tag) return;
                              setTagSavingFor(tag);
                              try {
                                const result = await upsertTagSetting({ data: { accessToken: await getAccessToken(), tagName: tag, lucideIcon: iconName } });
                                setState(result as SymbolsState);
                              } finally {
                                setTagSavingFor(null);
                              }
                            }}
                            title={iconName}
                            className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card hover:bg-accent"
                          >
                            <LucideDynamicIcon name={iconName} className="h-4 w-4 text-foreground" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {availableTags.length > 0 ? (
            <div className="rounded-[24px] border border-border bg-card p-4 text-card-foreground shadow-sm">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("symbols:filterByTag")}</p>
              <TagFilterBar
                tags={availableTags}
                selected={filterTag}
                onSelect={setFilterTag}
                displayMode={tagDisplayMode}
                onDisplayModeChange={setTagDisplayMode}
              />
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{t("symbols:aiMeta")}</span>
                {([
                  ["all", t("symbols:aiMetaFilter.all")],
                  ["with", t("symbols:aiMetaFilter.with")],
                  ["without", t("symbols:aiMetaFilter.without")],
                ] as const).map(([key, label]) => {
                  const active = aiMetaFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAiMetaFilter(key)}
                      className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200"
                          : "border-border bg-background text-muted-foreground hover:border-emerald-300 hover:text-emerald-700"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 md:grid-cols-2">
            {filteredConcepts.map((concept) => (
              <article key={concept.id} className="rounded-[24px] border border-border bg-card p-5 text-card-foreground shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold tracking-normal">{concept.label}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{concept.conceptKey}</p>
                    {concept.tags.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {concept.tags.map((tag) => (
                          <span key={tag} className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-secondary-foreground">
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-muted-foreground">Untagged</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {concept.defaultMinDurationSeconds > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                          <TimerIcon className="h-3 w-3" />
                          {Math.round(concept.defaultMinDurationSeconds / 60)} min
                        </span>
                      ) : null}
                      {hasAiMeta(concept) ? (
                        <Badge variant="outline" className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <Check className="h-3 w-3" /> AI Meta
                        </Badge>
                      ) : null}
                    </div>
                    {concept.activityPrompt ? <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{concept.activityPrompt}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => fillConcept(concept)} className="rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground">{t("common:edit")}</button>
                    <button type="button" onClick={() => deleteConcept(concept.id)} className="rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-muted-foreground">{t("common:remove")}</button>
                  </div>
                </div>
              </article>
            ))}
            {filteredConcepts.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border bg-background p-6 text-center text-sm text-muted-foreground md:col-span-2">
                No concepts match the selected tags.
              </p>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="sets" className="space-y-6">
          <div className="rounded-[28px] border border-border bg-card p-6 text-card-foreground shadow-sm">
            <h3 className="text-xl font-semibold tracking-normal">{editingSetId ? "Edit Symbol Set" : "New Symbol Set"}</h3>
            <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_1fr_1fr_auto]">
              <input value={setForm.name} onChange={(event) => setSetForm((form) => ({ ...form, name: event.target.value }))} placeholder="Set name" className="h-12 rounded-2xl border border-border bg-background px-4 text-base font-semibold text-foreground outline-none focus:border-primary" />
              <input value={setForm.description} onChange={(event) => setSetForm((form) => ({ ...form, description: event.target.value }))} placeholder="Description" className="h-12 rounded-2xl border border-border bg-background px-4 text-base text-foreground outline-none focus:border-primary" />
              <input value={setForm.licenseNotes} onChange={(event) => setSetForm((form) => ({ ...form, licenseNotes: event.target.value }))} placeholder="License notes" className="h-12 rounded-2xl border border-border bg-background px-4 text-base text-foreground outline-none focus:border-primary" />
              <button type="button" onClick={saveSet} disabled={status === "saving"} className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50">Save</button>
            </div>
            <textarea value={setForm.designPrompt} onChange={(event) => setSetForm((form) => ({ ...form, designPrompt: event.target.value }))} placeholder="Design Prompt" className="mt-3 min-h-32 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none focus:border-primary" />
            <p className="mt-2 text-xs text-muted-foreground">Defines the visual style for every AI-generated symbol in this set.</p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {state?.symbolSets.map((set) => (
              <article key={set.id} className="rounded-[28px] border border-border bg-card p-5 text-card-foreground shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold tracking-normal">{set.name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{set.description || "No description"}</p>
                    <p className="mt-2 text-xs font-semibold text-muted-foreground">{set.isActive ? "Active" : "Inactive"} · {set.coverageCount}/{state?.concepts.length ?? 0} mapped</p>
                    {set.designPrompt ? <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{set.designPrompt}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => openSet(set.id)} className="rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground">Matrix</button>
                    <button type="button" onClick={() => fillSet(set)} className="rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground">Edit</button>
                    <button type="button" onClick={() => activate(set)} disabled={!isAdmin || set.isActive} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">Activate</button>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-4 gap-2">
                  {set.previewAssets.length ? set.previewAssets.map((asset) => (
                    <div key={asset.id} className="aspect-square overflow-hidden rounded-2xl border border-border bg-background">
                      {asset.signedUrl ? <img src={asset.signedUrl} alt={asset.altText || asset.label} className="h-full w-full object-cover" /> : null}
                    </div>
                  )) : [0, 1, 2, 3].map((item) => <div key={item} className="aspect-square rounded-2xl border border-dashed border-border bg-background" />)}
                </div>
              </article>
            ))}
          </div>

          {selectedSet ? (
            <div className="rounded-[28px] border border-border bg-card p-6 text-card-foreground shadow-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 className="text-xl font-semibold tracking-normal">{selectedSet.name} Matrix</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Attach one private image to each concept in this set.</p>
                </div>
                <p className="text-sm font-semibold text-muted-foreground">{selectedSet.coverageCount}/{state?.concepts.length ?? 0} mapped</p>
              </div>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {state?.matrixAssets.map((matrix) => (
                  <article key={matrix.conceptId} className="flex gap-4 rounded-[24px] border border-border bg-background p-4">
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-card text-4xl leading-none">
                      {matrix.asset?.signedUrl ? <img src={matrix.asset.signedUrl} alt={matrix.asset.altText || matrix.label} className="h-full w-full object-cover" /> : matrix.glyph}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-base font-semibold tracking-normal">{matrix.label}</h4>
                      <p className="mt-1 text-xs text-muted-foreground">{matrix.conceptKey}{matrix.tags.length ? ` · ${matrix.tags.join(", ")}` : ""}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <label className="inline-flex h-10 cursor-pointer items-center justify-center rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground">
                          {matrix.asset ? "Replace" : "Upload"}
                          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => uploadMatrixImage(matrix, event.target.files?.[0])} />
                        </label>
                        <button type="button" onClick={() => { setGenerationTarget(matrix); setCopyState("idle"); setGenerationError(null); }} disabled={!selectedSet?.designPrompt || !matrix.activityPrompt || generatingConceptId === matrix.conceptId} className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-40">
                          {generatingConceptId === matrix.conceptId ? t("symbols:generator.generating") : t("symbols:generator.generateWithAi")}
                        </button>
                      </div>
                      {(!selectedSet?.designPrompt || !matrix.activityPrompt) ? <p className="mt-2 text-xs text-muted-foreground">Add Design Prompt and Activity Prompt to enable AI generation.</p> : null}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </TabsContent>
      </Tabs>
      </AdminSymbolMatrixContext.Provider>
    </section>
  );
}
