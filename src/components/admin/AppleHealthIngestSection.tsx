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

import { LightDrawerCard, LightDrawerShell } from "@/components/ui/light-drawer";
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
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-500" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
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
            <InlineCopyButton value={label} ariaLabel={t("settings:appleHealth.copyHeaderName")} />
          ) : null}
        </div>
        <button
          type="button"
          onClick={doCopy}
          disabled={disabled}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 active:scale-95 transition disabled:opacity-40 disabled:pointer-events-none"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? t("settings:appleHealth.copied") : t("settings:appleHealth.copy")}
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
  const secretValue = secretLoading ? t("settings:appleHealth.secretLoading") : (ingestSecret ?? "—");

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 text-slate-800">
      <h4 className="text-base font-semibold text-foreground">
        {t("settings:appleHealth.apiCredentials")}
      </h4>
      <CopyField label={t("settings:appleHealth.url")} value={ingestUrl} />

      {!secretLoading && !secretConfigured ? (
        <div
          role="alert"
          className="flex gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-amber-900"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="text-sm font-bold">{t("settings:appleHealth.secretNotConfiguredTitle")}</p>
            <p className="mt-1 text-sm leading-relaxed">
              {t("settings:appleHealth.secretNotConfiguredBody")}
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
      <p className="text-sm text-muted-foreground -mt-3">{t("settings:appleHealth.secretHint")}</p>

      <CopyField
        label="x-family-token"
        value={token ?? "<rotate-to-generate>"}
        copyableLabel
        disabled={!token}
      />

      <CopyField label={t("settings:appleHealth.bodyTemplate")} value={samplePayload} multiline />
      <p className="text-sm text-muted-foreground -mt-2">{t("settings:appleHealth.supportedKeys")}</p>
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
      setMessage(t("settings:appleHealth.rotated"));
      setStatus("idle");
    } catch {
      setMessage(t("settings:appleHealth.rotateFailed"));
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
    t(`settings:appleHealth.primaryStep${n}` as const),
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
    <>
      <LightDrawerCard eyebrow={t("settings:appleHealth.whatTitle")}>
        <p className="text-lg leading-relaxed text-slate-800">{t("settings:appleHealth.whatBody")}</p>
        <p className="mt-3 text-base leading-relaxed text-slate-700">{t("settings:appleHealth.description")}</p>
      </LightDrawerCard>

      <LightDrawerCard eyebrow={t("settings:appleHealth.step1Title")}>
        <p className="text-base leading-relaxed text-slate-700">{t("settings:appleHealth.step1Body")}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-700">{t("settings:appleHealth.tokenLabel")}</p>
            {token ? (
              <code className="mt-1 block break-all rounded-md bg-slate-100 px-2 py-1 font-mono text-sm text-slate-900">
                {token}
              </code>
            ) : (
              <p className="mt-1 text-base text-slate-700">{t("settings:appleHealth.notConfigured")}</p>
            )}
            {setAt ? (
              <p className="mt-1 text-sm text-slate-600">
                {t("settings:appleHealth.lastRotated", { date: new Date(setAt).toLocaleString() })}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            onClick={rotateNow}
            disabled={!isAdmin || status === "saving" || status === "loading"}
            className="h-11 rounded-full px-5 text-base"
          >
            {token ? t("settings:appleHealth.rotate") : t("settings:appleHealth.generate")}
          </Button>
        </div>
        {message ? (
          <p className={`mt-3 text-sm ${status === "error" ? "text-destructive" : "text-slate-700"}`}>{message}</p>
        ) : null}
      </LightDrawerCard>

      <LightDrawerCard eyebrow={t("settings:appleHealth.step2Title")}>
        <p className="text-base leading-relaxed text-slate-700">{t("settings:appleHealth.step2Body")}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setHaeOpen(true)}
            className="focus-ring flex flex-col items-start gap-2 rounded-2xl border-2 border-emerald-500/40 bg-emerald-50 p-4 text-left transition hover:border-emerald-500/70 active:scale-[0.98]"
          >
            <span className="flex items-center gap-2">
              <Zap className="h-6 w-6 text-emerald-600" aria-hidden />
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
                {t("settings:appleHealth.primaryBadge")}
              </span>
            </span>
            <span className="text-lg font-bold text-slate-900">{t("settings:appleHealth.setupHaeButton")}</span>
            <span className="text-sm text-slate-700">{t("settings:appleHealth.primaryIntro")}</span>
          </button>
          <button
            type="button"
            onClick={() => setShortcutOpen(true)}
            className="focus-ring flex flex-col items-start gap-2 rounded-2xl border-2 border-sky-500/40 bg-sky-50 p-4 text-left transition hover:border-sky-500/70 active:scale-[0.98]"
          >
            <span className="flex items-center gap-2">
              <Smartphone className="h-6 w-6 text-sky-600" aria-hidden />
              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-sky-800">
                {t("settings:appleHealth.backupBadge")}
              </span>
            </span>
            <span className="text-lg font-bold text-slate-900">{t("settings:appleHealth.setupShortcutsButton")}</span>
            <span className="text-sm text-slate-700">{t("settings:appleHealth.backupIntro")}</span>
          </button>
        </div>
      </LightDrawerCard>

      <LightDrawerCard>
        <details>
          <summary className="focus-ring cursor-pointer text-lg font-semibold text-slate-900">
            {t("settings:appleHealth.techTitle")}
          </summary>
          <p className="mt-2 text-base text-slate-700">{t("settings:appleHealth.techBody")}</p>
          <div className="mt-4">
            <CredentialsBlock {...credentialsProps} />
          </div>
        </details>
      </LightDrawerCard>

      <div role="note" className="flex gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-900">
        <AlertTriangle className="h-6 w-6 shrink-0 text-amber-700" aria-hidden />
        <div>
          <p className="text-base font-bold">{t("settings:appleHealth.disclaimerTitle")}</p>
          <p className="mt-1 text-base leading-relaxed">{t("settings:appleHealth.disclaimer")}</p>
        </div>
      </div>

      <LightDrawerShell
        nested
        hue="green"
        icon={Zap}
        open={haeOpen}
        onOpenChange={setHaeOpen}
        title={t("settings:appleHealth.primaryTitle")}
        description={t("settings:appleHealth.primaryIntro")}
      >
        <LightDrawerCard>
          <ol className="space-y-3">
            {primarySteps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                  {i + 1}
                </span>
                <p className="text-base leading-relaxed text-slate-800">{s}</p>
              </li>
            ))}
          </ol>
        </LightDrawerCard>
        <CredentialsBlock {...credentialsProps} />
      </LightDrawerShell>

      <LightDrawerShell
        nested
        hue="blue"
        icon={Smartphone}
        open={shortcutOpen}
        onOpenChange={setShortcutOpen}
        title={t("settings:appleHealth.backupTitle")}
        description={t("settings:appleHealth.backupIntro")}
      >
        <LightDrawerCard eyebrow={t("settings:appleHealth.shortcutPushTitle")}>
          <p className="text-base leading-relaxed text-slate-800">{t("settings:appleHealth.shortcutPushSteps")}</p>
        </LightDrawerCard>
        <LightDrawerCard eyebrow={t("settings:appleHealth.shortcutHourlyTitle")}>
          <p className="text-base leading-relaxed text-slate-800">{t("settings:appleHealth.shortcutHourlySteps")}</p>
        </LightDrawerCard>
        <CredentialsBlock {...credentialsProps} />
      </LightDrawerShell>
    </>
  );
}
