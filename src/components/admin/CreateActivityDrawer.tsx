import { useServerFn } from "@tanstack/react-start";
import { requestContentTranslation } from "@/lib/i18n/requestTranslation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { listAdminLocations } from "@/server/adminLocations.functions";
import { createAdminActivityConcept } from "@/server/adminSymbols.functions";
import { listFamilyConceptsForPickerFn } from "@/server/dayTemplates.functions";
import { SmartInput } from "@/components/ui/smart-input";

export type CreatedConcept = { id: string; label: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  getAccessToken: () => Promise<string>;
  defaultLabel?: string;
  onCreated: (concept: CreatedConcept) => void;
  /** Extra classes for the sheet, e.g. a higher layer above the kid view. */
  contentClassName?: string;
};

const ENERGY = ["charge", "drain", "neutral"] as const;
const LOAD = [1, 2, 3] as const;

export function CreateActivityDrawer({
  open,
  onOpenChange,
  getAccessToken,
  defaultLabel,
  onCreated,
  contentClassName,
}: Props) {
  const createFn = useServerFn(createAdminActivityConcept);
  const listConceptsFn = useServerFn(listFamilyConceptsForPickerFn);
  const listLocationsFn = useServerFn(listAdminLocations);

  const [label, setLabel] = useState(defaultLabel ?? "");
  const [energyImpact, setEnergyImpact] =
    useState<(typeof ENERGY)[number] | "">("neutral");
  const [cognitiveLoadInt, setCognitiveLoadInt] = useState<1 | 2 | 3>(2);
  const [requiresTransitionSupport, setRequiresTransitionSupport] = useState(false);
  const [hyperfocusRisk, setHyperfocusRisk] = useState(false);
  const [locationId, setLocationId] = useState<string>("");
  const [locations, setLocations] = useState<Array<{ id: string; label: string }>>([]);
  const [defaultEstimatedDurationMinutes, setDefaultEstimatedDurationMinutes] = useState<string>("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLabel(defaultLabel ?? "");
    (async () => {
      try {
        const token = await getAccessToken();
        const res = (await listLocationsFn({ data: { accessToken: token } })) as {
          locations: Array<{ id: string; label: string }>;
        };
        setLocations(res.locations ?? []);
      } catch {
        /* non-fatal */
      }
    })();
  }, [open, defaultLabel, getAccessToken, listLocationsFn]);

  async function handleSave() {
    const trimmed = label.trim();
    if (!trimmed) {
      toast.error("Title is required");
      return;
    }
    setBusy(true);
    try {
      const token = await getAccessToken();
      // Snapshot existing concepts to diff after create.
      const before = (await listConceptsFn({ data: { accessToken: token } })) as Array<{
        id: string;
        label: string;
      }>;
      const beforeIds = new Set(before.map((c) => c.id));

      const estParsed = defaultEstimatedDurationMinutes.trim();
      const estValue =
        estParsed === ""
          ? null
          : Math.max(0, Math.min(1440, parseInt(estParsed, 10) || 0));

      requestContentTranslation(); // after the save below settles, the sweep translates it
      await createFn({
        data: {
          accessToken: token,
          label: trimmed,
          energyImpact: (energyImpact || null) as
            | "charge"
            | "drain"
            | "neutral"
            | null,
          cognitiveLoadInt,
          requiresTransitionSupport,
          hyperfocusRisk,
          locationId: locationId || null,
          defaultEstimatedDurationMinutes: estValue,
        },
      });

      const after = (await listConceptsFn({ data: { accessToken: token } })) as Array<{
        id: string;
        label: string;
      }>;
      const created =
        after.find((c) => !beforeIds.has(c.id)) ??
        after.find((c) => c.label.toLowerCase() === trimmed.toLowerCase());
      if (!created) {
        toast.error("Created, but could not auto-select. Please pick it manually.");
        onOpenChange(false);
        return;
      }
      onCreated({ id: created.id, label: created.label });
      toast.success("Activity created");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create activity");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={`w-full overflow-y-auto sm:max-w-md ${contentClassName ?? ""}`}>
        <SheetHeader>
          <SheetTitle>New activity</SheetTitle>
          <SheetDescription>
            Create an activity concept without leaving this view.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ca-label">Title</Label>
            <SmartInput
              id="ca-label"
              value={label}
              onChange={(next) => setLabel(next.slice(0, 120))}
              placeholder="Morning routine"
              title="Title"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Energy impact</Label>
            <div className="flex gap-2">
              {ENERGY.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEnergyImpact(e)}
                  className={`flex-1 rounded-full border px-3 py-1.5 text-sm font-semibold capitalize ${
                    energyImpact === e
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-accent"
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cognitive load</Label>
            <div className="flex gap-2">
              {LOAD.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCognitiveLoadInt(n)}
                  className={`flex-1 rounded-full border px-3 py-1.5 text-sm font-semibold ${
                    cognitiveLoadInt === n
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-accent"
                  }`}
                >
                  {n === 1 ? "Easy" : n === 2 ? "Medium" : "Hard"}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ca-loc">Location</Label>
            <select
              id="ca-loc"
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
            >
              <option value="">— None —</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ca-est">Estimated duration (min)</Label>
            <NumberDrawerField
              variant="duration"
              value={
                defaultEstimatedDurationMinutes === ""
                  ? null
                  : Number(defaultEstimatedDurationMinutes)
              }
              onChange={(v) =>
                setDefaultEstimatedDurationMinutes(v == null ? "" : String(v))
              }
              unit="Min"
              min={0}
              max={1440}
              step={5}
              placeholder="e.g. 15"
              triggerClassName="h-10 w-full"
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={requiresTransitionSupport}
              onChange={(e) => setRequiresTransitionSupport(e.target.checked)}
            />
            Requires transition support
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={hyperfocusRisk}
              onChange={(e) => setHyperfocusRisk(e.target.checked)}
            />
            Hyperfocus risk
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleSave} disabled={busy}>
              {busy ? "Creating…" : "Create activity"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
