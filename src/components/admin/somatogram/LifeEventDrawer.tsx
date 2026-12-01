/**
 * LifeEventDrawer — Mobile-first Vaul drawer to add a single life event
 * (Title + Date). Saves via `createLifeEventFn`.
 */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Calendar as CalendarIcon } from "lucide-react";
import { format } from "date-fns";

import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { AsyncButton } from "@/components/ui/async-button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { createLifeEventFn } from "@/server/lifeEvents.functions";

export type LifeEventDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
};

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function LifeEventDrawer({ open, onOpenChange, onCreated }: LifeEventDrawerProps) {
  const { t } = useTranslation("history");
  const createFn = useServerFn(createLifeEventFn);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState<Date | undefined>(() => new Date());
  const [calOpen, setCalOpen] = useState(false);

  function reset() {
    setTitle("");
    setDate(new Date());
    setCalOpen(false);
  }

  async function handleSave() {
    if (!title.trim() || !date) return;
    const { data: sess } = await supabase.auth.getSession();
    const accessToken = sess.session?.access_token;
    if (!accessToken) throw new Error("admin-auth-required");
    await createFn({
      data: { accessToken, title: title.trim(), occurredOn: toYmd(date) },
    });
    onCreated();
    reset();
    onOpenChange(false);
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle>
            {t("history:somatogram.patterns.addEventTitle", {
              defaultValue: "Event hinzufügen",
            })}
          </DrawerTitle>
        </DrawerHeader>

        <div className="flex flex-col gap-3 px-4 pb-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-muted-foreground">
              {t("history:somatogram.patterns.eventTitleLabel", {
                defaultValue: "Titel",
              })}
            </label>
            <TextDrawerField
              value={title}
              onChange={setTitle}
              placeholder={t("history:somatogram.patterns.eventTitlePlaceholder", {
                defaultValue: "z. B. PEG-Sonde gelegt",
              })}
              singleLine
              maxLength={200}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-muted-foreground">
              {t("history:somatogram.patterns.eventDateLabel", {
                defaultValue: "Datum",
              })}
            </label>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCalOpen((v) => !v)}
              className={cn("h-10 justify-start gap-2 font-normal")}
            >
              <CalendarIcon className="h-4 w-4" aria-hidden />
              {date ? format(date, "dd.MM.yyyy") : "—"}
            </Button>
            {calOpen ? (
              <div className="rounded-xl border border-border glass-slate p-2">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={(d) => {
                    setDate(d ?? undefined);
                    setCalOpen(false);
                  }}
                  className={cn("p-0 pointer-events-auto")}
                />
              </div>
            ) : null}
          </div>
        </div>

        <DrawerFooter className="flex-row gap-2">
          <Button
            type="button"
            variant="ghost"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            {t("history:close", { defaultValue: "Schließen" })}
          </Button>
          <AsyncButton
            type="button"
            className="flex-1"
            disabled={!title.trim() || !date}
            onClick={handleSave}
            successToast={t("history:somatogram.patterns.eventSaved", {
              defaultValue: "Event gespeichert",
            })}
            errorToast={t("history:somatogram.patterns.eventSaveFailed", {
              defaultValue: "Speichern fehlgeschlagen",
            })}
          >
            {t("history:somatogram.patterns.save", { defaultValue: "Speichern" })}
          </AsyncButton>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
