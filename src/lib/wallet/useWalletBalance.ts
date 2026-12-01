/**
 * Client-side wallet balance hook.
 *
 * Reads the current family's Fisch balance via the authenticated
 * `getWalletBalanceFn` RPC. Cached for 30s, refetched on window focus so
 * the persistent header badge updates after a dev-grant or an AI spend.
 *
 * Demo surfaces (public sandbox AND the founder previewing it) always show the
 * SAME flat demo balance (`resolveDemoWalletDisplay`), so the founder preview
 * and the public sandbox can never disagree. Purely presentational — spending
 * is still authorised server-side against the real wallet row.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useDemoSurface } from "@/lib/demo/demoMode";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getWalletBalanceFn, type WalletBalancePayload } from "@/server/wallet.functions";
import {
  DEMO_FISH_BALANCE,
  resolveDemoWalletDisplay,
} from "@elija-os/core/demo/demoWalletDisplay";

export { DEMO_FISH_BALANCE };

const EMPTY_WALLET: WalletBalancePayload = {
  fishBalance: 0,
  monthlyFish: 0,
  extraFish: 0,
  accessPlan: null,
  monthlyAllowance: 0,
  lastRefillAt: null,
  nextRefillAt: null,
  founderMonthly: false,
};

export function useWalletBalance() {
  const getBalance = useServerFn(getWalletBalanceFn);
  const { demoChrome } = useDemoSurface();
  const query = useQuery({
    queryKey: ["wallet", "balance"],
    queryFn: async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return EMPTY_WALLET;
      try {
        return await getBalance({ data: { accessToken } });
      } catch {
        return EMPTY_WALLET;
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  if (!demoChrome) return query;
  const fishBalance = resolveDemoWalletDisplay({
    demoChrome,
    fishBalance: query.data?.fishBalance ?? 0,
  });
  return { ...query, data: { ...(query.data ?? EMPTY_WALLET), fishBalance } } as typeof query;
}
