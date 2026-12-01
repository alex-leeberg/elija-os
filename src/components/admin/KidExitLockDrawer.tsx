/**
 * KidExitLockDrawer — picks how long the Kid View exit control must be held
 * before the parent face returns, separately for phone and tablet screens.
 *
 * Same anatomy as the "following activities" picker: Vaul drawer, 44px rows,
 * check mark on the active value, instant save with optimistic rollback.
 */
import { useTranslation } from "react-i18next";
import { Check, LockKeyhole, Smartphone, Tablet } from "lucide-react";

import {
  holdSecondsOptions,
  type KidExitDeviceClass,
} from "@elija-os/core/kid/kioskExitLock";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { cn } from "@/lib/utils";

type Translate = (key: string, options?: Record<string, unknown>) => string;

export function holdLabel(seconds: number, t: Translate) {
  if (seconds <= 0) return t("planner:timeline.kidDisplay.exitLockTap");
  return t("planner:timeline.kidDisplay.exitLockSeconds", { count: seconds });
}

export function holdShortLabel(seconds: number, t: Translate) {
  if (seconds <= 0) return t("planner:timeline.kidDisplay.exitLockTapShort");
  return t("planner:timeline.kidDisplay.exitLockSecondsShort", { count: seconds });
}

export function KidExitLockDrawer({
  open,
  onOpenChange,
  phone,
  tablet,
  busy,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phone: number;
  tablet: number;
  busy?: boolean;
  onSelect: (device: KidExitDeviceClass, seconds: number) => void;
}) {
  const { t: rawT } = useTranslation(["planner"]);
  const t = rawT as unknown as Translate;

  const sections: {
    device: KidExitDeviceClass;
    icon: typeof Smartphone;
    title: string;
    value: number;
  }[] = [
    {
      device: "phone",
      icon: Smartphone,
      title: t("planner:timeline.kidDisplay.exitLockPhone"),
      value: phone,
    },
    {
      device: "tablet",
      icon: Tablet,
      title: t("planner:timeline.kidDisplay.exitLockTablet"),
      value: tablet,
    },
  ];

  return (
    <LightDrawerShell nested open={open} onOpenChange={onOpenChange} hue="blue" icon={LockKeyhole} title={t("planner:timeline.kidDisplay.exitLockTitle")} description={t("planner:timeline.kidDisplay.exitLockDescription")}>
      <div className="mx-auto grid w-full max-w-3xl gap-4 px-4 pb-8 sm:px-6">
        {sections.map(({ device, icon: Icon, title, value }) => (
          <section key={device} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800">
              <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full bg-sky-100 text-sky-700"><Icon className="h-4 w-4" /></span>
              {title}
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={title}>
              {holdSecondsOptions().map((seconds) => {
                const active = seconds === value;
                return (
                  <button
                    key={seconds}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={busy}
                    onClick={() => onSelect(device, seconds)}
                    className={cn(
                      "flex min-h-14 items-center justify-between gap-2 rounded-2xl border bg-white px-4 text-left text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 disabled:opacity-60",
                      active ? "border-sky-500 font-semibold text-slate-900 ring-2 ring-sky-400" : "border-slate-200 text-slate-800",
                    )}
                  >
                    <span>{holdLabel(seconds, t)}</span>
                    {active ? <Check className="h-5 w-5 shrink-0 text-sky-700" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </LightDrawerShell>
  );
}
