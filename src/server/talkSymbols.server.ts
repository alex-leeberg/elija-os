/**
 * talkSymbols.server — curation of the pictures on the child's speaking surface.
 *
 * Two scopes, one table (`talk_symbol_assets`):
 *   - `global` (`family_id IS NULL`): the founder standard every family sees,
 *   - `family`: this family's own override.
 *
 * The board owns the places; a request may only name a place the board has.
 * Pictures reuse the existing `symbol-assets` bucket and the same signed-URL
 * contract as the activity image workshop, so nothing new has to be learned.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from "crypto";

import {
  isTalkSlotKey,
  effectiveTalkThemeSetId,
  resolveTalkSymbols,
  talkAutoLogSlotKey,
  talkSlots,
  TALK_AUTOLOG_AREA,
  TALK_MEDICINE_AREA,
  type TalkSymbolScope,
} from "@elija-os/core/talk/talkSymbols";
import { AUTOLOG_KINDS } from "@elija-os/core/autolog/prompt";
import { resolveSlotPrefs } from "@elija-os/core/talk/talkSlotPrefs";
import { defaultTalkEnergyPoints } from "@elija-os/core/talk/talkSignals";
import { TALK_PAUSE_ACTIONS, TALK_PAUSE_AREA } from "@elija-os/core/talk/talkPauseActions";

import {
  listThumbnailTransform,
  SIGNED_URL_TTL_SECONDS,
} from "@elija-os/core/symbols/thumbnailContract";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resolveImageModel } from "@elija-os/core/symbols/imageModels";
import { assertFishAmount, chargeFishAmount } from "@/server/aiBudget.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";

import { callAiImageModel } from "./adminSymbols.server";
import { buildTalkImagePrompt } from "@elija-os/core/talk/talkImagePrompt";
import { normalizeRenderStyle } from "@elija-os/core/symbols/renderStyle";
import { getTalkDynamicTiles } from "./talkDynamic.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const BUCKET = "symbol-assets";
const MAX_AI_BYTES = 6 * 1024 * 1024;

type Admin = Awaited<ReturnType<typeof getVerifiedAdminFamily>>;

function assertSlot(key: string): void {
  if (!isTalkSlotKey(key)) throw new Error("talk-slot-unknown");
}

function assertScope(admin: Admin, scope: TalkSymbolScope): void {
  if (scope === "global" && !admin.isFounder) throw new Error("talk-standard-founder-required");
}

function cleanFileName(name: string) {
  const cleaned = (name || "talk-image").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 90);
  return cleaned || "talk-image";
}

/** Founder standards live outside any family folder, so they are never purged
 *  with a family and can be read by every tenant through the resolver. */
function pathRoot(admin: Admin, scope: TalkSymbolScope) {
  return scope === "global" ? "talk-standard" : `${admin.familyId}/talk`;
}

function slotFolder(key: string) {
  return key.replace(/[^a-zA-Z0-9._-]+/g, "-");
}

async function signedUrl(storagePath: string | null | undefined, big = false) {
  if (!storagePath) return null;
  const { data } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS, {
      transform: big ? undefined : listThumbnailTransform(),
    });
  return data?.signedUrl ?? null;
}

async function loadRows(familyId: string) {
  const { data, error } = await (supabaseAdmin as any)
    .from("talk_symbol_assets")
    .select("id, family_id, symbol_key, symbol_set_id, storage_path, alt_text, metadata, updated_at")
    .eq("is_deleted", false)
    .or(`family_id.is.null,family_id.eq.${familyId}`);
  if (error) throw new Error("talk-symbols-read-failed");
  return (data ?? []) as any[];
}

export type TalkTheme = {
  setId: string;
  name: string;
  visibility: "official" | "community" | "private";
  isActive: boolean;
  designPrompt: string | null;
  designType: string | null;
  hardConstraints: string | null;
};

