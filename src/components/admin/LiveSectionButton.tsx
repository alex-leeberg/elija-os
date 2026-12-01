/**
 * LiveSectionButton — slim glass entry under the Live day plan. Opens a deep
 * (Cobalt navy) drawer that holds the original glass box unchanged, so the
 * Live page stays calm for new parents while every control stays one tap away.
 */
import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";

export function LiveSectionButton({
  icon,
  title,
  status,
  drawerTitle,
  children,
}: {
  icon: ReactNode;
  title: string;
  status?: string;
  drawerTitle?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-live-section-button=""
        className="glass-slate focus-ring flex min-h-[4.5rem] w-full items-center gap-3 rounded-3xl px-4 py-3 text-left transition-shadow hover:shadow-md"
      >
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center text-sky-600 [&_svg]:h-6 [&_svg]:w-6">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-base font-semibold text-slate-900">{title}</span>
          {status ? (
            <span className="mt-0.5 block break-words text-sm leading-snug text-slate-700">{status}</span>
          ) : null}
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-slate-600" aria-hidden />
      </button>
      <AdminConfigDrawer
        open={open}
        onOpenChange={setOpen}
        title={drawerTitle ?? title}
        tone="deep"
        contentClassName="md:max-w-3xl"
      >
        <div className="mx-auto w-full max-w-3xl">{children}</div>
      </AdminConfigDrawer>
    </>
  );
}

/** Responsive row for the section buttons: stacked on phones, side by side when there is room. */
export function LiveSectionGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid w-full gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {children}
    </div>
  );
}
