/**
 * useSignedInViewer — the real family member signed in on this device (never
 * the public demo identity), with name + profile photo for public pages.
 * Presentation only: public pages show "Abmelden" and the photo instead of
 * "Anmelden"; it never changes routing or data.
 */
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { deviceHasStoredSession } from "@/lib/demo/localSessionPresence";
import { isDemoViewerIdentity } from "@/lib/demo/sandboxPolicy";

export type SignedInViewer = { name: string; avatarUrl: string | null };

let cached: SignedInViewer | null | undefined;

async function resolveAvatar(ref: string | null): Promise<string | null> {
  if (!ref) return null;
  if (/^(https?:|data:)/i.test(ref) && !ref.includes("/avatars/")) return ref;
  const key = ref.includes("/avatars/") ? ref.split("/avatars/").pop()!.split("?")[0] : ref.replace(/^\/+/, "");
  const { data } = await supabase.storage.from("avatars").createSignedUrl(key, 3600);
  return data?.signedUrl ?? (/^https?:/i.test(ref) ? ref : null);
}

export function useSignedInViewer(): SignedInViewer | null {
  const [viewer, setViewer] = useState<SignedInViewer | null>(cached ?? null);
  useEffect(() => {
    if (cached !== undefined) { setViewer(cached); return; }
    if (!deviceHasStoredSession()) { cached = null; return; }
    let alive = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const user = data.session?.user;
        const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
        if (!user || isDemoViewerIdentity({ email: user.email ?? null, userMetadata: meta })) { cached = null; return; }
        const { data: profile } = await supabase.from("profiles").select("display_name, avatar_url").eq("id", user.id).maybeSingle();
        const ref = (profile?.avatar_url as string | null) ?? (String(meta.avatar_url ?? meta.picture ?? "") || null);
        const name = (profile?.display_name as string | null) ?? (meta.full_name as string | undefined) ?? user.email ?? "";
        cached = { name, avatarUrl: await resolveAvatar(ref).catch(() => null) };
        if (alive) setViewer(cached);
      } catch { cached = null; }
    })();
    return () => { alive = false; };
  }, []);
  return viewer;
}

export async function signOutFromPublicPage() {
  await supabase.auth.signOut();
  cached = null;
  document.documentElement.removeAttribute("data-elija-signed-in");
  window.location.assign("/");
}

export function viewerInitials(name: string) {
  return name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}