/**
 * Every theme a talker picture may be made for: the official ones (so the four
 * standards can always be pre-curated) plus this family's own. The active theme
 * is marked, never privileged in the list — the parents decide where to curate.
 */
async function loadTalkThemes(familyId: string): Promise<{
  activeSetId: string | null;
  generalSetId: string | null;
  talkThemeSetId: string | null;
  followsGeneralTheme: boolean;
  themes: TalkTheme[];
}> {
  const db = supabaseAdmin as any;
  const [{ data: family }, { data: settings }, { data: sets }] = await Promise.all([
    db.from("families").select("active_symbol_set_id").eq("id", familyId).maybeSingle(),
    db.from("family_settings").select("talk_theme_set_id").eq("family_id", familyId).maybeSingle(),
    db
      .from("symbol_sets")
      .select("id, name, visibility, family_id, design_prompt, design_type, hard_constraints")
      .eq("is_deleted", false)
      .or(`family_id.eq.${familyId},visibility.eq.official`)
      .order("name", { ascending: true }),
  ]);
  const generalSetId = (family?.active_symbol_set_id as string | null) ?? null;
  const rows = (sets ?? []) as any[];
  const clearSetId = (rows.find((set) => set.visibility === "official" && set.name === "Klar")?.id as string | undefined) ?? null;
  const storedTalkThemeSetId = settings ? (settings.talk_theme_set_id as string | null) : undefined;
  const effective = effectiveTalkThemeSetId(storedTalkThemeSetId, generalSetId, clearSetId);
  const activeSetId = effective.setId;
  const themes: TalkTheme[] = rows.map((set) => ({
    setId: set.id as string,
    name: (set.name as string) ?? "",
    visibility: (set.visibility ?? "private") as "official" | "community" | "private",
    isActive: set.id === activeSetId,
    designPrompt: (set.design_prompt as string | null) ?? null,
    designType: (set.design_type as string | null) ?? null,
    hardConstraints: (set.hard_constraints as string | null) ?? null,
  }));
  // Official themes first (they are the shared ground), then the family's own.
  themes.sort((a, b) => {
    const rank = (t: TalkTheme) => (t.visibility === "official" ? 0 : 1);
    return rank(a) - rank(b) || a.name.localeCompare(b.name);
  });
  return {
    activeSetId,
    generalSetId,
    talkThemeSetId: storedTalkThemeSetId ?? clearSetId,
    followsGeneralTheme: effective.followsGeneralTheme,
    themes,
  };
}

/** Fallback order for "some other theme has a picture": official themes first. */
function setPriorityOf(themes: readonly TalkTheme[]): string[] {
  return themes.map((theme) => theme.setId);
}


export type TalkSymbolEntry = {
  key: string;
  kind: "area" | "phrase" | "dynamic" | "custom" | "pause";
  areaId: string;
  symbolKey: string;
  glyph: string;
  /** Label for a family-fed place (food, people, topic); null for fixed places. */
  label: string | null;
  /** Which picture the child sees right now. */
  activeScope: TalkSymbolScope | null;
  activeUrl: string | null;
  /** Theme of that picture; `null` = a picture that counts for every theme. */
  activeSetId: string | null;
  /** True when that picture was made for the theme the child sees right now. */
  activeMatchesTheme: boolean;
  altText: string | null;
  hasFamilyPicture: boolean;
  hasGlobalPicture: boolean;
  /** What lies in each drawer, so the founder can see BOTH, not just the winner. */
  familyUrl: string | null;
  globalUrl: string | null;
  /**
   * Per theme what lies in the two drawers. Key is the theme id, or `"all"` for
   * a picture that counts for every theme. A theme without an entry is empty —
   * and that is allowed: nothing here is mandatory.
   */
  themePictures: Record<
    string,
    {
      familyUrl: string | null;
      globalUrl: string | null;
      /** The stored object, so an existing picture can be assigned to another
       *  picture world without uploading or generating anything again. */
      familyPath: string | null;
      globalPath: string | null;
    }
  >;

  /** Hidden from the child's talker — still fully visible to the parents. */
  isHidden: boolean;
  /** The family's own position inside its area, `null` = automatic order. */
  sortIndex: number | null;
  /** Only for own sentences: the key that may be removed again. */
  phraseKey: string | null;
  /**
   * What this sentence does to the day's energy: signed points, so the parents
   * SEE −18 % or +9 % right here in the workbench.
   */
  energyPoints: number;
  /** The shipped default, so "own setting" is distinguishable from "standard". */
  energyDefault: number;
  /** True when this family (or the founder standard) set an own value. */
  energyIsCustom: boolean;
};


