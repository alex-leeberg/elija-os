/**
 * LibraryDrawer — the single drawer host for the three list-shaped Plan
 * spokes (Aktivitäten, Routinen, Theme Store).
 *
 * The Hub decides which section is shown, so the workbench itself renders no
 * tab bar: "no nested tabs" is enforced structurally, not by convention.
 */

import { useTranslation } from "react-i18next";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { SymbolsWorkbench, type LibrarySection } from "@/components/admin/symbols/SymbolsWorkbench";

const TITLES: Record<LibrarySection, { title: string; subtitle: string }> = {
  activities: { title: "planner:hub.activitiesTitle", subtitle: "symbols:subtitle" },
  routines: { title: "planner:hub.routinesTitle", subtitle: "planner:library.description" },
  sets: { title: "symbols:store.title", subtitle: "symbols:store.subtitle" },
};

export function LibraryDrawer({
  section,
  onOpenChange,
}: {
  section: LibrarySection | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["planner", "symbols", "common"]);
  const copy = section ? TITLES[section] : null;

  return (
    <Drawer open={!!section} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[94dvh] bg-background text-foreground">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-[22px] font-bold tracking-tight">
            {copy ? t(copy.title) : ""}
          </DrawerTitle>
          <DrawerDescription>{copy ? t(copy.subtitle) : ""}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {section ? <SymbolsWorkbench section={section} /> : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
