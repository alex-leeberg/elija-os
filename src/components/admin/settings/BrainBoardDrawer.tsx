/**
 * Hosts the BrainBoard inside a Vaul Drawer at 96vh. The drawer is
 * deliberately chrome-less — no title or subtitle bar — so all real estate
 * goes to the 4 swimlane columns. Detail / master-pause drawers spawned
 * from inside the board use `DrawerNestedRoot` to stack correctly.
 */
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { BrainBoard } from "@/components/admin/BrainBoard";

export function BrainBoardDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="h-[96vh] max-h-[96vh] p-0">
        <div className="min-h-0 flex-1 overflow-hidden px-3 pb-3 pt-2">
          <BrainBoard />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
