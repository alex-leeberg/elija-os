/**
 * Client-side wallet balance hook.
 *
 * Reads the current family's Fisch balance via the authenticated
 * `getWalletBalanceFn` RPC. Cached for 30s, refetched on window focus so
 * the persistent header badge updates after a dev-grant or an AI spend.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getWalletBalanceFn } from "@/server/wallet.functions";

export function useWalletBalance() {
  const getBalance = useServerFn(getWalletBalanceFn);
  return useQuery({
    queryKey: ["wallet", "balance"],
    queryFn: async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return { fishBalance: 0 };
      try {
        return await getBalance({ data: { accessToken } });
      } catch {
        return { fishBalance: 0 };
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}
