/**
 * useScienceImageStyle — the founder's chosen art direction.
 *
 * Themes live in the database (`science_image_themes`) so the PO can create,
 * edit and archive them without a deploy. Only the *selected slug* is stored
 * locally, so a reload — and every following card — keeps the same look.
 *
 * Hydration-safe: the stored slug is read inside `useEffect`, never in a
 * `useState` initializer.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { listScienceThemesFn } from "@/server/science.functions";
import type { ScienceThemePayload } from "@/server/science.server";
import { pickTheme } from "@elija-os/core/science/imageThemes";

export const SCIENCE_STYLE_STORAGE_KEY = "elija_science_style_id";

export function useScienceImageStyle(options?: { isFounder?: boolean; includeArchived?: boolean }) {
  const isFounder = options?.isFounder === true;
  const includeArchived = options?.includeArchived === true && isFounder;
  const listThemes = useServerFn(listScienceThemesFn);
  const [themeId, setThemeId] = useState<string>("");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SCIENCE_STYLE_STORAGE_KEY);
      if (stored) setThemeId(stored);
    } catch {
      /* private mode / storage disabled — keep the default */
    }
  }, []);

  const themesQuery = useQuery({
    queryKey: ["science-themes", isFounder, includeArchived],
    queryFn: async () => {
      const accessToken = isFounder ? await getFreshAccessToken().catch(() => null) : null;
      return listThemes({ data: { accessToken, includeArchived } });
    },
    staleTime: 60_000,
  });

  const themes: ScienceThemePayload[] = themesQuery.data ?? [];
  const selectable = useMemo(() => themes.filter((theme) => !theme.isArchived), [themes]);
  const theme = useMemo(() => pickTheme(selectable, themeId), [selectable, themeId]);

  const selectTheme = useCallback((next: string) => {
    setThemeId(next);
    try {
      window.localStorage.setItem(SCIENCE_STYLE_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  return {
    themes,
    selectableThemes: selectable,
    themeId: theme.id,
    theme,
    selectTheme,
    isLoading: themesQuery.isLoading,
    refetchThemes: themesQuery.refetch,
  };
}
