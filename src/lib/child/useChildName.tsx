/**
 * Makes the current tenant's child name available to EVERY translated string
 * without touching a single call site: the resolved name is pushed into
 * i18next's `interpolation.defaultVariables`, so any key containing
 * `{{childName}}` / `{{childNamePossessive}}` renders correctly.
 *
 * The brand name "Elija OS" is a literal in the resource files and is never
 * routed through here.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { childFirstName, childNamePossessive, resolveChildName } from "@elija-os/core/tenant/childName";
import { supabase } from "@/integrations/supabase/client";
import i18n from "@/i18n";
import { getChildProfileFn } from "@/server/childProfile.functions";

export function applyChildNameVars(displayName: string | null | undefined, language: string) {
  const childName = childFirstName(displayName);
  const interpolation = i18n.options.interpolation ?? {};
  interpolation.defaultVariables = {
    ...(interpolation.defaultVariables ?? {}),
    childName,
    childFullName: resolveChildName(displayName),
    childNamePossessive: childNamePossessive(displayName, language),
  };
  i18n.options.interpolation = interpolation;
}

/** Loads the active child profile once per session (long staleTime). */
export function useChildName(): { childName: string; childNamePossessive: string } {
  const { i18n: instance } = useTranslation();
  const load = useServerFn(getChildProfileFn);

  const { data } = useQuery({
    queryKey: ["child-profile-name"],
    staleTime: 10 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      const accessToken = session.session?.access_token;
      if (!accessToken) return null;
      const profile = await load({ data: { accessToken } });
      return profile?.displayName ?? null;
    },
  });

  const language = instance.resolvedLanguage ?? "de";
  return {
    childName: childFirstName(data),
    childNamePossessive: childNamePossessive(data, language),
  };
}

/**
 * Mount once near the app root. Keeps i18next's default variables in sync with
 * both the loaded profile and the live language choice.
 */
export function ChildNameBridge({ children }: { children: React.ReactNode }) {
  const { childName } = useChildName();
  const { i18n: instance } = useTranslation();
  const language = instance.resolvedLanguage ?? "de";

  useEffect(() => {
    applyChildNameVars(childName, language);
    // Re-render already-mounted strings with the fresh variables.
    instance.emit("languageChanged", instance.language);
  }, [childName, language, instance]);

  return <>{children}</>;
}
