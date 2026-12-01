/** Quiet "Heute anders?" text link right under the Live bear line (today only). */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";

import { DayAdjustDrawer } from "./DayAdjustDrawer";

export function DayAdjustEntry({ planDate, onChanged }: { planDate: string; onChanged?: () => void | Promise<void> }) {
  const { t } = useTranslation(["planner"]);
  const [open, setOpen] = useState(false);
  return (
    <div className="-mt-1 mb-2 flex justify-end pr-1">
      <Button
        variant="ghost"
        type="button"
        data-day-adjust-open
        onClick={() => setOpen(true)}
        className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
      >
        <Shuffle className="h-4 w-4" aria-hidden />
        {t("planner:dayAdjust.open")}
      </Button>
      <DayAdjustDrawer open={open} onOpenChange={setOpen} planDate={planDate} onChanged={onChanged} />
    </div>
  );
}