/** The whole board with its resolved pictures — one read for the workbench. */
export async function listTalkSymbols(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const [rows, themeInfo] = await Promise.all([
    loadRows(admin.familyId),
    loadTalkThemes(admin.familyId),
  ]);
  const resolved = resolveTalkSymbols(
    rows.map((row) => ({
      symbolKey: row.symbol_key as string,
      familyId: (row.family_id as string | null) ?? null,
      setId: (row.symbol_set_id as string | null) ?? null,
      storagePath: row.storage_path as string,
      altText: (row.alt_text as string) ?? "",
    })),
    admin.familyId,
    {
      activeSetId: themeInfo.activeSetId,
      setPriority: setPriorityOf(themeInfo.themes),
      preferActiveThemeAcrossScopes: !themeInfo.followsGeneralTheme,
    },
  );

  /* Both drawers, per theme. `"all"` is the picture that counts everywhere. */
  const themeKeyOf = (row: any) => `${row.symbol_key as string}::${(row.symbol_set_id as string | null) ?? "all"}`;
  const familyPathsByTheme = new Map<string, string>(
    rows
      .filter((row) => row.family_id === admin.familyId)
      .map((row) => [themeKeyOf(row), row.storage_path as string]),
  );
  const globalPathsByTheme = new Map<string, string>(
    rows.filter((row) => row.family_id === null).map((row) => [themeKeyOf(row), row.storage_path as string]),
  );
  const familyPaths = new Map<string, string>(
    rows
      .filter((row) => row.family_id === admin.familyId && row.symbol_set_id === null)
      .map((row) => [row.symbol_key as string, row.storage_path as string]),
  );
  const globalPaths = new Map<string, string>(
    rows
      .filter((row) => row.family_id === null && row.symbol_set_id === null)
      .map((row) => [row.symbol_key as string, row.storage_path as string]),
  );
  const themeSlots: Array<string | null> = [null, ...themeInfo.themes.map((theme) => theme.setId)];


  const fixed = talkSlots();
  const areaFallback = new Map(
    fixed
      .filter((slot) => slot.kind === "area")
      .map((slot) => [String(slot.areaId), { symbolKey: slot.symbolKey, glyph: slot.glyph }]),
  );

  /* Hide/order preferences and own sentences travel with the list, so the
     workbench shows the WHOLE truth — including the tiles the child does not
     see right now. */
  const { getTalkBoardPrefs } = await import("./talkPrefs.server");
  const board = await getTalkBoardPrefs(accessToken);
  const prefs = new Map(Object.entries(board.slots));

  const entries: TalkSymbolEntry[] = [];
  /* Signing a storage URL is a network round trip. Doing it inside the loop
     made the parents wait for ~60 sequential calls; collect first, sign all at
     once — the child's board is fast for exactly this reason. */
  const pending: Array<{
    entry: TalkSymbolEntry;
    paths: { active: string | null; family: string | null; global: string | null };
    themes: Array<{ themeKey: string; family: string | null; global: string | null }>;
  }> = [];
  const push = (slot: {
    key: string;
    kind: "area" | "phrase" | "dynamic" | "custom" | "pause";
    areaId: string;
    symbolKey: string;
    glyph: string;
    label?: string | null;
    phraseKey?: string | null;
  }) => {
    const picture = resolved.get(slot.key) ?? null;
    const familyPath = familyPaths.get(slot.key) ?? null;
    const globalPath = globalPaths.get(slot.key) ?? null;
    const pref = prefs.get(slot.key) ?? null;
    const shipped = defaultTalkEnergyPoints(slot.key as never);
    const own = typeof pref?.energyPoints === "number" ? pref.energyPoints : null;
    const themePictures: TalkSymbolEntry["themePictures"] = {};
    const themePaths: Array<{ themeKey: string; family: string | null; global: string | null }> = [];
    for (const setId of themeSlots) {
      const themeKey = setId ?? "all";
      const family = familyPathsByTheme.get(`${slot.key}::${themeKey}`) ?? null;
      const global = globalPathsByTheme.get(`${slot.key}::${themeKey}`) ?? null;
      themePictures[themeKey] = { familyUrl: null, globalUrl: null, familyPath: family, globalPath: global };
      themePaths.push({ themeKey, family, global });
    }
    const entry: TalkSymbolEntry = {
      key: slot.key,
      kind: slot.kind,
      areaId: slot.areaId,
      symbolKey: slot.symbolKey,
      glyph: slot.glyph,
      label: slot.label ?? null,
      activeScope: picture?.scope ?? null,
      activeUrl: null,
      activeSetId: picture?.setId ?? null,
      activeMatchesTheme: picture?.matchedActiveSet ?? false,
      altText: picture?.altText ?? null,
      // "Vorhanden" counts a picture in ANY picture world, not just the
      // world-agnostic one — otherwise a curated world reads as empty.
      hasFamilyPicture: themePaths.some((theme) => Boolean(theme.family)),
      hasGlobalPicture: themePaths.some((theme) => Boolean(theme.global)),

      familyUrl: null,
      globalUrl: null,
      themePictures,
      isHidden: pref?.isHidden === true,
      sortIndex: pref?.sortIndex ?? null,
      phraseKey: slot.phraseKey ?? null,
      energyPoints: own ?? shipped,
      energyDefault: shipped,
      energyIsCustom: own !== null,
    };
    entries.push(entry);
    pending.push({
      entry,
      paths: {
        active: picture?.storagePath ?? null,
        family: familyPath,
        global: globalPath,
      },
      themes: themePaths,
    });
  };


  for (const slot of fixed) push(slot);

  for (const action of TALK_PAUSE_ACTIONS) {
    push({
      key: action.key,
      kind: "pause",
      areaId: TALK_PAUSE_AREA,
      symbolKey: action.symbolKey,
      glyph: action.glyph,
    });
  }

  // The family-fed places (food, people, topic) are curatable too — otherwise
  // exactly the three new areas would stay without pictures. The workbench sees
  // every tile, hidden ones included.
  const dynamic = await getTalkDynamicTiles(accessToken, { applyPrefs: false });
  for (const area of ["food", "people", "topic"] as const) {
    const fallback = areaFallback.get(area) ?? { symbolKey: "circle", glyph: "•" };
    for (const tile of dynamic[area]) {
      push({
        key: tile.slotKey,
        kind: "dynamic",
        areaId: area,
        symbolKey: fallback.symbolKey,
        glyph: fallback.glyph,
        label: tile.label,
      });
    }
  }

  /* The day's own questions are talker places too: ONE system, one workbench.
     The six question tiles double as the Brain+ tiles, and the medicine list is
     the family's own vocabulary — pictures, picture worlds, hiding and order all
     work exactly as they do for food. */
  push({
    key: `talk.${TALK_AUTOLOG_AREA}.area`,
    kind: "area",
    areaId: TALK_AUTOLOG_AREA,
    symbolKey: "brain",
    glyph: "🧠",
  });
  for (const kind of AUTOLOG_KINDS) {
    push({
      key: talkAutoLogSlotKey(kind),
      kind: "dynamic",
      areaId: TALK_AUTOLOG_AREA,
      symbolKey: "brain",
      glyph: "🧠",
      label: kind,
    });
  }

  const { loadAutoLogOptions } = await import("./dayLogWrite.server");
  const medicines = await loadAutoLogOptions(accessToken, "medication", { full: true }).catch(
    () => [],
  );
  if (medicines.length) {
    push({
      key: `talk.${TALK_MEDICINE_AREA}.area`,
      kind: "area",
      areaId: TALK_MEDICINE_AREA,
      symbolKey: "pill",
      glyph: "💊",
    });
    for (const medicine of medicines) {
      if (!medicine.slotKey) continue;
      push({
        key: medicine.slotKey,
        kind: "dynamic",
        areaId: TALK_MEDICINE_AREA,
        symbolKey: "pill",
        glyph: "💊",
        label: medicine.label,
      });
    }
  }

  // The family's (or the founder's) own talker sentences inside an area.
  for (const custom of board.custom) {
    const fallback = areaFallback.get(custom.areaId) ?? { symbolKey: "circle", glyph: "•" };
    push({
      key: custom.slotKey,
      kind: "custom",
      areaId: custom.areaId,
      symbolKey: fallback.symbolKey,
      glyph: fallback.glyph,
      phraseKey: custom.phraseKey,
    });
  }

  // Focus Mode sentences are talker places too, so the pencil in Focus Mode
  // opens the SAME sentence editor (text, voice, picture, energy).
  {
    const { FOCUS_PHRASES } = await import("@elija-os/core/kid/focusMode");
    const seen = new Set(entries.map((e) => e.key));
    for (const [key, phrase] of Object.entries(FOCUS_PHRASES)) {
      if (seen.has(key)) continue;
      push({ key, kind: "phrase", areaId: "focus", symbolKey: "message-circle", glyph: phrase.glyph, label: phrase.de });
    }
  }

  // All signed URLs in one parallel burst.
  await Promise.all(
    pending.map(async ({ entry, paths, themes }) => {
      const [active, family, global] = await Promise.all([
        signedUrl(paths.active),
        signedUrl(paths.family),
        signedUrl(paths.global),
      ]);
      entry.activeUrl = active;
      entry.familyUrl = family;
      entry.globalUrl = global;
      await Promise.all(
        themes.map(async (theme) => {
          const [familyUrl, globalUrl] = await Promise.all([
            signedUrl(theme.family),
            signedUrl(theme.global),
          ]);
          entry.themePictures[theme.themeKey] = {
            familyUrl,
            globalUrl,
            familyPath: theme.family,
            globalPath: theme.global,
          };
        }),
      );
    }),
  );


  /* Inside an area the family's own position wins; a place without one keeps
     the derived order. Hidden tiles stay in the list — for the parents. */
  const original = new Map(entries.map((entry, index) => [entry.key, index]));
  const ordered = [
    ...entries.filter((entry) => entry.kind === "area"),
    ...entries
      .filter((entry) => entry.kind !== "area")
      .sort((a, b) => {
        const av = a.sortIndex ?? 1000 + (original.get(a.key) ?? 0);
        const bv = b.sortIndex ?? 1000 + (original.get(b.key) ?? 0);
        return av - bv || (original.get(a.key) ?? 0) - (original.get(b.key) ?? 0);
      }),
  ];



  /* Every theme travels with the list, each with its own full prompt — the
     parents see exactly what the server would send for that theme and can copy
     it into any other tool. `style` stays for the active theme. */
  const active = themeInfo.themes.find((theme) => theme.isActive) ?? null;

  return {
    isFounder: admin.isFounder,
    entries: ordered,
    activeSetId: themeInfo.activeSetId,
    generalSetId: themeInfo.generalSetId,
    talkThemeSetId: themeInfo.talkThemeSetId,
    followsGeneralTheme: themeInfo.followsGeneralTheme,
    themes: themeInfo.themes,

    style: {
      label: active?.name ?? null,
      designPrompt: active?.designPrompt ?? null,
      designType: active?.designType ?? null,
      hardConstraints: active?.hardConstraints ?? null,
    },
  };
}



