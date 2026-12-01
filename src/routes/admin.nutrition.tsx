import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { getAdminNutritionLogger, saveAdminNutritionLogger } from "@/server/adminDaily.functions";
import { MedicalDisclaimer } from "@/components/support/MedicalDisclaimer";

export const Route = createFileRoute("/admin/nutrition")({ component: AdminNutrition });

const today = () => new Date().toISOString().slice(0, 10);

type NutritionTag = {
  id: string;
  tagKey: string;
  label: string;
  category: string | null;
};

function AdminNutrition() {
  const getNutrition = useServerFn(getAdminNutritionLogger);
  const saveNutrition = useServerFn(saveAdminNutritionLogger);
  const [logDate] = useState(today);
  const [tags, setTags] = useState<NutritionTag[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [prefilled, setPrefilled] = useState(false);
  const [audit, setAudit] = useState<{ updatedAt: string | null; updatedByName: string | null } | null>(
    null,
  );
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">(
    "loading",
  );

  useEffect(() => {
    let isMounted = true;
    async function loadNutrition() {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await getNutrition({ data: { accessToken, logDate } });
        if (!isMounted) return;
        setTags(result.tags);
        setSelectedKeys(result.today.tagKeys);
        setAudit(result.today.audit);
        setPrefilled(result.prefilledFromYesterday);
        setStatus("idle");
      } catch {
        if (isMounted) setStatus("error");
      }
    }
    void loadNutrition();
    return () => {
      isMounted = false;
    };
  }, [getNutrition, logDate]);

  function toggleTag(tagKey: string) {
    setSelectedKeys((current) =>
      current.includes(tagKey) ? current.filter((key) => key !== tagKey) : [...current, tagKey],
    );
  }

  async function confirmLog() {
    setStatus("saving");
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      const result = await saveNutrition({ data: { accessToken, logDate, tagKeys: selectedKeys } });
      setTags(result.tags);
      setSelectedKeys(result.today.tagKeys);
      setAudit(result.today.audit);
      setPrefilled(false);
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1000);
    } catch {
      setStatus("error");
    }
  }

  const groupedTags = tags.reduce<Record<string, NutritionTag[]>>((groups, tag) => {
    const key = tag.category || "Other";
    groups[key] = [...(groups[key] ?? []), tag];
    return groups;
  }, {});

  return (
    <section className="rounded-[28px] border border-border glass-slate p-6 text-card-foreground shadow-sm">
      <div className="flex flex-col gap-2 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-normal">Nutrition</h2>
          <p className="mt-1 text-sm text-muted-foreground">Strict tag log for {logDate}.</p>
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
                  : prefilled
                    ? "Prefilled from yesterday"
                    : ""}
        </p>
      </div>

      <div className="mt-6 space-y-5">
        {Object.entries(groupedTags).map(([category, categoryTags]) => (
          <div key={category} className="rounded-[24px] border border-border bg-background p-4">
            <h3 className="text-sm font-semibold text-muted-foreground">{category}</h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {categoryTags.map((tag) => {
                const selected = selectedKeys.includes(tag.tagKey);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.tagKey)}
                    className={`flex min-h-14 items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground"
                    }`}
                    aria-pressed={selected}
                  >
                    <span>{tag.label}</span>
                    <span className="text-lg leading-none">{selected ? "✓" : "+"}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">{selectedKeys.length} selected</p>
        <button
          type="button"
          onClick={confirmLog}
          disabled={status === "saving" || status === "loading"}
          className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          Confirm
        </button>
      </div>
      <AuditFooter audit={audit} />
      <MedicalDisclaimer className="mt-4 px-0 pb-0 text-left" />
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
