/**
 * Phase 9.6 — Apple Health ingest section.
 * Mobile-first refactor: drawer-based setup guides, high-contrast disclaimer,
 * 1-click copy for all credentials + inline copy for header names + real
 * ingest secret reveal (admin-gated).
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Check, Copy, Smartphone, Zap } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import {
  getAppleHealthIngestStatus,
  revealAppleHealthIngestSecret,
  rotateAppleHealthIngestToken,
} from "@/server/appleHealthIngest.functions";

type Props = { getAccessToken: () => Promise<string>; isAdmin: boolean };

function InlineCopyButton({ value, ariaLabel }: { value: string; ariaLabel: string }) {
  const [copied, setCopied] = useState(false);
  async function doCopy(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }
  return (
    <button
      type="button"
      onClick={doCopy}
      aria-label={ariaLabel}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground active:scale-90 transition"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function CopyField({
  label,
  value,
  multiline = false,
  copyableLabel = false,
  disabled = false,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  copyableLabel?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation(["settings"]);
  const [copied, setCopied] = useState(false);

  async function doCopy() {
    if (disabled) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <p className="text-sm font-semibold text-foreground break-all">{label}</p>
          {copyableLabel ? (
            <InlineCopyButton value={label} ariaLabel={t("settings:apple.copyHeaderName")} />
          ) : null}
        </div>
        <button
          type="button"
          onClick={doCopy}
          disabled={disabled}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 active:scale-95 transition disabled:opacity-40 disabled:pointer-events-none"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? t("settings:apple.copied") : t("settings:apple.copy")}
        </button>
      </div>
      {multiline ? (
        <pre className="rounded-xl bg-muted p-3 font-mono text-sm whitespace-pre-wrap break-all text-foreground">
          {value}
        </pre>
      ) : (
        <code className="block rounded-xl bg-muted px-3 py-2.5 font-mono text-sm break-all text-foreground">
          {value}
        </code>
      )}
    </div>
  );
}

function CredentialsBlock({
  ingestUrl,
  token,
  samplePayload,
  ingestSecret,
  secretConfigured,
  secretLoading,
}: {
  ingestUrl: string;
  token: string | null;
  samplePayload: string;
  ingestSecret: string | null;
  secretConfigured: boolean;
  secretLoading: boolean;
}) {
  const { t } = useTranslation(["settings"]);
  const secretValue = secretLoading
    ? t("settings:apple.secretLoading")
    : ingestSecret ?? "—";

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-background p-4">
      <h4 className="text-base font-semibold text-foreground">
        {t("settings:apple.apiCredentials")}
      </h4>
      <CopyField label={t("settings:apple.url")} value={ingestUrl} />

      {!secretLoading && !secretConfigured ? (
        <div
          role="alert"
          className="flex gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-400/60 dark:bg-amber-950/60 dark:text-amber-100"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
          <div>
            <p className="text-sm font-bold">{t("settings:apple.secretNotConfiguredTitle")}</p>
            <p className="mt-1 text-sm leading-relaxed">
              {t("settings:apple.secretNotConfiguredBody")}
            </p>
          </div>
        </div>
      ) : null}

      <CopyField
        label="x-apple-health-secret"
        value={secretValue}
        copyableLabel
        disabled={!ingestSecret}
      />
      <p className="text-sm text-muted-foreground -mt-3">{t("settings:apple.secretHint")}</p>

      <CopyField
        label="x-family-token"
        value={token ?? "<rotate-to-generate>"}
        copyableLabel
        disabled={!token}
      />

      <CopyField label={t("settings:apple.bodyTemplate")} value={samplePayload} multiline />
      <p className="text-sm text-muted-foreground -mt-2">{t("settings:apple.supportedKeys")}</p>
    </div>
  );
}

export function AppleHealthIngestSection({ getAccessToken, isAdmin }: Props) {
  const { t } = useTranslation(["settings"]);
  const loadStatus = useServerFn(getAppleHealthIngestStatus);
  const revealSecret = useServerFn(revealAppleHealthIngestSecret);
  const rotate = useServerFn(rotateAppleHealthIngestToken);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");
  const [familyId, setFamilyId] = useState<string>("");
  const [token, setToken] = useState<string | null>(null);
  const [setAt, setSetAt] = useState<string | null>(null);
  const [ingestSecret, setIngestSecret] = useState<string | null>(null);
  const [secretConfigured, setSecretConfigured] = useState(false);
  const [secretLoading, setSecretLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [haeOpen, setHaeOpen] = useState(false);
  const [shortcutOpen, setShortcutOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const tk = await getAccessToken();
        const [r, s] = await Promise.all([
          loadStatus({ data: { accessToken: tk } }),
          revealSecret({ data: { accessToken: tk } }).catch(() => ({
            secret: null,
            configured: false,
          })),
        ]);
        if (!alive) return;
        setFamilyId(r.familyId);
        setToken(r.token);
        setSetAt(r.setAt);
        setIngestSecret(s.secret);
        setSecretConfigured(s.configured);
        setSecretLoading(false);
        setStatus("idle");
      } catch {
        if (alive) {
          setSecretLoading(false);
          setStatus("error");
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [getAccessToken, loadStatus, revealSecret]);

  async function rotateNow() {
    setStatus("saving");
    setMessage("");
    try {
      const tk = await getAccessToken();
      const r = await rotate({ data: { accessToken: tk } });
      setToken(r.token);
      setSetAt(r.setAt);
      setMessage(t("settings:apple.rotated"));
      setStatus("idle");
    } catch {
      setMessage(t("settings:apple.rotateFailed"));
      setStatus("error");
    }
  }

  const ingestUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/public/ingest/apple-health`
      : "/api/public/ingest/apple-health";

  const samplePayload = JSON.stringify(
    {
      familyId: familyId || "<family-id>",
      samples: [
        { key: "heart_rate", value: 88, observedAt: "2026-05-04T08:00:00Z", unit: "bpm" },
        { key: "sleep_score", value: 72, observedAt: "2026-05-04T07:00:00Z" },
      ],
    },
    null,
    2,
  );

  const primarySteps = [1, 2, 3, 4, 5, 6, 7].map((n) =>
    t(`settings:apple.primaryStep${n}` as const),
  );

  const credentialsProps = {
    ingestUrl,
    token,
    samplePayload,
    ingestSecret,
    secretConfigured,
    secretLoading,
  };

  return (
    <div className="rounded-3xl border border-border bg-card p-6 text-card-foreground">
      <h3 className="text-2xl font-semibold tracking-normal">{t("settings:apple.title")}</h3>
      <p className="mt-2 max-w-2xl text-base text-muted-foreground">
        {t("settings:apple.description")}
      </p>

      <div
        role="alert"
        className="mt-5 flex gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-400/60 dark:bg-amber-950/60 dark:text-amber-100"
      >
        <AlertTriangle className="h-6 w-6 shrink-0 text-amber-700 dark:text-amber-300" />
        <div>
          <p className="text-base font-bold">{t("settings:apple.disclaimerTitle")}</p>
          <p className="mt-1 text-base leading-relaxed">{t("settings:apple.disclaimer")}</p>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">
              {t("settings:apple.tokenLabel")}
            </p>
            {token ? (
              <code className="mt-1 block break-all rounded-md bg-muted px-2 py-1 font-mono text-sm">
                {token}
              </code>
            ) : (
              <p className="mt-1 text-base text-muted-foreground">
                {t("settings:apple.notConfigured")}
              </p>
            )}
            {setAt ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("settings:apple.lastRotated", { date: new Date(setAt).toLocaleString() })}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            onClick={rotateNow}
            disabled={!isAdmin || status === "saving" || status === "loading"}
            className="h-11 rounded-full px-5 text-base"
          >
            {token ? t("settings:apple.rotate") : t("settings:apple.generate")}
          </Button>
        </div>
        {message ? (
          <p className={`mt-3 text-sm ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
            {message}
          </p>
        ) : null}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setHaeOpen(true)}
          className="group flex flex-col items-start gap-2 rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 p-5 text-left transition hover:border-emerald-500/70 hover:bg-emerald-500/15 active:scale-[0.98]"
        >
          <div className="flex items-center gap-2">
            <Zap className="h-6 w-6 text-emerald-500" />
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Primary
            </span>
          </div>
          <p className="text-lg font-bold text-foreground">
            {t("settings:apple.setupHaeButton")}
          </p>
          <p className="text-sm text-muted-foreground">{t("settings:apple.primaryIntro")}</p>
        </button>

        <button
          type="button"
          onClick={() => setShortcutOpen(true)}
          className="group flex flex-col items-start gap-2 rounded-2xl border-2 border-sky-500/40 bg-sky-500/10 p-5 text-left transition hover:border-sky-500/70 hover:bg-sky-500/15 active:scale-[0.98]"
        >
          <div className="flex items-center gap-2">
            <Smartphone className="h-6 w-6 text-sky-500" />
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Backup
            </span>
          </div>
          <p className="text-lg font-bold text-foreground">
            {t("settings:apple.setupShortcutsButton")}
          </p>
          <p className="text-sm text-muted-foreground">{t("settings:apple.backupIntro")}</p>
        </button>
      </div>

      <div className="mt-6">
        <CredentialsBlock {...credentialsProps} />
      </div>

      <Drawer open={haeOpen} onOpenChange={setHaeOpen}>
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="text-xl">{t("settings:apple.primaryTitle")}</DrawerTitle>
            <DrawerDescription className="text-base">
              {t("settings:apple.primaryIntro")}
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-6 overflow-y-auto px-4 pb-8 sm:px-6">
            <ol className="space-y-3">
              {primarySteps.map((s, i) => (
                <li key={i} className="flex gap-3 rounded-xl border border-border bg-card p-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  <p className="text-base leading-relaxed text-foreground">{s}</p>
                </li>
              ))}
            </ol>
            <CredentialsBlock {...credentialsProps} />
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={shortcutOpen} onOpenChange={setShortcutOpen}>
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="text-xl">{t("settings:apple.backupTitle")}</DrawerTitle>
            <DrawerDescription className="text-base">
              {t("settings:apple.backupIntro")}
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-6 overflow-y-auto px-4 pb-8 sm:px-6">
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-base font-bold text-foreground">
                  {t("settings:apple.shortcutPushTitle")}
                </p>
                <p className="mt-2 text-base leading-relaxed text-muted-foreground">
                  {t("settings:apple.shortcutPushSteps")}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-base font-bold text-foreground">
                  {t("settings:apple.shortcutHourlyTitle")}
                </p>
                <p className="mt-2 text-base leading-relaxed text-muted-foreground">
                  {t("settings:apple.shortcutHourlySteps")}
                </p>
              </div>
            </div>
            <CredentialsBlock {...credentialsProps} />
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
