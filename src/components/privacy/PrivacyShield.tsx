/**
 * Privacy shield UI: live band (Brainboard), panel (settings + drawer) and
 * a one-line summary for the hibernation drawer. One guard, two jobs.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type React from "react";
import { ChevronRight, ShieldCheck, X } from "lucide-react";

import { GlassPanel } from "@/components/ui/glass-panel";
import { AsyncButton } from "@/components/ui/async-button";
import { SmartInput } from "@/components/ui/smart-input";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { addShieldTermFn, approveScanForAiFn, getShieldStatusFn, removeShieldTermFn } from "@/server/privacyShield.functions";

const KEY = ["privacy-shield"];

async function token() {
  const t = await getFreshAccessToken();
  if (!t) throw new Error("auth-required");
  return t;
}

export function useShieldStatus() {
  const get = useServerFn(getShieldStatusFn);
  return useQuery({
    queryKey: KEY,
    staleTime: 60_000,
    queryFn: async () => get({ data: { accessToken: await token() } }),
  });
}

export function PrivacyShieldSummary() {
  const { t } = useTranslation(["brainboard"]);
  const q = useShieldStatus();
  const c = q.data?.today;
  return (
    <p className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800">
      <ShieldCheck className="h-4 w-4" aria-hidden />
      {t("brainboard:shield.summary", { count: (c?.names ?? 0) + (c?.contacts ?? 0) })}
    </p>
  );
}

export function PrivacyShieldBand() {
  const { t } = useTranslation(["brainboard"]);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glass-ink-raised ink-tokens flex min-h-11 w-full items-center gap-2.5 rounded-full px-3 py-1.5 text-left transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/20">
          <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 truncate text-base font-semibold text-foreground">{t("brainboard:shield.title")}</span>
        <span className="hidden shrink-0 text-sm text-muted-foreground sm:inline">{t("brainboard:shield.bandHint")}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent surface="ink" className="max-h-[90vh]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="text-foreground">{t("brainboard:shield.title")}</DrawerTitle>
            <DrawerDescription className="text-muted-foreground">{t("brainboard:shield.description")}</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pb-6">
            <PrivacyShieldPanel ink />
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function Box({ ink, tone, className, children }: { ink?: boolean; tone?: "green" | "amber"; className?: string; children: React.ReactNode }) {
  if (ink) return <section className={`glass-ink-raised rounded-[24px] ${className ?? ""}`}>{children}</section>;
  return <GlassPanel tone={tone} className={className}>{children}</GlassPanel>;
}

export function PrivacyShieldPanel({ ink = false }: { ink?: boolean } = {}) {
  const { t } = useTranslation(["brainboard"]);
  const qc = useQueryClient();
  const q = useShieldStatus();
  const add = useServerFn(addShieldTermFn);
  const remove = useServerFn(removeShieldTermFn);
  const approve = useServerFn(approveScanForAiFn);
  const [term, setTerm] = useState("");
  const d = q.data;
  const strong = ink ? "text-foreground" : "text-slate-900";
  const soft = ink ? "text-muted-foreground" : "text-slate-700";
  const accent = ink ? "text-emerald-300" : "text-emerald-700";
  const chip = ink ? "bg-muted" : "bg-slate-100";
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const stats: [string, number][] = [
    ["names", d?.month.names ?? 0],
    ["contacts", d?.month.contacts ?? 0],
    ["documents", d?.month.documents ?? 0],
    ["blocked", d?.month.blocked ?? 0],
  ];
  return (
    <div className="grid gap-4">
      <Box ink={ink} tone="green" className="p-4">
        <p className={`flex items-center gap-2 text-base font-semibold ${strong}`}>
          <ShieldCheck className={`h-5 w-5 ${accent}`} aria-hidden />
          {t("brainboard:shield.alwaysOn")}
        </p>
        <p className={`mt-1 text-base leading-relaxed ${soft}`}>{t("brainboard:shield.how", { ph: "{{child}}", interpolation: { escapeValue: false } })}</p>
        {d?.lastRequestAt ? (
          <p className={`mt-2 text-sm ${soft}`}>
            {t("brainboard:shield.lastRequest", { at: new Date(d.lastRequestAt).toLocaleString() })}
          </p>
        ) : null}
      </Box>

      <Box ink={ink} className="p-4">
        <p className={`text-xs font-semibold uppercase tracking-wider ${soft}`}>{t("brainboard:shield.monthTitle")}</p>
        <dl className="mt-2 grid grid-cols-2 gap-3">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt className={`text-sm ${soft}`}>{t(`brainboard:shield.stat.${k}`)}</dt>
              <dd className={`text-2xl font-bold tabular-nums ${strong}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </Box>

      <Box ink={ink} className="p-4">
        <p className={`text-base font-semibold ${strong}`}>{t("brainboard:shield.termsTitle")}</p>
        <p className={`mt-1 text-sm ${soft}`}>{t("brainboard:shield.termsHelp")}</p>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => e.preventDefault()}
        >
          <SmartInput
            value={term}
            onChange={(v) => setTerm(v)}
            placeholder={t("brainboard:shield.termPlaceholder")}
            aria-label={t("brainboard:shield.termPlaceholder")}
            className={`h-11 ${strong}`}
            triggerClassName={
              ink
                ? "border-white/25 bg-white/10 text-white hover:bg-white/15 hover:text-white [&_svg]:text-white/80 data-[empty=true]:text-white/75"
                : undefined
            }
            maxLength={80}
          />
          <AsyncButton
            className="h-11"
            disabled={term.trim().length < 2}
            onClick={async () => {
              await add({ data: { accessToken: await token(), term: term.trim() } });
              setTerm("");
              await refresh();
            }}
            errorToast={t("brainboard:shield.failed")}
          >
            {t("brainboard:shield.add")}
          </AsyncButton>
        </form>
        {d && d.autoTerms.length > 0 ? (
          <>
            <p className={`mt-4 text-xs font-semibold uppercase tracking-wider ${soft}`}>{t("brainboard:shield.autoTitle")}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {d.autoTerms.map((n) => (
                <li key={n} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full ${chip} px-3 py-1 text-sm ${strong}`}>
                  <ShieldCheck className={`h-4 w-4 ${accent}`} aria-hidden />
                  {n}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className={`mt-4 text-xs font-semibold uppercase tracking-wider ${soft}`}>{t("brainboard:shield.manualTitle")}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {(d?.terms ?? []).map((row) => (
            <li key={row.id} className={`inline-flex items-center gap-1 rounded-full ${chip} py-1 pl-3 pr-1 text-sm ${strong}`}>
              {row.term}
              <AsyncButton
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                aria-label={t("brainboard:shield.remove", { term: row.term })}
                onClick={async () => {
                  await remove({ data: { accessToken: await token(), id: row.id } });
                  await refresh();
                }}
                errorToast={t("brainboard:shield.failed")}
              >
                <X className="h-4 w-4" aria-hidden />
              </AsyncButton>
            </li>
          ))}
          {d && d.terms.length === 0 ? <li className={`text-sm ${soft}`}>{t("brainboard:shield.noTerms")}</li> : null}
        </ul>
      </Box>

      {d && d.pendingScans.length > 0 ? (
        <Box ink={ink} tone="amber" className="p-4">
          <p className={`text-base font-semibold ${strong}`}>{t("brainboard:shield.scansTitle")}</p>
          <p className={`mt-1 text-sm leading-relaxed ${soft}`}>{t("brainboard:shield.scansHelp")}</p>
          <ul className="mt-3 grid gap-2">
            {d.pendingScans.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between gap-3">
                <span className={`text-base ${strong}`}>{doc.title}</span>
                <AsyncButton
                  className="h-11"
                  variant="outline"
                  onClick={async () => {
                    await approve({ data: { accessToken: await token(), documentId: doc.id } });
                    await refresh();
                  }}
                  errorToast={t("brainboard:shield.failed")}
                >
                  {t("brainboard:shield.scanApprove")}
                </AsyncButton>
              </li>
            ))}
          </ul>
        </Box>
      ) : null}

      <p className={`text-sm leading-relaxed ${soft}`}>{t("brainboard:shield.sleepNote")}</p>
    </div>
  );
}
