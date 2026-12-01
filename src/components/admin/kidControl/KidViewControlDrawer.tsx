/**
 * "Kinderansicht steuern" — the ONE light drawer for everything the child
 * sees and hears. Opened in place from Live and from Settings (two doors,
 * same drawer), so both entry points can never drift.
 */
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Baby, ChevronRight, Eye, Image as ImageIcon, Languages, ShieldCheck, Volume2 } from "lucide-react";
import { toast } from "sonner";

import { LiveKidDisplayRows, type KidControlGroup } from "@/components/admin/LiveKidDisplayRows";
import { useHeaderChildProfile } from "@/components/shell/KidViewAvatarButton";
import { BearPresencePicker } from "@/components/kid/BearPresencePicker";
import { useBearPresence } from "@/components/kid/useBearPresence";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { useLiveState } from "@/lib/live/liveStateContext";
import { cn } from "@/lib/utils";

export function KidAvatarChip({ size = "lg" }: { size?: "md" | "lg" }) {
  const { photoUrl } = useHeaderChildProfile();
  const box = size === "lg" ? "h-14 w-14" : "h-11 w-11";
  return (
    <span aria-hidden className={cn("light-drawer-chip inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl", box)}>
      {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : <Baby className={size === "lg" ? "h-7 w-7" : "h-6 w-6"} />}
    </span>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="agent-detail-card rounded-3xl border bg-white p-4 shadow-sm sm:p-5">
      <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800">
        <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full bg-sky-100 text-sky-700 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Rows inside a light card: hairlines in slate instead of the dark box's white. */
function Rows({ group }: { group: KidControlGroup }) {
  return (
    <div className="[&>*]:border-slate-200 [&_button>div]:border-slate-200">
      <LiveKidDisplayRows group={group} />
    </div>
  );
}

export function KidViewControlDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useTranslation(["planner", "live"]);
  const { name } = useHeaderChildProfile();
  const bear = useBearPresence();
  const [busy, setBusy] = useState(false);
  return (
    <LightDrawerShell
      open={open}
      onOpenChange={onOpenChange}
      hue="blue"
      iconNode={<KidAvatarChip />}
      title={t("planner:kidControl.title")}
      description={t("planner:kidControl.subtitle", { name: name ?? t("planner:kidControl.childFallback") })}
    >
      <div className="mx-auto grid w-full max-w-3xl gap-4 overflow-y-auto px-4 pb-10 sm:px-6">
        <Section icon={<ImageIcon />} title={t("planner:kidControl.sections.bear")}>
          <p className="mb-3 text-base leading-relaxed text-slate-700">{t("planner:kidControl.bearIntro")}</p>
          <BearPresencePicker
            mode={bear.mode}
            disabled={busy}
            onChange={async (m) => {
              setBusy(true);
              try { await bear.setMode(m); } catch (err) { toast.error(err instanceof Error ? err.message : t("live:bearPresence.failed")); } finally { setBusy(false); }
            }}
          />
        </Section>
        <Section icon={<Eye />} title={t("planner:kidControl.sections.look")}><Rows group="look" /></Section>
        <Section icon={<Languages />} title={t("planner:kidControl.sections.language")}><Rows group="language" /></Section>
        <Section icon={<Volume2 />} title={t("planner:kidControl.sections.talk")}><Rows group="talk" /></Section>
        <Section icon={<ShieldCheck />} title={t("planner:kidControl.sections.safety")}><Rows group="safety" /></Section>
      </div>
    </LightDrawerShell>
  );
}

/** Short status for the doors: queue length · bear appearance. */
export function useKidControlStatus(): string {
  const { t } = useTranslation(["planner", "live"]);
  const { liveKidViewSettings } = useLiveState();
  const bear = liveKidViewSettings?.bearPresence ?? "picture";
  const up = liveKidViewSettings?.upcomingCount ?? "all";
  const upLabel = up === "all" ? t("planner:kidControl.statusAll") : t("planner:kidControl.statusUpcoming", { count: up });
  return `${upLabel} · ${t(`live:bearPresence.modes.${bear}.label`)}`;
}

/** The Live door: already in the drawer's light sky look, so it stands out from the dark rows. */
export function KidViewControlButton() {
  const { t } = useTranslation(["planner"]);
  const [open, setOpen] = useState(false);
  const status = useKidControlStatus();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-kid-control-door=""
        className="kid-control-door focus-ring flex min-h-[4.5rem] w-full items-center gap-3 rounded-3xl px-4 py-3 text-left transition-shadow hover:shadow-md"
      >
        <KidAvatarChip size="md" />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-base font-semibold text-slate-900">{t("planner:kidControl.title")}</span>
          <span className="mt-0.5 block break-words text-sm leading-snug text-slate-700">{status}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-sky-800" aria-hidden />
      </button>
      <KidViewControlDrawer open={open} onOpenChange={setOpen} />
    </>
  );
}
