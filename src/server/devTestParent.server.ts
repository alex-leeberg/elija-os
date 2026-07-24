/**
 * Server-only helpers for provisioning the dev test parent.
 *
 * Triple-gated: this file is `.server.ts` (import-protection blocks it from
 * client bundles), the caller (server route) re-checks the host, and the
 * data lives in `dev_test_credentials` with deny-all RLS.
 */
import { randomBytes } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEV_TEST_FAMILY_ID } from "@/lib/devSandbox/devSandboxConstants";

export type DevParentCredentials = {
  email: string;
  password: string;
  userId: string;
  familyId: string;
};

function generateEmail(): string {
  return `dev-parent+${randomBytes(4).toString("hex")}@elija.test`;
}

function generatePassword(): string {
  // 32 chars, base64url-safe.
  return randomBytes(24).toString("base64").replace(/[+/=]/g, "x");
}

/**
 * Idempotent. Returns existing creds if already seeded; otherwise creates
 * the auth user, profile, role, and credentials row.
 */
export async function ensureDevTestParent(): Promise<DevParentCredentials> {
  const admin = supabaseAdmin as any;

  // 1. Already seeded?
  const { data: existing } = await admin
    .from("dev_test_credentials")
    .select("email, password, user_id, family_id")
    .eq("family_id", DEV_TEST_FAMILY_ID)
    .limit(1)
    .maybeSingle();

  if (existing?.email && existing?.password && existing?.user_id) {
    return {
      email: existing.email,
      password: existing.password,
      userId: existing.user_id,
      familyId: existing.family_id,
    };
  }

  // 2. Create the auth user with a fresh random password.
  const email = generateEmail();
  const password = generatePassword();

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { dev_test_user: true, display_name: "Dev Test Parent" },
  });
  if (createErr || !created?.user) {
    throw new Error(`dev-seed-create-user-failed: ${createErr?.message ?? "unknown"}`);
  }
  const userId = created.user.id;

  // 3. Profile in the dev family.
  await admin.from("profiles").upsert(
    {
      id: userId,
      family_id: DEV_TEST_FAMILY_ID,
      display_name: "Dev Test Parent",
      created_by: userId,
      updated_by: userId,
    },
    { onConflict: "id" },
  );

  // 3b. Stamp families.created_by so deriveSuperAdmin() recognises the
  //     dev-bypass session as super-admin. Idempotent — only fills nulls.
  await admin
    .from("families")
    .update({ created_by: userId, updated_by: userId })
    .eq("id", DEV_TEST_FAMILY_ID)
    .is("created_by", null);

  // 4. Admin role.
  await admin
    .from("user_roles")
    .upsert(
      {
        user_id: userId,
        family_id: DEV_TEST_FAMILY_ID,
        role: "admin",
        created_by: userId,
        updated_by: userId,
      },
      { onConflict: "user_id,family_id,role" },
    );

  // 5. family_invites row so verifyAdminAccessState's allowlist gate passes.
  await admin
    .from("family_invites")
    .insert({
      family_id: DEV_TEST_FAMILY_ID,
      email,
      role: "admin",
      invited_by: userId,
      accepted_by: userId,
      accepted_at: new Date().toISOString(),
      created_by: userId,
      updated_by: userId,
    });

  // 6. Persist creds.
  await admin
    .from("dev_test_credentials")
    .upsert(
      {
        email,
        password,
        user_id: userId,
        family_id: DEV_TEST_FAMILY_ID,
      },
      { onConflict: "email" },
    );

  return { email, password, userId, familyId: DEV_TEST_FAMILY_ID };
}
