import * as React from "react";
import { X } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";

/**
 * Phase 9.7 — "No Dead Ends" rule. Anything that is NOT one of the primary
 * Navbar Pillars (Live / Plan / Bear / Timeline / Settings) MUST open as a
 * bottom drawer overlaying the current admin route, instead of routing away.
 */
export function AdminConfigDrawer({
  open,
  onOpenChange,
  title,
  description,
  headerAction,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92vh]">
        <DrawerHeader className="flex flex-row items-start justify-between gap-3 border-b border-border/60 pb-4">
          <div className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {description ? (
              <DrawerDescription className="mt-1 max-w-2xl">{description}</DrawerDescription>
            ) : null}
          </div>
          <div className="flex flex-row items-center gap-2">
            {headerAction}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close"
              className="rounded-full border border-border bg-background p-2 text-muted-foreground hover:bg-accent"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-8 pt-4 sm:px-6">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}
