/**
 * BowelDrawerCard — Stuhlgang card with a Vaul drawer + 3-stop slider
 * (Soft / Normal / Hard). Persists into health_observations as
 * metric_type=bowel_movement, value_text in {soft|normal|hard}.
 */
import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Activity } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import {
  getLatestBowelObservationFn,
  upsertBowelObservationFn,
} from "@/server/healthObservations.functions";

type Consistency = "soft" | "normal" | "hard";
const STOPS: Consistency[] = ["soft", "normal", "hard"];

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("admin-auth-required");
  return token;
}

export function BowelDrawerCard({ dayDate }: { dayDate: string | null }) {
  const { t } = useTranslation("history");
  const upsertFn = useServerFn(upsertBowelObservationFn);
  const getLatestFn = useServerFn(getLatestBowelObservationFn);

  const [open, setOpen] = useState(false);
  const [latest, setLatest] = useState<Consistency | null>(null);
  const [count, setCount] = useState(0);
  const [draftIdx, setDraftIdx] = useState<number>(1);
  const [saving, setSaving] = useState(false);

  const labelOf = useCallback(
    (c: Consistency) => t(`bowel.consistency.${c}`),
    [t],
  );

  const reload = useCallback(async () => {
    if (!dayDate) return;
    try {
      const accessToken = await getAccessToken();
      const res = await getLatestFn({ data: { accessToken, dayDate } });
      setLatest(res.latest?.consistency ?? null);
      setCount(res.count ?? 0);
    } catch (err) {
      console.error("[bowel-card] load failed", err);
    }
  }, [dayDate, getLatestFn]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (open) {
      const idx = latest ? STOPS.indexOf(latest) : 1;
      setDraftIdx(idx >= 0 ? idx : 1);
    }
  }, [open, latest]);

  async function handleSave() {
    if (!dayDate) return;
    setSaving(true);
    try {
      const accessToken = await getAccessToken();
      await upsertFn({
        data: {
          accessToken,
          consistency: STOPS[draftIdx],
        },
      });
      await reload();
      setOpen(false);
    } catch (err) {
      console.error("[bowel-card] save failed", err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border glass-slate p-4 text-left text-card-foreground shadow-sm transition-colors hover:bg-accent/40"
      >
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Activity className="h-4 w-4" aria-hidden /> {t("bowel.title")}
        </span>
        <span className="text-sm text-muted-foreground">
          {latest
            ? t("bowel.summary", { label: labelOf(latest), count })
            : t("bowel.empty")}
        </span>
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="px-4 pb-2 pt-2 sm:px-6">
            <DrawerTitle>{t("bowel.drawerTitle")}</DrawerTitle>
            <DrawerDescription>{t("bowel.drawerDescription")}</DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-4 px-6 pb-4">
            <div className="text-center text-2xl font-semibold tracking-tight">
              {labelOf(STOPS[draftIdx])}
            </div>

            <Slider
              value={[draftIdx]}
              min={0}
              max={2}
              step={1}
              onValueChange={(v) => setDraftIdx(v[0] ?? 1)}
              aria-label={t("bowel.consistencyAria")}
            />

            <div className="flex justify-between text-sm text-muted-foreground">
              {STOPS.map((s, i) => (
                <span
                  key={s}
                  className={cn(
                    "transition-colors",
                    i === draftIdx ? "font-semibold text-foreground" : "",
                  )}
                >
                  {labelOf(s)}
                </span>
              ))}
            </div>
          </div>

          <DrawerFooter className="px-4 pt-2 sm:px-6">
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? t("bowel.saving") : t("bowel.save")}
            </Button>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("bowel.cancel")}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
