import { Drawer as DrawerPrimitive } from "vaul";
import * as React from "react";
import { X, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { LightDrawerCard, LightDrawerShell, type LightHue } from "@/components/ui/light-drawer";

import {
  Drawer,
  DrawerNestedRoot,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";

/**
 * Phase 9.7 — "No Dead Ends" rule. Anything that is NOT one of the primary
 * Navbar Pillars MUST open as a bottom drawer overlaying the current admin
 * route. The default (light) tone renders the shared `LightDrawerShell`.
 */
/**
 * Scroll the open config drawer back to its top. Used when the content swaps
 * underneath the parent (editing a micro-step reuses the same drawer).
 */
export function scrollAdminDrawerToTop() {
  if (typeof document === "undefined") return;
  const nodes = document.querySelectorAll<HTMLElement>("[data-admin-drawer-scroll]");
  const target = nodes[nodes.length - 1];
  target?.scrollTo({ top: 0, behavior: "auto" });
}

export function AdminConfigDrawer({
  open,
  onOpenChange,
  title,
  description,
  headerAction,
  tone = "default",
  hue = "blue",
  icon,
  iconNode,
  bare = false,
  contentClassName,
  overlayClassName,
  nested = false,
  hideTitleOnMobile = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  headerAction?: React.ReactNode;
  /** `deep` keeps the calm navy editor tone (activity editor). */
  tone?: "default" | "deep";
  /** Light tone only: signature colour of the row that opened the drawer. */
  hue?: LightHue;
  icon?: LucideIcon;
  iconNode?: React.ReactNode;
  /** Light tone only: skip the default white content card. */
  bare?: boolean;
  contentClassName?: string;
  overlayClassName?: string;
  nested?: boolean;
  /** Deep tone: phones hide the title so the header actions fit. */
  hideTitleOnMobile?: boolean;
  children: React.ReactNode;
}) {
  if (tone !== "deep") {
    return (
      <LightDrawerShell
        open={open}
        onOpenChange={onOpenChange}
        hue={hue}
        icon={icon}
        iconNode={iconNode}
        title={title}
        description={description}
        headerAction={headerAction}
        nested={nested}
        contentClassName={contentClassName}
        overlayClassName={overlayClassName}
      >
        {bare ? children : <LightDrawerCard>{children}</LightDrawerCard>}
      </LightDrawerShell>
    );
  }
  const Root = nested ? DrawerNestedRoot : Drawer;
  return (
    <Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false} handleOnly>
      <DrawerContent
        overlayClassName={overlayClassName}
        className={cn(
          "drawer-on-dark max-h-[92vh] border-transparent bg-slate-900 text-slate-50 md:mx-auto md:max-w-5xl [&>div:first-child]:!hidden",
          contentClassName,
        )}
      >
        <DrawerHeader className={cn("flex flex-row items-start gap-3", hideTitleOnMobile ? "justify-end sm:justify-between" : "justify-between", "relative border-b border-white/15 pb-4 pt-8")}>
          {/* Only the header drags the drawer (handleOnly); buttons sit above the drag layer. */}
          <DrawerPrimitive.Handle
            preventCycle
            aria-hidden
            className="admin-drawer-drag"
            style={{ position: "absolute", inset: 0, width: "auto", height: "auto", margin: 0, borderRadius: 0, background: "transparent", opacity: 1, zIndex: 0, touchAction: "none" }}
          />
          <span aria-hidden className="pointer-events-none absolute left-1/2 top-3 z-10 h-2 w-16 -translate-x-1/2 rounded-full bg-white/70" />
          <div className="pointer-events-none relative z-10 text-left">
            <DrawerTitle className={cn("text-slate-50", hideTitleOnMobile && "sr-only sm:not-sr-only")}>{title}</DrawerTitle>
            {description ? (
              <DrawerDescription className="mt-1 max-w-2xl text-slate-100">{description}</DrawerDescription>
            ) : null}
          </div>
          <div className="relative z-10 flex flex-row items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
            {headerAction}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-slate-100 hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </DrawerHeader>
        <div data-admin-drawer-scroll="" className="overflow-y-auto px-4 pb-8 pt-4 sm:px-6">
          {children}
        </div>
      </DrawerContent>
    </Root>
  );
}
