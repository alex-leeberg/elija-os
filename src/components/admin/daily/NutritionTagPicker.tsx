import { useState } from "react";
import { Apple, Plus, Sparkles, Trash2, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { cn } from "@/lib/utils";

import { SaveFeedbackBadge, type SaveFeedbackState } from "./SaveFeedbackBadge";
import { SmartInput } from "@/components/ui/smart-input";

export type NutritionTagOption = {
  id: string;
  tagKey: string;
  label: string;
  category: string | null;
  defaultUnit: string | null;
};

export type NutritionLoggedEntry = {
  id: string;
  tagKey: string;
  label: string;
  amount: number | null;
  unit: string | null;
  createdBy: string;
  createdByName: string | null;
  isOwn: boolean;
};

export type NutritionTagPickerProps = {
  tags: NutritionTagOption[];
  loggedEntries: NutritionLoggedEntry[];
  feedbackState: SaveFeedbackState;
  viewerName?: string | null;
  viewerAvatarUrl?: string | null;
  onAdd: (input: { tagKey: string; amount: number | null; unit: string | null }) => void;
  onRemove?: (entryId: string) => void;
  onCreateCustomTag?: (input: {
    label: string;
    category: string | null;
    defaultUnit: string | null;
  }) => Promise<void> | void;
  onBearHoldComplete?: () => void;
  className?: string;
};

/**
 * Per-item nutrition picker. Tap a tag to add it; an inline amount/unit
 * editor appears for the just-added item. Existing entries are listed below
 * with admin attribution; the viewer can remove their own.
 */
export function NutritionTagPicker({
  tags,
  loggedEntries,
  feedbackState,
  viewerName,
  viewerAvatarUrl,
  onAdd,
  onRemove,
  onCreateCustomTag,
  onBearHoldComplete,
  className,
}: NutritionTagPickerProps) {
  const [pendingTag, setPendingTag] = useState<NutritionTagOption | null>(null);
  const [pendingAmount, setPendingAmount] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [customLabel, setCustomLabel] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [customUnit, setCustomUnit] = useState("");
  const [customSaving, setCustomSaving] = useState(false);

  async function handleCreateCustom() {
    if (!onCreateCustomTag) return;
    const label = customLabel.trim();
    if (!label) return;
    setCustomSaving(true);
    try {
      await onCreateCustomTag({
        label,
        category: customCategory.trim() || null,
        defaultUnit: customUnit.trim() || null,
      });
      setCustomLabel("");
      setCustomCategory("");
      setCustomUnit("");
      setCustomOpen(false);
    } catch (err) {
      console.error("[nutrition-picker] create custom failed", err);
    } finally {
      setCustomSaving(false);
    }
  }


  const grouped = tags.reduce<Record<string, NutritionTagOption[]>>((acc, tag) => {
    const key = tag.category || "Other";
    (acc[key] ??= []).push(tag);
    return acc;
  }, {});

  function commit() {
    if (!pendingTag) return;
    const amt = pendingAmount.trim() ? Number(pendingAmount) : null;
    onAdd({
      tagKey: pendingTag.tagKey,
      amount: Number.isFinite(amt) ? (amt as number | null) : null,
      unit: pendingTag.defaultUnit,
    });
    setPendingTag(null);
    setPendingAmount("");
  }

  return (
    <section
      className={cn(
        "rounded-2xl border border-border glass-slate p-4 text-card-foreground shadow-sm",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Apple className="h-4 w-4" aria-hidden /> Nutrition
        </h3>
        <SaveFeedbackBadge
          state={feedbackState}
          adminName={viewerName}
          adminAvatarUrl={viewerAvatarUrl}
          onBearHoldComplete={onBearHoldComplete}
        />
      </header>

      {pendingTag ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-2">
          <span className="flex-1 text-sm font-medium">{pendingTag.label}</span>
          <NumberDrawerField
            variant="integer"
            value={pendingAmount === "" ? null : Number(pendingAmount)}
            onChange={(v) => setPendingAmount(v == null ? "" : String(v))}
            unit={pendingTag.defaultUnit ?? undefined}
            min={0}
            max={2000}
            step={1}
            placeholder="amount"
            triggerClassName="h-8 w-32"
          />
          {pendingTag.defaultUnit ? (
            <span className="text-sm text-muted-foreground">{pendingTag.defaultUnit}</span>
          ) : null}
          <Button size="sm" className="h-8" onClick={commit}>
            Add
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0"
            onClick={() => {
              setPendingTag(null);
              setPendingAmount("");
            }}
            aria-label="Cancel"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : null}

      <div className="mt-3 space-y-3">
        {Object.entries(grouped).map(([category, list]) => (
          <div key={category}>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {category}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {list.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => setPendingTag(tag)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <Plus className="h-3 w-3" />
                  {tag.label}
                </button>
              ))}
            </div>
          </div>
        ))}

        {onCreateCustomTag ? (
          <div>
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              className="inline-flex items-center gap-1 rounded-2xl border border-dashed border-border bg-background/60 px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Eigenen Tag anlegen
            </button>
          </div>
        ) : null}
      </div>

      <Drawer open={customOpen} onOpenChange={setCustomOpen}>
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="px-4 pb-2 pt-2 sm:px-6">
            <DrawerTitle>Neuer Nutrition-Tag</DrawerTitle>
            <DrawerDescription>
              Erstelle einen eigenen Tag — z. B. „Smoothie", „Suppe".
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-3 px-6 pb-4">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Name
              <SmartInput
                value={customLabel}
                onChange={setCustomLabel}
                placeholder="z. B. Smoothie"
                title="Name"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Kategorie (optional)
              <SmartInput
                value={customCategory}
                onChange={setCustomCategory}
                placeholder="z. B. Getränk"
                title="Kategorie"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Standardeinheit (optional)
              <SmartInput
                value={customUnit}
                onChange={setCustomUnit}
                placeholder="z. B. ml"
                title="Standardeinheit"
              />
            </label>
          </div>
          <DrawerFooter className="px-4 pt-2 sm:px-6">
            <Button
              onClick={() => void handleCreateCustom()}
              disabled={customSaving || !customLabel.trim()}
            >
              {customSaving ? "Speichere…" : "Anlegen"}
            </Button>
            <Button variant="outline" onClick={() => setCustomOpen(false)}>
              Abbrechen
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
      {loggedEntries.length > 0 ? (
        <div className="mt-3 border-t border-border/60 pt-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Logged today
          </p>
          <ul className="flex flex-col gap-1">
            {loggedEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center gap-2 rounded-xl border border-border/60 bg-background px-2.5 py-1.5 text-sm"
              >
                <span className="flex-1 truncate font-medium text-foreground">{entry.label}</span>
                {entry.amount !== null ? (
                  <span className="shrink-0 text-muted-foreground">
                    {entry.amount}
                    {entry.unit ?? ""}
                  </span>
                ) : null}
                <span className="shrink-0 text-sm text-muted-foreground">
                  · {entry.createdByName ?? "?"}
                </span>
                {entry.isOwn && onRemove ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Archive ${entry.label}?`)) onRemove(entry.id);
                    }}
                    aria-label="Archive entry"
                    className="ml-1 rounded-full p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
