/**
 * LightDrawerShell — the ONE design for every light drawer.
 *
 * Born as the Brain Board agent drawer: hue gradient up to the top edge,
 * handle in the icon colour, round glass X, coloured icon tile + title, and
 * white cards on a pastel wash, centred and narrow on desktop. Every light
 * drawer uses this shell so the design evolves in exactly one place.
 */
import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerNestedRoot,
  DrawerTitle,
} from "@/components/ui/drawer";
import { LightCloseButton } from "@/components/ui/light-close-button";
import { cn } from "@/lib/utils";

export type LightHue = "blue" | "green" | "violet" | "amber" | "rose" | "teal" | "slate" | "sun";

export function lightHueClass(hue: LightHue) {
  return `light-hue-${hue}`;
}

export function LightDrawerShell({
  open,
  onOpenChange,
  hue = "blue",
  icon: Icon,
  iconNode,
  title,
  description,
  headerAction,
  reserveHeaderAction = false,
  nested = false,
  contentClassName,
  overlayClassName,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hue?: LightHue;
  icon?: LucideIcon;
  iconNode?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  headerAction?: React.ReactNode;
  /** Keep the action row reserved even while empty, so a button appearing later never shifts the layout. */
  reserveHeaderAction?: boolean;
  nested?: boolean;
  contentClassName?: string;
  overlayClassName?: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation(["common"]);
  const Root = nested ? DrawerNestedRoot : Drawer;
  return (
    <Root open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent
        overlayClassName={overlayClassName}
        className={cn("light-drawer max-h-[92vh] border-transparent", lightHueClass(hue), contentClassName)}
      >
        <div className="absolute right-4 top-6 z-10 flex items-center gap-2 sm:right-6">
          {headerAction}
          <LightCloseButton label={t("common:close", { defaultValue: "Schließen" })} onClick={() => onOpenChange(false)} />
        </div>
        <DrawerHeader className={cn("agent-detail-hero mx-auto w-full max-w-3xl text-left", headerAction || reserveHeaderAction ? "pr-16 pt-14 sm:pr-48 sm:pt-0" : "pr-16 sm:pr-20")}>
          <div className="flex min-w-0 items-center gap-3">
            {iconNode ?? (Icon ? (
              <span aria-hidden className="light-drawer-chip inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
                <Icon className="h-7 w-7" />
              </span>
            ) : null)}
            <div className="min-w-0 flex-1">
              <DrawerTitle className="text-xl font-bold text-slate-900">{title}</DrawerTitle>
              {description ? (
                <DrawerDescription className="mt-1 text-base text-slate-700">{description}</DrawerDescription>
              ) : null}
            </div>
          </div>
        </DrawerHeader>
        <div
          data-admin-drawer-scroll=""
          className="mx-auto w-full max-w-3xl space-y-4 overflow-y-auto px-4 pt-6 text-base sm:px-6"
          style={{ paddingBottom: "calc(2rem + env(safe-area-inset-bottom))" }}
        >
          {children}
        </div>
      </DrawerContent>
    </Root>
  );
}

/** White content card on the pastel wash (Tide-page style). */
export function LightDrawerCard({
  eyebrow,
  className,
  children,
}: {
  eyebrow?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("agent-detail-card text-slate-800", className)}>
      {eyebrow ? <p className="agent-detail-eyebrow mb-3">{eyebrow}</p> : null}
      {children}
    </section>
  );
}
