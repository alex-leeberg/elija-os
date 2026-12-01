/**
 * VoiceEventHistoryDrawer — the 48 h announcement timeline: every bear line
 * and talker sentence per device, with outcome and reason, for debugging.
 * Read-only presentation; same drawer design as the voice message history.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, History, Loader2, Mic, RefreshCw, SlidersHorizontal } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { layerClass } from "@elija-os/core/ui/layers";
import { flagVoiceRows } from "@elija-os/core/voice/voiceRuleFlags";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { VoiceRulesDrawer } from "@/components/live/VoiceRulesDrawer";
import { listVoiceEventsFn } from "@/lib/voice/voiceEvents.functions";
import { thisVoiceDeviceId } from "@/lib/voice/voiceEventLog";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  device_id: string;
  device_label: string | null;
  view: string;
  kind: string;
  source: string | null;
  trigger: string | null;
  text: string | null;
  outcome: string;
  reason: string | null;
  occurred_at: string;
  origin?: string | null;
  targets?: string[] | null;
  author_name?: string | null;
  message?: { sender: string | null; recordedAt: string } | null;
};

const OUTCOME_TONE: Record<string, string> = {
  played: "border-primary/50 bg-app-raised",
  queued: "border-border bg-app-control",
};

export function VoiceEventHistoryDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, i18n } = useTranslation(["live"]);
  const listFn = useServerFn(listVoiceEventsFn);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [hours, setHours] = useState(48);
  const [loading, setLoading] = useState(false);
  const [device, setDevice] = useState<string>("all");
  const [kind, setKind] = useState<string>("all");
  const [onlyPlayed, setOnlyPlayed] = useState(false);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [moreFilters, setMoreFilters] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const res = await listFn({ data: { accessToken } });
      setRows(res.items as Row[]);
      setHours(res.retentionHours);
    } catch {
      if (!quiet) setRows([]);
    } finally {
      setLoading(false);
    }
  }, [listFn]);

  useEffect(() => {
    if (!open) return;
    void load();
    // Other devices' lines appear while the drawer is open — no extra realtime channel.
    const id = window.setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 10_000);
    const onVisible = () => { if (document.visibilityState === "visible") void load(true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
  }, [open, load]);

  const me = thisVoiceDeviceId();
  /** "Kinderansicht · iPad" for the child; "Alex · iPhone" for a parent's device. */
  const hardware = (label: string | null) => (label ?? "").split(" · ")[0] || t("live:voiceLog.device");
  const deviceName = (r: Row) =>
    r.view === "kid" ? `${t("live:voiceLog.viewKid")} · ${hardware(r.device_label)}` : `${r.author_name ?? t("live:voiceLog.viewParent")} · ${hardware(r.device_label)}`;
  const devices = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows ?? []) if (!map.has(r.device_id)) map.set(r.device_id, deviceName(r));
    return [...map.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, i18n.language]);
  const flags = useMemo(() => flagVoiceRows(rows ?? []), [rows]);
  const shown = (rows ?? []).filter(
    (r) => (device === "all" || r.device_id === device) && (kind === "all" || r.kind === kind) && (!onlyPlayed || r.outcome === "played") && (!onlyFlagged || flags.has(r.id)),
  );
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(i18n.language, { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const day = (iso: string) => new Date(iso).toLocaleDateString(i18n.language, { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short" });
  const title = (r: Row) => {
    if (r.message) {
      const when = new Date(r.message.recordedAt).toLocaleDateString(i18n.language, { timeZone: "Europe/Berlin", day: "numeric", month: "short" });
      return `${r.message.sender ? t("live:voiceLog.messageFrom", { name: r.message.sender }) : t("live:voiceLog.message")} · ${when}`;
    }
    if (r.text?.startsWith("msg:")) return t("live:voiceLog.message");
    return r.text ?? "—";
  };
  const kindLabel = (r: Row) => (r.text?.startsWith("msg:") ? t("live:voiceLog.message") : t(`live:voiceLog.kind.${r.kind}`, { defaultValue: r.kind }));

  const chip = (active: boolean) =>
    cn(
      "focus-ring min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold",
      active ? "border-foreground bg-foreground text-background" : "border-border bg-app-control text-foreground",
    );
  const extraActive = kind !== "all" || onlyPlayed || onlyFlagged;

  let lastDay = "";
  return (
    <>
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent surface="ink" overlayClassName={layerClass("talkHistory", "overlay")} className={`${layerClass("talkHistory", "content")} max-h-[88dvh] border-transparent md:mx-auto md:max-w-3xl`}>
        <DrawerHeader className="px-5 pb-3 pt-2 text-left">
          <div className="flex items-center justify-between gap-3">
            <DrawerTitle className="flex items-center gap-3 text-lg font-semibold text-foreground">
              <span className="talk-action flex h-11 w-11 shrink-0 items-center justify-center rounded-full"><History className="h-5 w-5 text-foreground" aria-hidden /></span>
              {t("live:voiceLog.title")}
            </DrawerTitle>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setRulesOpen(true)} className="talk-action focus-ring flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold text-foreground">
                <BookOpen className="h-5 w-5" aria-hidden />{t("live:voiceRules.open")}
              </button>
              <button type="button" onClick={() => void load()} aria-label={t("live:voiceLog.refresh")} className="talk-action focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <RefreshCw className="h-5 w-5" aria-hidden />}
              </button>
            </div>
          </div>
          <p className="mt-1 text-left text-sm leading-relaxed text-muted-foreground">{t("live:voiceLog.retention", { count: hours })}</p>
        </DrawerHeader>
        <div className="overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="space-y-2 pb-2">
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
              <button type="button" aria-expanded={moreFilters} onClick={() => setMoreFilters((v) => !v)} className={cn(chip(extraActive), "flex items-center gap-2")}>
                <SlidersHorizontal className="h-4 w-4" aria-hidden />{t("live:voiceLog.filterKind")}
              </button>
              <button type="button" className={chip(device === "all")} onClick={() => setDevice("all")}>{t("live:voiceLog.allDevices")}</button>
              {devices.map(([id, label]) => (
                <button key={id} type="button" className={chip(device === id)} onClick={() => setDevice(id)}>
                  {label}{id === me ? ` (${t("live:voiceLog.thisDevice")})` : ""}
                </button>
              ))}
            </div>
            {moreFilters ? (
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
                {(["all", "bear", "talker"] as const).map((k) => (
                  <button key={k} type="button" className={chip(kind === k)} onClick={() => setKind(k)}>{t(`live:voiceLog.kind.${k}`)}</button>
                ))}
                <button type="button" className={chip(onlyPlayed)} onClick={() => setOnlyPlayed((v) => !v)}>{t("live:voiceLog.onlyPlayed")}</button>
                <button type="button" className={chip(onlyFlagged)} onClick={() => setOnlyFlagged((v) => !v)}>{t("live:voiceRules.onlyFlagged", { count: flags.size })}</button>
              </div>
            ) : null}
          </div>
          <ol className="space-y-1.5">
            {rows && !shown.length ? (
              <li className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-app-control px-6 py-10 text-center">
                <span className="talk-action flex h-12 w-12 items-center justify-center rounded-full"><History className="h-6 w-6 text-foreground" aria-hidden /></span>
                <p className="text-base font-semibold text-foreground">{t("live:voiceLog.empty")}</p>
                <p className="text-sm leading-relaxed text-muted-foreground">{t("live:voiceLog.emptyHint")}</p>
              </li>
            ) : null}
            {shown.map((r) => {
              const d = day(r.occurred_at);
              const header = d !== lastDay ? d : null;
              lastDay = d;
              const flag = flags.get(r.id);
              const expanded = openId === r.id;
              return (
                <li key={r.id}>
                  {header ? <h4 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{header}</h4> : null}
                  <div className={cn("rounded-2xl border", flag?.kind === "violation" ? "border-destructive bg-app-control" : flag ? "border-primary bg-app-control" : OUTCOME_TONE[r.outcome] ?? "border-border bg-app-chrome")}>
                    <button type="button" aria-expanded={expanded} onClick={() => setOpenId(expanded ? null : r.id)} className="focus-ring flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left">
                      <span className="shrink-0 font-mono text-sm text-muted-foreground">{time(r.occurred_at).slice(0, 5)}</span>
                      {r.text?.startsWith("msg:") ? <Mic className="h-4 w-4 shrink-0 text-foreground" aria-hidden /> : null}
                      <span className="min-w-0 flex-1 truncate text-base text-foreground">{flag?.kind === "violation" ? "⚠ " : ""}{title(r)}</span>
                      <span className="shrink-0 rounded-full border border-border bg-app-chrome px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-foreground">{t(`live:voiceLog.outcome.${r.outcome}`, { defaultValue: r.outcome })}</span>
                      <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} aria-hidden />
                    </button>
                    {expanded ? (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-border/60 px-3 py-3 text-sm">
                        <dt className="text-muted-foreground">{t("live:voiceLog.detail.time")}</dt><dd className="font-mono text-foreground">{time(r.occurred_at)}</dd>
                        <dt className="text-muted-foreground">{t("live:voiceLog.detail.kind")}</dt><dd className="text-foreground">{kindLabel(r)}</dd>
                        <dt className="text-muted-foreground">{t("live:voiceLog.detail.device")}</dt><dd className="text-foreground">{deviceName(r)}{r.device_id === me ? ` (${t("live:voiceLog.thisDevice")})` : ""}</dd>
                        {r.origin ? (<><dt className="text-muted-foreground">{t("live:voiceLog.detail.from")}</dt><dd className="text-foreground">{t(`live:voiceLog.origin.${r.origin}`, { defaultValue: r.origin })}</dd></>) : null}
                        <dt className="text-muted-foreground">{t("live:voiceLog.detail.to")}</dt><dd className="text-foreground">{r.targets?.length ? t("live:voiceLog.toDevices", { count: r.targets.length }) : t("live:voiceLog.toThisDevice")}</dd>
                        {flag ? (<><dt className="text-muted-foreground">{t("live:voiceLog.detail.rule")}</dt><dd className="text-foreground">{t(`live:voiceRules.flag.${flag.kind}`, { code: flag.code })}</dd></>) : null}
                        {r.reason ? (<><dt className="text-muted-foreground">{t("live:voiceLog.reason")}</dt><dd className="text-foreground">{r.reason}</dd></>) : null}
                      </dl>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </DrawerContent>
    </Drawer>
    <VoiceRulesDrawer open={rulesOpen} onOpenChange={setRulesOpen} />
    </>
  );
}
