/**
 * "Heute anders?" (PO 2026-11-19): correct today's day type and decide what
 * happens with the rest of the day — keep it, lighten it, or switch to another
 * template from now on. The past is never touched; only today, never future days.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { Car, Check, Feather, Home, LayoutList, Luggage, PencilLine, School, Shuffle } from "lucide-react";
import { toast } from "sonner";

import { LightDrawerShell, lightHueClass, type LightHue } from "@/components/ui/light-drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { cn } from "@/lib/utils";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getPlannedDayFn, listDayTemplatesWithItemsFn } from "@/server/plannerSync.functions";
import { adjustTodayFn } from "@/server/dayAdjust.functions";
import { relieveDayFn } from "@/server/dayRelief.functions";

import { invalidateDayAutoUpdateStatus } from "./useDayAutoUpdateStatus";

type DayType = "standard" | "holiday_home" | "holiday_trip" | "holiday_transit";
type Flow = "keep" | "relieve" | "template";

const TYPES: Array<{ key: DayType; icon: typeof School; hue: LightHue }> = [
  { key: "standard", icon: School, hue: "blue" },
  { key: "holiday_home", icon: Home, hue: "green" },
  { key: "holiday_trip", icon: Luggage, hue: "violet" },
  { key: "holiday_transit", icon: Car, hue: "amber" },
];
const FLOWS: Array<{ key: Flow; icon: typeof School; hue: LightHue }> = [
  { key: "keep", icon: PencilLine, hue: "slate" },
  { key: "relieve", icon: Feather, hue: "teal" },
  { key: "template", icon: Shuffle, hue: "violet" },
];

export function DayAdjustDrawer({ open, onOpenChange, planDate, onChanged, nested = false }: { open: boolean; onOpenChange: (v: boolean) => void; planDate: string; onChanged?: () => void | Promise<void>; nested?: boolean }) {
  const { t } = useTranslation(["planner"]);
  const getDay = useServerFn(getPlannedDayFn);
  const listTemplates = useServerFn(listDayTemplatesWithItemsFn);
  const adjust = useServerFn(adjustTodayFn);
  const relieve = useServerFn(relieveDayFn);
  const [current, setCurrent] = useState<DayType | null>(null);
  const [dayType, setDayType] = useState<DayType | null>(null);
  const [flow, setFlow] = useState<Flow>("keep");
  const [templates, setTemplates] = useState<Array<{ id: string; name: string }>>([]);
  const [templateId, setTemplateId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setFlow("keep");
    setTemplateId(null);
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const [day, tpls] = await Promise.all([
        getDay({ data: { accessToken, planDate } }).catch(() => null) as Promise<any>,
        listTemplates({ data: { accessToken } }).catch(() => []) as Promise<any[]>,
      ]);
      if (!alive) return;
      const dt = ((day?.day?.day_type as DayType | undefined) ?? "standard");
      setCurrent(dt);
      setDayType(dt);
      setTemplates((tpls ?? []).filter((x: any) => (x.blocks ?? []).length > 0).map((x: any) => ({ id: x.id, name: x.name })));
    })();
    return () => {
      alive = false;
    };
  }, [open, planDate, getDay, listTemplates]);

  const changed = (dayType && dayType !== current) || flow !== "keep";
  const ready = changed && (flow !== "template" || templateId);

  const apply = async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("admin-auth-required");
    try {
      const res = (await adjust({
        data: {
          accessToken,
          planDate,
          dayType: dayType && dayType !== current ? dayType : undefined,
          templateId: flow === "template" ? templateId ?? undefined : undefined,
        },
      })) as { removed: number; inserted: number; templateName?: string };
      if (flow === "relieve") await relieve({ data: { accessToken, planDate } });
      invalidateDayAutoUpdateStatus();
      await onChanged?.();
      toast.success(
        flow === "template"
          ? t("planner:dayAdjust.doneTemplate", { name: res.templateName ?? "", count: res.inserted })
          : t("planner:dayAdjust.done"),
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(t("planner:dayAdjust.failed"));
      throw err;
    }
  };

  return (
    <LightDrawerShell
      open={open}
      onOpenChange={onOpenChange}
      nested={nested}
      hue="violet"
      icon={Shuffle}
      title={t("planner:dayAdjust.title")}
      description={t("planner:dayAdjust.subtitle")}
    >
      <div className="space-y-6 pb-4">
        <section>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">{t("planner:dayAdjust.typeHeading")}</h3>
          <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("planner:dayAdjust.typeHeading")}>
            {TYPES.map(({ key, icon: Icon, hue }) => {
              const active = dayType === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setDayType(key)}
                  className={cn(
                    "focus-ring settings-hue-chip relative flex min-h-14 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-base font-semibold text-slate-800",
                    lightHueClass(hue),
                    active ? "border-slate-800" : "border-transparent",
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 leading-snug">{t(`planner:dayAdjust.type.${key}`)}</span>
                  {active ? <Check className="h-5 w-5 shrink-0" aria-hidden /> : null}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-base leading-snug text-slate-700">{t("planner:dayAdjust.typeHint")}</p>
        </section>

        <section>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">{t("planner:dayAdjust.flowHeading")}</h3>
          <div className="mt-2 space-y-2" role="radiogroup" aria-label={t("planner:dayAdjust.flowHeading")}>
            {FLOWS.map(({ key, icon: Icon, hue }) => {
              const active = flow === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setFlow(key)}
                  className={cn(
                    "focus-ring settings-hue-chip flex w-full items-start gap-3 rounded-2xl border-2 px-3 py-3 text-left",
                    lightHueClass(hue),
                    active ? "border-slate-800" : "border-transparent",
                  )}
                >
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-800" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-slate-800">{t(`planner:dayAdjust.flow.${key}.title`)}</span>
                    <span className="block text-base leading-snug text-slate-700">{t(`planner:dayAdjust.flow.${key}.body`)}</span>
                  </span>
                  {active ? <Check className="h-5 w-5 shrink-0 text-slate-800" aria-hidden /> : null}
                </button>
              );
            })}
          </div>
          {flow === "template" ? (
            <div className="mt-3 space-y-2" role="radiogroup" aria-label={t("planner:dayAdjust.pickTemplate")}>
              <p className="text-base font-semibold text-slate-800">{t("planner:dayAdjust.pickTemplate")}</p>
              {templates.length === 0 ? (
                <p className="text-base text-slate-700">{t("planner:dayAdjust.noTemplates")}</p>
              ) : (
                templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    role="radio"
                    aria-checked={templateId === tpl.id}
                    onClick={() => setTemplateId(tpl.id)}
                    className={cn(
                      "focus-ring flex min-h-12 w-full items-center gap-2 rounded-2xl border-2 bg-white px-3 py-2 text-left text-base text-slate-800",
                      templateId === tpl.id ? "border-slate-800" : "border-slate-200",
                    )}
                  >
                    <LayoutList className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">{tpl.name}</span>
                    {templateId === tpl.id ? <Check className="h-5 w-5 shrink-0" aria-hidden /> : null}
                  </button>
                ))
              )}
            </div>
          ) : null}
          <p className="mt-2 text-base leading-snug text-slate-700">{t("planner:dayAdjust.pastSafe")}</p>
        </section>

        <AsyncButton
          type="button"
          disabled={!ready}
          onClick={apply}
          className="min-h-12 w-full rounded-full bg-slate-900 text-base font-semibold text-white disabled:opacity-50"
        >
          {t("planner:dayAdjust.apply")}
        </AsyncButton>
      </div>
    </LightDrawerShell>
  );
}
