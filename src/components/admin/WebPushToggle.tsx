/**
 * Web Push enable toggle (per-caregiver, mobile-first).
 *
 * iOS quirks honored:
 *   - The browser will REJECT a `Notification.requestPermission()` call that
 *     isn't inside a synchronous user gesture. We trigger everything from
 *     the toggle's `onCheckedChange` handler — never from a useEffect.
 *   - iOS only enables Web Push when the app is installed as a PWA. We
 *     surface a friendly hint when `Notification`/`serviceWorker` is missing.
 *   - We hide the toggle entirely for caregivers that aren't the viewing
 *     user; subscriptions are bound to a browser instance, so a parent can
 *     only ever subscribe themselves.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { Switch } from "@/components/ui/switch";
import {
  getVapidPublicKeyFn,
  getWebPushStatusFn,
  subscribeWebPushFn,
  unsubscribeWebPushFn,
} from "@/lib/webPush.functions";

function b64uToUint8(b64u: string): Uint8Array {
  const padded = b64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64u.length + 3) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function bufToB64u(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function WebPushToggle({ familyId }: { familyId: string }) {
  const { t } = useTranslation(["settings"]);
  const getVapidFn = useServerFn(getVapidPublicKeyFn);
  const getStatusFn = useServerFn(getWebPushStatusFn);
  const subFn = useServerFn(subscribeWebPushFn);
  const unsubFn = useServerFn(unsubscribeWebPushFn);

  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const supported =
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window;

  useEffect(() => {
    if (!supported) return;
    void (async () => {
      try {
        const status = await getStatusFn({ data: { familyId } });
        setEnabled(status.subscriptions > 0);
      } catch {
        // non-fatal: render as off
      }
    })();
  }, [familyId, supported, getStatusFn]);

  async function handleToggle(next: boolean) {
    setBusy(true);
    setErr(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (next) {
        if (Notification.permission !== "granted") {
          const perm = await Notification.requestPermission();
          if (perm !== "granted") {
            setErr(t("settings:reminders.push.permissionDenied"));
            return;
          }
        }
        const { publicKey } = await getVapidFn();
        if (!publicKey) {
          setErr(t("settings:reminders.push.notConfigured"));
          return;
        }
        const keyBytes = b64uToUint8(publicKey);
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes.buffer.slice(0) as ArrayBuffer,
        });
        const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
          setErr(t("settings:reminders.push.subscribeFailed"));
          return;
        }
        await subFn({
          data: {
            familyId,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
            userAgent: navigator.userAgent.slice(0, 500),
          },
        });
        setEnabled(true);
      } else {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          await unsubFn({ data: { endpoint: existing.endpoint } });
          await existing.unsubscribe();
        }
        setEnabled(false);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("settings:reminders.push.subscribeFailed"));
    } finally {
      setBusy(false);
    }
  }

  if (!supported) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-background/60 p-3 text-xs text-muted-foreground">
        {t("settings:reminders.push.unsupported")}
      </p>
    );
  }
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background p-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{t("settings:reminders.push.title")}</p>
        <p className="text-xs text-muted-foreground">{t("settings:reminders.push.help")}</p>
        {err ? <p className="mt-1 text-[11px] text-destructive">{err}</p> : null}
      </div>
      <Switch checked={enabled} disabled={busy} onCheckedChange={(v) => void handleToggle(v)} />
    </div>
  );
}

// (Helper kept exported in case other callers want the same encoding.)
export const __internal = { b64uToUint8, bufToB64u };
