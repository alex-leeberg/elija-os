/**
 * Bear persona hook.
 *
 * Returns the family-configured bear name + emoji, with localized
 * defaults from `common.hibernation.defaultBearName`. Cached for 5 min
 * — persona changes are rare, and the badge shouldn't refetch on every
 * navigation.
 *
 * The persona is stored under `family_settings.metadata.bear_name`
 * today; if the field is empty, the localized "Der Bär" / "The Bear"
 * default is used so every surface always has a name to render.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getBearPersonaFn } from "@/server/wallet.functions";

export type BearPersona = {
  /** Never empty — falls back to the localized default. */
  name: string;
  /** Never empty — defaults to 🐻. */
  emoji: string;
  /** True when the user has not customized either field yet. */
  isDefault: boolean;
};

export function useBearPersona(): BearPersona {
  const { t } = useTranslation(["common"]);
  const getPersona = useServerFn(getBearPersonaFn);
  const { data } = useQuery({
    queryKey: ["bear", "persona"],
    queryFn: async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return { name: null, emoji: null };
      try {
        return await getPersona({ data: { accessToken } });
      } catch {
        return { name: null, emoji: null };
      }
    },
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const defaultName = t("common:hibernation.defaultBearName");
  const name = data?.name?.trim() || defaultName;
  const emoji = data?.emoji?.trim() || "🐻";
  return {
    name,
    emoji,
    isDefault: !data?.name && !data?.emoji,
  };
}
