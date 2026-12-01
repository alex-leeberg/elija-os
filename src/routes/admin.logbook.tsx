import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { getAdminDailyLogbook, saveAdminDailyLogbook } from "@/server/adminDaily.functions";
import { MedicalDisclaimer } from "@/components/support/MedicalDisclaimer";

export const Route = createFileRoute("/admin/logbook")({ component: AdminLogbook });

const today = () => new Date().toISOString().slice(0, 10);

function AdminLogbook() {
  const getLogbook = useServerFn(getAdminDailyLogbook);
  const saveLogbook = useServerFn(saveAdminDailyLogbook);
  const [entryDate] = useState(today);
  const [sleepRating, setSleepRating] = useState<number | null>(null);
  const [moodRating, setMoodRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [audit, setAudit] = useState<{ updatedAt: string | null; updatedByName: string | null } | null>(
    null,
  );
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">(
    "loading",
  );

  useEffect(() => {
    let isMounted = true;
    async function loadEntry() {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await getLogbook({ data: { accessToken, entryDate } });
        if (!isMounted) return;
        setSleepRating(result.entry.sleepRating);
        setMoodRating(result.entry.moodRating);
        setNotes(result.entry.notes);
        setAudit(result.entry.audit);
        setStatus("idle");
      } catch {
        if (isMounted) setStatus("error");
      }
    }
    void loadEntry();
    return () => {
      isMounted = false;
    };
  }, [entryDate, getLogbook]);

  async function saveEntry() {
    if (!sleepRating || !moodRating) return;
    setStatus("saving");
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      const result = await saveLogbook({
        data: { accessToken, entryDate, sleepRating, moodRating, notes },
      });
      setSleepRating(result.entry.sleepRating);
      setMoodRating(result.entry.moodRating);
      setNotes(result.entry.notes);
      setAudit(result.entry.audit);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1000);
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="rounded-[28px] border border-border glass-slate p-6 text-card-foreground shadow-sm">
      <div className="flex flex-col gap-2 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-normal">Logbook</h2>
          <p className="mt-1 text-sm text-muted-foreground">Daily parent notes for {entryDate}.</p>
        </div>
        <p className="text-sm font-medium text-muted-foreground" aria-live="polite">
          {status === "loading"
            ? "Loading…"
            : status === "saving"
              ? "Saving…"
              : status === "saved"
                ? "Saved"
                : status === "error"
                  ? "Could not sync"
                  : ""}
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <RatingPicker label="Sleep" value={sleepRating} onChange={setSleepRating} />
        <RatingPicker label="Mood" value={moodRating} onChange={setMoodRating} />
      </div>

      <label className="mt-6 block text-sm font-semibold text-muted-foreground" htmlFor="notes">
        Notes
      </label>
      <textarea
        id="notes"
        value={notes}
        onChange={(event) => setNotes(event.target.value.slice(0, 2000))}
        rows={7}
        className="mt-2 w-full resize-none rounded-[22px] border border-border bg-background px-4 py-3 text-base leading-7 text-foreground outline-none transition-colors focus:border-primary"
      />

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={saveEntry}
          disabled={!sleepRating || !moodRating || status === "saving" || status === "loading"}
          className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          Confirm
        </button>
      </div>
      <AuditFooter audit={audit} />
      <MedicalDisclaimer className="mt-6 px-0 pb-0 text-left" />
    </section>
  );
}

function AuditFooter({ audit }: { audit: { updatedAt: string | null; updatedByName: string | null } | null }) {
  if (!audit?.updatedAt) return null;
  return (
    <p className="mt-5 border-t border-border/70 pt-4 text-sm text-muted-foreground">
      Last updated by {audit.updatedByName || "Unknown parent"} at{" "}
      {new Date(audit.updatedAt).toLocaleString()}
    </p>
  );
}

function RatingPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset className="rounded-[24px] border border-border bg-background p-4">
      <legend className="px-1 text-sm font-semibold text-muted-foreground">{label}</legend>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((rating) => (
          <button
            key={rating}
            type="button"
            onClick={() => onChange(rating)}
            className={`h-12 rounded-full border text-base font-semibold transition-colors ${
              value === rating
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground"
            }`}
            aria-pressed={value === rating}
          >
            {rating}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
