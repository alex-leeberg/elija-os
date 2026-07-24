import { getDeviceActiveSymbols, getVerifiedAdminFamily } from "./plannerSync.server";

/**
 * Re-fetch the device's active symbol payload from the cloud and return it
 * to the caller, who is expected to write it through to IndexedDB and
 * broadcast a snapshot-updated event. Used by the "Resync symbols" escape
 * hatch in /admin/settings.
 */
export async function forceResyncDeviceSymbolsState(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const deviceSymbols = await getDeviceActiveSymbols(admin.familyId);
  return { ok: true as const, deviceSymbols };
}
