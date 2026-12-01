/**
 * Planning-Config card — uniform 96px summary card matching the rest of the
 * Brain Board grid. Tapping the card opens a nested Vaul drawer hosting the
 * actual controls (Bundesland picker + AI-Autofill kill switch).
 *
 * Super-admin-only. Lives in the "Infrastruktur & Sicherheit" column.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Cog, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { RegionPickerDrawer } from "@/components/admin/RegionPickerDrawer";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DrawerNestedRoot,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getFamilySettings, saveFamilyAutomationSettings } from "@/server/familySettings.functions";
import { cn } from "@/lib/utils";
import { IconChip, type IconChipProps } from "@/components/ui/icon-chip";

type State = { regionCode: string; aiAutofillEnabled: boolean } | null;

export function PlanningConfigCard({ className, iconTone = "amber" }: { className?: string; iconTone?: IconChipProps["tone"] }) {
  const { t } = useTranslation(["brainboard", "settings"]);
  const loadFn = useServerFn(getFamilySettings);
  const saveFn = useServerFn(saveFamilyAutomationSettings);

  const [state, setState] = useState<State>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const s = await loadFn({ data: { accessToken } });
        if (!cancelled) {
          setState({
            regionCode: s.regionCode,
            aiAutofillEnabled: s.aiAutofillEnabled,
          });
        }
      } catch (err) {
        console.error("[PlanningConfigCard] load failed", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadFn]);

  async function patch(next: Partial<NonNullable<State>>) {
    if (!state) return;
    const prev = state;
    const optimistic = { ...state, ...next };
    setState(optimistic);
    setBusy(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      const s = await saveFn({
        data: {
          accessToken,
          regionCode: optimistic.regionCode,
          aiAutofillEnabled: optimistic.aiAutofillEnabled,
        },
      });
      setState({
        regionCode: s.regionCode,
        aiAutofillEnabled: s.aiAutofillEnabled,
      });
      toast.success(t("brainboard:toast.saved"));
    } catch (err) {
      setState(prev);
      console.error("[PlanningConfigCard] save failed", err);
      toast.error(t("brainboard:toast.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <article
        role="button"
        tabIndex={0}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "flex min-h-[96px] cursor-pointer flex-col justify-between gap-2 rounded-xl border glass-slate p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
        aria-label={t("brainboard:planningConfig.title")}
      >
        <header className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
          <IconChip size="md" tone={iconTone} className="agent-board-module-icon">
            <Settings2 className="h-5 w-5" aria-hidden />
          </IconChip>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold leading-tight">
              {t("brainboard:planningConfig.title")}
            </h3>
            <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-slate-500/10 px-1.5 py-0.5 text-sm font-medium text-slate-600">
              <Cog className="h-2.5 w-2.5" aria-hidden />
              {t("brainboard:card.execRule")}
            </div>
          </div>
        </header>
        <footer className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          {state ? (
            <>
              <span className="rounded-full bg-muted px-2 py-0.5 font-medium">
                {state.regionCode}
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 font-medium",
                  state.aiAutofillEnabled
                    ? "bg-emerald-500/15 text-emerald-700"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {t("brainboard:planningConfig.aiAutofill.label")}:{" "}
                {state.aiAutofillEnabled
                  ? t("brainboard:planningConfig.aiAutofill.on")
                  : t("brainboard:planningConfig.aiAutofill.off")}
              </span>
            </>
          ) : (
            <span>…</span>
          )}
        </footer>
      </article>

      <DrawerNestedRoot open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("brainboard:planningConfig.title")}</DrawerTitle>
            <DrawerDescription>{t("brainboard:planningConfig.description")}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 px-4 pb-6">
            {!state ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {t("brainboard:planningConfig.region.label")}
                  </p>
                  <div className="mt-1">
                    <RegionPickerDrawer
                      value={state.regionCode}
                      onChange={(code) => void patch({ regionCode: code })}
                      title={t("brainboard:planningConfig.region.pickerTitle")}
                      disabled={busy}
                    />
                  </div>
                </div>
                <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {t("brainboard:planningConfig.aiAutofill.label")}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {t("brainboard:planningConfig.aiAutofill.description")}
                    </p>
                  </div>
                  <Switch
                    checked={state.aiAutofillEnabled}
                    disabled={busy}
                    onCheckedChange={(v) => void patch({ aiAutofillEnabled: Boolean(v) })}
                    aria-label={t("brainboard:planningConfig.aiAutofill.label")}
                  />
                </div>
              </>
            )}
          </div>
        </DrawerContent>
      </DrawerNestedRoot>
    </>
  );
}