/** Kid View / Live: place → picture, nothing else. */
export async function getTalkSymbolMap(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const [rows, themeInfo] = await Promise.all([
    loadRows(admin.familyId),
    loadTalkThemes(admin.familyId),
  ]);
  const resolved = resolveTalkSymbols(
    rows.map((row) => ({
      symbolKey: row.symbol_key as string,
      familyId: (row.family_id as string | null) ?? null,
      setId: (row.symbol_set_id as string | null) ?? null,
      storagePath: row.storage_path as string,
      altText: (row.alt_text as string) ?? "",
    })),
    admin.familyId,
    {
      activeSetId: themeInfo.activeSetId,
      setPriority: setPriorityOf(themeInfo.themes),
      preferActiveThemeAcrossScopes: !themeInfo.followsGeneralTheme,
    },
  );
  const pictures: Record<string, { url: string; altText: string }> = {};
  const signed = await Promise.all(
    [...resolved].map(async ([key, picture]) => ({
      key,
      altText: picture.altText,
      // 512px list thumbnail (~30 KB instead of ~470 KB): plenty for any talker tile.
      url: await signedUrl(picture.storagePath),
    })),
  );
  for (const item of signed) {
    if (item.url) pictures[item.key] = { url: item.url, altText: item.altText };
  }
  return { pictures };
}

