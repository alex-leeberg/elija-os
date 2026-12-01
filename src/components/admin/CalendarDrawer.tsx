import { useServerFn } from "@tanstack/react-start";
import { Calendar, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  injectCalendarEventFn,
  listCalendarEventsFn,
} from "@/server/plannerSync.functions";
import { listFamilyConceptsForPickerFn } from "@/server/dayTemplates.functions";
import { SmartInput } from "@/components/ui/smart-input";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";

type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location: string | null;
  description: string | null;
};

type Concept = { id: string; conceptKey: string; label: string; tags: string[] };

type DaySegment = "morning" | "late_morning" | "noon" | "afternoon" | "evening";

function pickSegment(hhmm: string): DaySegment {
  const h = parseInt(hhmm.slice(0, 2), 10);
  if (isNaN(h)) return "morning";
  if (h < 9) return "morning";
  if (h < 12) return "late_morning";
  if (h < 14) return "noon";
  if (h < 18) return "afternoon";
  return "evening";
}

function toHHMM(iso: string): string {
  try {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch {
    return "08:00";
  }
}

export function CalendarDrawer({ planDate }: { planDate: string }) {
  const list = useServerFn(listCalendarEventsFn);
  const inject = useServerFn(injectCalendarEventFn);
  const listConcepts = useServerFn(listFamilyConceptsForPickerFn);
  const { t } = useTranslation("live");

  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [picked, setPicked] = useState<CalendarEvent | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const [evts, conc] = await Promise.all([
          list({ data: { accessToken, days: 1 } }) as Promise<CalendarEvent[]>,
          listConcepts({ data: { accessToken } }) as Promise<Concept[]>,
        ]);
        if (cancelled) return;
        setEvents(evts);
        setConcepts(conc);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("calendar.loadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, list, listConcepts]);

  return (
    <>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger asChild>
          <button
            type="button"
            className="glass-slate focus-ring flex min-h-[4.5rem] w-full items-center gap-3 rounded-3xl px-4 py-3 text-left transition-shadow hover:shadow-md"
          >
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center text-sky-600">
              <Calendar className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-base font-semibold text-slate-900">{t("calendar.trigger")}</span>
              <span className="mt-0.5 block break-words text-sm leading-snug text-slate-700">{t("calendar.tapToView")}</span>
            </span>
          </button>
        </DrawerTrigger>
        <DrawerContent className="max-h-[70vh]">
          <DrawerHeader>
            <DrawerTitle>{t("calendar.drawerTitle")}</DrawerTitle>
            <DrawerDescription>
              {t("calendar.drawerDescription")}
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-2 overflow-y-auto px-4 pb-6">
            {loading ? (
              <p className="text-sm text-muted-foreground">{t("calendar.loading", { defaultValue: "Loading…" })}</p>
            ) : events.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("calendar.noEvents")}</p>
            ) : (
              events.map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border glass-slate p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{e.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {e.allDay ? t("calendar.allDay") : `${toHHMM(e.start)} – ${toHHMM(e.end)}`}
                      {e.location ? ` · ${e.location}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setPicked(e);
                      setOpen(false);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </DrawerContent>
      </Drawer>

      {picked ? (
        <InjectionModal
          event={picked}
          concepts={concepts}
          planDate={planDate}
          onClose={() => setPicked(null)}
          onInject={async (payload) => {
            const accessToken = await getFreshAccessToken();
            if (!accessToken) throw new Error("admin-auth-required");
            await inject({ data: { accessToken, ...payload } });
            toast.success("Event added — re-planning the day");
            setPicked(null);
          }}
        />
      ) : null}
    </>
  );
}

function InjectionModal({
  event,
  concepts,
  planDate,
  onClose,
  onInject,
}: {
  event: CalendarEvent;
  concepts: Concept[];
  planDate: string;
  onClose: () => void;
  onInject: (payload: {
    planDate: string;
    startTime: string | null;
    endTime: string | null;
    title: string;
    notes: string | null;
    daySegment: DaySegment;
    energyImpact: "charge" | "drain" | "neutral" | null;
    cognitiveLoad: 1 | 2 | 3 | null;
    requiresTransitionSupport: boolean;
    hyperfocusRisk: boolean;
    saveAsConcept: boolean;
    locationId: string | null;
  }) => Promise<void>;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [conceptId, setConceptId] = useState<string>("");
  const [title, setTitle] = useState(event.title);
  const [startTime, setStartTime] = useState(event.allDay ? "09:00" : toHHMM(event.start));
  const [endTime, setEndTime] = useState(event.allDay ? "10:00" : toHHMM(event.end));
  const [notes, setNotes] = useState(event.description ?? "");
  const [cognitiveLoad, setCognitiveLoad] = useState<1 | 2 | 3>(2);
  const [energyImpact, setEnergyImpact] = useState<"charge" | "drain" | "neutral">("neutral");
  const [requiresTransition, setRequiresTransition] = useState(false);
  const [hyperfocus, setHyperfocus] = useState(false);
  const [saveAsConcept, setSaveAsConcept] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : null)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Inject calendar event {step === 1 ? "(1/2 · metadata)" : "(2/2 · save & re-plan)"}
          </DialogTitle>
          <DialogDescription>
            {step === 1
              ? "Map to an existing activity or define new metadata."
              : "Save and re-plan the rest of the day around this anchor."}
          </DialogDescription>
        </DialogHeader>

        {step === 1 ? (
          <div className="space-y-3">
            <div>
              <Label className="text-sm">Map to existing activity</Label>
              <Select value={conceptId} onValueChange={setConceptId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pick an activity (optional)" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="__none__">— None (custom event) —</SelectItem>
                  {concepts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm">Title</Label>
              <SmartInput value={title} onChange={setTitle} title="Title" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-sm">Start</Label>
                <NumberDrawerField
                  variant="time"
                  value={startTime}
                  onChange={(next) => setStartTime(typeof next === "string" ? next : "")}
                  clearable={false}
                />
              </div>
              <div>
                <Label className="text-sm">End</Label>
                <NumberDrawerField
                  variant="time"
                  value={endTime}
                  onChange={(next) => setEndTime(typeof next === "string" ? next : "")}
                  clearable={false}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-sm">Cognitive load (1–3)</Label>
                <Select
                  value={String(cognitiveLoad)}
                  onValueChange={(v) => setCognitiveLoad(Number(v) as 1 | 2 | 3)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 · low</SelectItem>
                    <SelectItem value="2">2 · medium</SelectItem>
                    <SelectItem value="3">3 · high</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-sm">Energy impact</Label>
                <Select value={energyImpact} onValueChange={(v) => setEnergyImpact(v as never)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="charge">Charge</SelectItem>
                    <SelectItem value="neutral">Neutral</SelectItem>
                    <SelectItem value="drain">Drain</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={requiresTransition}
                onCheckedChange={(v) => setRequiresTransition(Boolean(v))}
              />
              Requires transition support
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={hyperfocus} onCheckedChange={(v) => setHyperfocus(Boolean(v))} />
              Hyperfocus risk
            </label>
            <div>
              <Label className="text-sm">Notes</Label>
              <TextDrawerField
                value={notes}
                onChange={setNotes}
                title="Notes"
                placeholder="Notes"
                maxLength={2000}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="rounded-lg bg-muted/40 p-3 text-sm">
              <strong>{title}</strong> — {startTime}–{endTime}
              <br />
              Load {cognitiveLoad} · {energyImpact}
              {requiresTransition ? " · transition support" : ""}
              {hyperfocus ? " · hyperfocus risk" : ""}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={saveAsConcept}
                onCheckedChange={(v) => setSaveAsConcept(Boolean(v))}
              />
              Save as standard activity (reuse next time)
            </label>
            <p className="text-sm text-muted-foreground">
              The day will be re-planned around this locked anchor.
            </p>
          </div>
        )}

        <DialogFooter>
          {step === 1 ? (
            <>
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={() => setStep(2)} disabled={!title.trim()}>
                Next
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setStep(1)} disabled={busy}>
                Back
              </Button>
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const useConcept = conceptId && conceptId !== "__none__";
                    await onInject({
                      planDate,
                      startTime,
                      endTime,
                      title: title.trim(),
                      notes: notes.trim() || null,
                      daySegment: pickSegment(startTime),
                      energyImpact: useConcept ? null : energyImpact,
                      cognitiveLoad: useConcept ? null : cognitiveLoad,
                      requiresTransitionSupport: requiresTransition,
                      hyperfocusRisk: hyperfocus,
                      saveAsConcept: !useConcept && saveAsConcept,
                      locationId: null,
                    });
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Inject failed");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Save & Re-plan
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
