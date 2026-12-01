/**
 * aiPrompts.functions — founder boundary for the editable AI rules.
 *
 * Prompts steer what enters the knowledge graph, so every call here verifies the
 * founder before touching the table.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { PROMPT_KEYS } from "@elija-os/core/science/promptKeys";

const TokenSchema = z.object({ accessToken: z.string().min(1) });
const KeySchema = z.enum(PROMPT_KEYS);

async function assertFounder(accessToken: string) {
  const { getVerifiedAdminFamily } = await import("./plannerSync.server");
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("science-founder-required");
  return admin;
}

/** Every key with its active body — the rules drawer opens on this. */
export const listPromptsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.parse(data))
  .handler(async ({ data }) => {
    await assertFounder(data.accessToken);
    const { resolveAllPrompts } = await import("./aiPrompts.server");
    return resolveAllPrompts();
  });

/** History of one key, newest first. */
export const listPromptVersionsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ key: KeySchema }).parse(data))
  .handler(async ({ data }) => {
    await assertFounder(data.accessToken);
    const { listPromptVersions } = await import("./aiPrompts.server");
    return listPromptVersions(data.key);
  });

/** Append a new version and activate it. Never overwrites an existing one. */
export const savePromptVersionFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({
      key: KeySchema,
      body: z.string().min(40).max(12_000),
      notes: z.string().max(400).nullable().default(null),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const admin = await assertFounder(data.accessToken);
    const { savePromptVersion } = await import("./aiPrompts.server");
    return savePromptVersion({
      key: data.key,
      body: data.body,
      notes: data.notes,
      createdBy: admin.userId ?? null,
    });
  });

/** Roll back to an earlier version. */
export const activatePromptVersionFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({ key: KeySchema, versionId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data }) => {
    await assertFounder(data.accessToken);
    const { activatePromptVersion } = await import("./aiPrompts.server");
    await activatePromptVersion(data.key, data.versionId);
    return { ok: true };
  });

/** Back to the shipped default wording. */
export const resetPromptFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ key: KeySchema }).parse(data))
  .handler(async ({ data }) => {
    await assertFounder(data.accessToken);
    const { resetPrompt } = await import("./aiPrompts.server");
    await resetPrompt(data.key);
    return { ok: true };
  });

/**
 * The active rubric for one curation queue, composed server-side so the
 * clipboard payload carries exactly the wording the founder sees and edits.
 */
export const fetchCurationRubricFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({ entity: z.enum(["claim", "term_link", "term"]) }).parse(data),
  )
  .handler(async ({ data }) => {
    await assertFounder(data.accessToken);
    const { resolveCurationRubric } = await import("./aiPrompts.server");
    const parts = await resolveCurationRubric(data.entity);
    return {
      instructions: `${parts.rubric} ${parts.guardrails} ${parts.contract}`,
      version: parts.version,
    };
  });
