/**
 * Phase 7.2 — PeoplePanel
 *
 * Surfaces the people the bear has learned about for this family:
 *  - last 14 days of social_interactions joined to social_contacts
 *  - grouped by contact, ordered by recency
 *  - shows outcome chips (positive / neutral / dysregulating)
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Users } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  occurred_on: string;
  outcome: "positive" | "neutral" | "dysregulating" | string;
  evidence: string | null;
  contact_id: string;
  social_contacts: { display_name: string; relationship: string | null } | null;
};

export function PeoplePanel() {
  const { t } = useTranslation(["settings"]);
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const since = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
    void supabase
      .from("social_interactions")
      .select(
        "id, occurred_on, outcome, evidence, contact_id, social_contacts(display_name, relationship)",
      )
      .gte("occurred_on", since)
      .order("occurred_on", { ascending: false })
      .limit(200)
      .then(({ data }) => {
        if (cancelled) return;
        setRows((data ?? []) as Row[]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const grouped = useMemo(() => {
    const m = new Map<string, { name: string; relationship: string | null; items: Row[] }>();
    for (const r of rows ?? []) {
      const key = r.contact_id;
      const name = r.social_contacts?.display_name ?? "—";
      const cur = m.get(key) ?? {
        name,
        relationship: r.social_contacts?.relationship ?? null,
        items: [],
      };
      cur.items.push(r);
      m.set(key, cur);
    }
    return Array.from(m.entries()).sort((a, b) =>
      a[1].items[0].occurred_on < b[1].items[0].occurred_on ? 1 : -1,
    );
  }, [rows]);

  return (
    <section className="rounded-3xl border border-border glass-slate p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Users className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            {t("settings:agent.people.title")}
          </h3>
          <p className="text-sm text-muted-foreground">{t("settings:agent.people.subtitle")}</p>
        </div>
      </div>

      {!rows ? null : grouped.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border bg-background/60 p-3 text-sm text-muted-foreground">
          {t("settings:agent.people.empty")}
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {grouped.map(([id, g]) => {
            const last = g.items[0];
            return (
              <li key={id} className="rounded-xl border border-border bg-background/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">{g.name}</div>
                    {g.relationship ? (
                      <div className="text-sm text-muted-foreground truncate">{g.relationship}</div>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-sm",
                      last.outcome === "positive" && "bg-emerald-500/15 text-emerald-700",
                      last.outcome === "neutral" && "bg-muted text-muted-foreground",
                      last.outcome === "dysregulating" && "bg-amber-500/15 text-amber-700",
                    )}
                  >
                    {t(`settings:agent.people.outcome.${last.outcome}`, {
                      defaultValue: last.outcome,
                    })}
                  </span>
                </div>
                {last.evidence ? (
                  <p className="mt-1 text-sm leading-5 text-muted-foreground line-clamp-2">
                    {last.evidence}
                  </p>
                ) : null}
                <div className="mt-1 text-sm text-muted-foreground">{last.occurred_on}</div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
