/**
 * thisDevicePushEndpoint — the push endpoint of the browser we are running in.
 *
 * Used to keep a device from notifying itself: the child's tablet triggers the
 * message, so it must be excluded from the parent fan-out. Returns `null`
 * whenever there is no subscription (no service worker, permission denied,
 * SSR) — the server then simply notifies everyone.
 */
export async function thisDevicePushEndpoint(): Promise<string | null> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    return sub?.endpoint ?? null;
  } catch {
    return null;
  }
}
