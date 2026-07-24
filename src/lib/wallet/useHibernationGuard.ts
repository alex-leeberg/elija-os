/**
 * `useHibernationGuard` — the client contract half of the 402
 * hibernation flow.
 *
 * Wraps a server-function invoker with:
 *   - detection of the `HIBERNATION` payload (via
 *     `@elija-os/core/wallet/hibernationError`)
 *   - a boolean `isHibernating` state consumers render as
 *     `<HibernationNotice/>` instead of a red toast
 *   - a `wake()` opener that pops the shared `WalletTopUpDrawer`
 *
 * Non-hibernation errors are re-thrown so existing catch/toast paths
 * keep working. The guard also refreshes the wallet balance query
 * after the drawer closes, so the badge and the notice re-check as
 * soon as a fish is inserted.
 */
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { parseHibernationError } from "@elija-os/core/wallet/hibernationError";

import { useHibernationDrawer } from "@/components/wallet/HibernationDrawerProvider";

export type HibernationGuardState = {
  isHibernating: boolean;
  bearName: string | null;
  reason: "empty-wallet" | "over-budget" | null;
};

export function useHibernationGuard() {
  const [state, setState] = useState<HibernationGuardState>({
    isHibernating: false,
    bearName: null,
    reason: null,
  });
  const { open } = useHibernationDrawer();
  const queryClient = useQueryClient();

  const clear = useCallback(() => {
    setState({ isHibernating: false, bearName: null, reason: null });
  }, []);

  /**
   * Wrap a server-fn call. If it throws the hibernation payload, the
   * guard flips `isHibernating` and returns `null` instead of
   * re-throwing (so existing `catch { toast.error(...) }` blocks do
   * NOT fire on Winterschlaf). Any other error is re-thrown.
   */
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      const result = await fn();
      clear();
      return result;
    } catch (err) {
      const parsed = parseHibernationError(err);
      if (parsed) {
        setState({
          isHibernating: true,
          bearName: parsed.bearName ?? null,
          reason: parsed.reason ?? "empty-wallet",
        });
        return null;
      }
      throw err;
    }
  }, [clear]);

  const wake = useCallback(() => {
    open(() => {
      // After the drawer closes, invalidate the balance so a fresh
      // top-up unlocks any surface that is still showing the notice.
      queryClient.invalidateQueries({ queryKey: ["wallet", "balance"] });
      clear();
    });
  }, [open, queryClient, clear]);

  return { ...state, run, wake, clear };
}