export async function setTalkTheme(accessToken: string, symbolSetId: string | null) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (symbolSetId) await assertTheme(admin.familyId, symbolSetId);
  const { error } = await (supabaseAdmin as any)
    .from("family_settings")
    .upsert(
      {
        family_id: admin.familyId,
        talk_theme_set_id: symbolSetId,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
  if (error) throw new Error("talk-theme-save-failed");
  return listTalkSymbols(accessToken);
}

/**
 * A theme a picture may be filed under: `null` means "counts for every theme".
 * Anything else must be a theme this family may actually see, so a stray id can
 * never file a picture under a stranger's theme.
 */
async function assertTheme(familyId: string, setId: string | null | undefined): Promise<string | null> {
  if (!setId) return null;
  const { themes } = await loadTalkThemes(familyId);
  if (!themes.some((theme) => theme.setId === setId)) throw new Error("talk-theme-invalid");
  return setId;
}


export async function createTalkSymbolUpload(
  accessToken: string,
  input: { slotKey: string; scope: TalkSymbolScope; fileName: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSlot(input.slotKey);
  assertScope(admin, input.scope);
  assertSandboxAllowed(admin.familyId, "storage-upload");
  const storagePath = `${pathRoot(admin, input.scope)}/${slotFolder(input.slotKey)}/${randomUUID()}-${cleanFileName(input.fileName)}`;
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUploadUrl(storagePath, { upsert: false });
  if (error || !data?.token) throw new Error("talk-upload-url-failed");
  return { ok: true as const, storagePath, token: data.token };
}

/** One active row per place and scope: the previous one is retired, not lost. */
/**
 * One picture per place, swapped in ONE statement (`talk_symbol_upsert`), so a
 * failed save can never leave the place empty for the child.
 */
async function replacePicture(
  admin: Admin,
  input: {
    slotKey: string;
    scope: TalkSymbolScope;
    /** `null` files the picture as "counts for every theme". */
    symbolSetId?: string | null;
    storagePath: string;
    altText: string;
    metadata?: Record<string, unknown>;
  },
) {
  const db = supabaseAdmin as any;
  const { error } = await db.rpc("talk_symbol_upsert", {
    _family_id: input.scope === "family" ? admin.familyId : null,
    _symbol_key: input.slotKey,
    _symbol_set_id: input.symbolSetId ?? null,
    _storage_path: input.storagePath,
    _alt_text: input.altText.slice(0, 300),
    _metadata: input.metadata ?? {},
    _actor: admin.userId,
  });
  if (error) throw new Error("talk-symbol-save-failed");
}


export async function saveTalkSymbol(
  accessToken: string,
  input: {
    slotKey: string;
    scope: TalkSymbolScope;
    symbolSetId?: string | null;
    storagePath: string;
    altText: string;
    contentType: "ai_based" | "personal_photo";
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSlot(input.slotKey);
  assertScope(admin, input.scope);
  const symbolSetId = await assertTheme(admin.familyId, input.symbolSetId);
  if (!input.storagePath.startsWith(`${pathRoot(admin, input.scope)}/`)) {
    throw new Error("talk-path-invalid");
  }
  await replacePicture(admin, {
    ...input,
    symbolSetId,
    metadata: { source: "upload", content_type: input.contentType },
  });
  return listTalkSymbols(accessToken);
}

/**
 * Assign a picture that already exists for THIS place to another picture world
 * (or to "counts for every world"). Nothing is uploaded, nothing is generated:
 * the same stored object is filed a second time, so a curated standard can be
 * reused everywhere without costing anything.
 */
export async function assignTalkSymbol(
  accessToken: string,
  input: {
    slotKey: string;
    from: { scope: TalkSymbolScope; symbolSetId?: string | null };
    to: { scope: TalkSymbolScope; symbolSetId?: string | null };
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSlot(input.slotKey);
  assertScope(admin, input.to.scope);
  assertSandboxAllowed(admin.familyId, "talker-curation");
  const fromTheme = await assertTheme(admin.familyId, input.from.symbolSetId);
  const toTheme = await assertTheme(admin.familyId, input.to.symbolSetId);
  if (input.from.scope === input.to.scope && fromTheme === toTheme) {
    return listTalkSymbols(accessToken);
  }
  const db = supabaseAdmin as any;
  let query = db
    .from("talk_symbol_assets")
    .select("storage_path, alt_text, metadata")
    .eq("symbol_key", input.slotKey)
    .eq("is_deleted", false);
  query =
    input.from.scope === "family"
      ? query.eq("family_id", admin.familyId)
      : query.is("family_id", null);
  query = fromTheme ? query.eq("symbol_set_id", fromTheme) : query.is("symbol_set_id", null);
  const { data: source, error } = await query.maybeSingle();
  if (error) throw new Error("talk-symbols-read-failed");
  if (!source?.storage_path) throw new Error("talk-source-picture-missing");
  await replacePicture(admin, {
    slotKey: input.slotKey,
    scope: input.to.scope,
    symbolSetId: toTheme,
    storagePath: source.storage_path as string,
    altText: (source.alt_text as string) ?? "",
    metadata: { ...((source.metadata as Record<string, unknown>) ?? {}), source: "assigned" },
  });
  return listTalkSymbols(accessToken);
}

/** Remove one picture; the place falls back to the standard or the pictogram. */
export async function deleteTalkSymbol(
  accessToken: string,
  input: { slotKey: string; scope: TalkSymbolScope; symbolSetId?: string | null },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSlot(input.slotKey);
  assertScope(admin, input.scope);
  const symbolSetId = await assertTheme(admin.familyId, input.symbolSetId);
  const db = supabaseAdmin as any;
  let query = db
    .from("talk_symbol_assets")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("symbol_key", input.slotKey)
    .eq("is_deleted", false);
  query = input.scope === "family" ? query.eq("family_id", admin.familyId) : query.is("family_id", null);
  // Only the picture of THIS theme goes; the others stay untouched.
  query = symbolSetId ? query.eq("symbol_set_id", symbolSetId) : query.is("symbol_set_id", null);
  const { error } = await query;
  if (error) throw new Error("talk-symbol-delete-failed");
  return listTalkSymbols(accessToken);
}


/** Second door into the image workshop: same style prompt, same price. */
export async function generateTalkSymbol(
  accessToken: string,
  input: {
    slotKey: string;
    scope: TalkSymbolScope;
    /** Which theme this picture is made for; `null` = for every theme. */
    symbolSetId?: string | null;
    description: string;
    modelKey?: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  await generateTalkSymbolForAdmin(admin, input);
  return listTalkSymbols(accessToken);
}

/** Shared single-picture path for interactive and leased background jobs. */
export async function generateTalkSymbolForAdmin(admin: Admin, input: {
  slotKey: string; scope: TalkSymbolScope; symbolSetId?: string | null;
  description: string; modelKey?: string | null;
}) {
  const chosenModel = resolveImageModel(input.modelKey);
  assertSlot(input.slotKey);
  assertScope(admin, input.scope);
  const description = input.description.trim();
  if (description.length < 3) throw new Error("talk-description-required");

  /* The style comes from the theme the parent is curating — not from whatever
     theme happens to be switched on right now. Without a theme ("for every
     theme") the active one still gives the house style. */
  const { activeSetId, themes } = await loadTalkThemes(admin.familyId);
  const symbolSetId = input.symbolSetId ?? null;
  if (symbolSetId && !themes.some((theme) => theme.setId === symbolSetId)) {
    throw new Error("talk-theme-invalid");
  }
  const styleSetId = symbolSetId ?? activeSetId;
  const set = themes.find((theme) => theme.setId === styleSetId) ?? null;

  await assertFishAmount(admin.familyId, chosenModel.priceFish);

  assertSandboxAllowed(admin.familyId, "ai-spend");
  const finalPrompt = buildTalkImagePrompt({
    designPrompt: set?.designPrompt ?? "", description,
    designType: normalizeRenderStyle(set?.designType),
    hardConstraints: set?.hardConstraints ?? null,
  });


  const apiKey = process.env['LOVABLE_API_KEY'];
  if (!apiKey) throw new Error("ai-generation-not-configured");
  const result = await callAiImageModel(chosenModel.gatewayModel, finalPrompt, apiKey, chosenModel.requestFormat);
  if (!result.ok) {
    if (result.status === 429) throw new Error("ai-generation-rate-limited");
    if (result.status === 402) throw new Error("ai-generation-credits-required");
    throw new Error("ai-generation-failed");
  }
  const image = result.image;
  if (!image.bytes.byteLength || image.bytes.byteLength > MAX_AI_BYTES) {
    throw new Error("ai-image-size-invalid");
  }

  assertSandboxAllowed(admin.familyId, "storage-upload");
  const extension =
    image.mimeType === "image/jpeg" ? "jpg" : image.mimeType === "image/webp" ? "webp" : "png";
  const storagePath = `${pathRoot(admin, input.scope)}/${slotFolder(input.slotKey)}/ai-${randomUUID()}.${extension}`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(storagePath, image.bytes, { contentType: image.mimeType, upsert: false });
  if (uploadError) throw new Error("talk-ai-upload-failed");

  await replacePicture(admin, {
    slotKey: input.slotKey,
    scope: input.scope,
    symbolSetId,
    storagePath,
    altText: description,
    metadata: {
      source: "ai_generation",
      model: chosenModel.gatewayModel,
      final_prompt: finalPrompt,
      symbol_set_id: symbolSetId,
      prompt_builder: {
        design_prompt: set?.designPrompt ?? "",
        activity_prompt: description,
        final_prompt: finalPrompt,
      },
    },
  });

  await chargeFishAmount(admin.familyId, "symbol_generation", chosenModel.priceFish, { model: chosenModel.gatewayModel });

  return { storagePath };
}
