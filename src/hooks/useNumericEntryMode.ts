import { useCallback, useEffect, useState } from "react";

import {
  numericEntryPrefKey,
  parseNumericEntryMode,
  type NumericEntryMode,
  type NumericEntryVariant,
} from "@elija-os/core/ui/numericEntryPref";

/**
 * Mobile numeric-entry preference (wheel vs typed keypad), remembered per
 * variant in localStorage. Always starts on the wheel so SSR and the first
 * paint agree; the stored choice is applied after hydration.
 */
export function useNumericEntryMode(
  variant: NumericEntryVariant,
): [NumericEntryMode, (next: NumericEntryMode) => void] {
  const [mode, setMode] = useState<NumericEntryMode>("wheel");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setMode(parseNumericEntryMode(window.localStorage.getItem(numericEntryPrefKey(variant))));
    } catch {
      setMode("wheel");
    }
  }, [variant]);

  const update = useCallback(
    (next: NumericEntryMode) => {
      setMode(next);
      try {
        window.localStorage.setItem(numericEntryPrefKey(variant), next);
      } catch {
        /* private mode / storage disabled — keep the in-memory choice */
      }
    },
    [variant],
  );

  return [mode, update];
}
