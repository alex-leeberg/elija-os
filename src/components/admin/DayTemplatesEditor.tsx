import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { CreateActivityDrawer } from "@/components/admin/CreateActivityDrawer";
import {
  deleteDayTemplateFn,
  duplicateDayTemplateFn,
  extractDayTemplateFn,
  listDayTemplatesFn,
  listFamilyConceptsForPickerFn,
  upsertDayTemplateFn,
} from "@/server/dayTemplates.functions";

type BlockKind =
  | "routine" | "meal" | "transition" | "therapy" | "school" | "free" | "sleep" | "other";

type Block = {
  startTime: string;
  endTime: string;
  title: string;
  notes: string;
  blockKind: BlockKind;
  activityConceptId: string | null;
};

type Template = {
  id: string | null;
  name: string;
  description: string;
  defaultWeekdays: string[];
  isActive: boolean;
  blocks: Block[];
};

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;


const EMPTY_BLOCK: Block = {
  startTime: "08:00",
  endTime: "",
  title: "",
  notes: "",
  blockKind: "routine",
  activityConceptId: null,
};
const EMPTY: Template = {
  id: null,
  name: "",
  description: "",
  defaultWeekdays: [],
  isActive: true,
  blocks: [EMPTY_BLOCK],
};

export function DayTemplatesEditor({
  getAccessToken,
}: {
  getAccessToken: () => Promise<string>;
}) {
  const listFn = useServerFn(listDayTemplatesFn);
  const upsertFn = useServerFn(upsertDayTemplateFn);
  const deleteFn = useServerFn(deleteDayTemplateFn);
  const duplicateFn = useServerFn(duplicateDayTemplateFn);
  const extractFn = useServerFn(extractDayTemplateFn);
  const listConceptsFn = useServerFn(listFamilyConceptsForPickerFn);

  const [list, setList] = useState<Template[]>([]);
  const [extractText, setExtractText] = useState("");
  const [extractBusy, setExtractBusy] = useState(false);
  const [concepts, setConcepts] = useState<Array<{ id: string; label: string }>>([]);
  const [draftConceptIds, setDraftConceptIds] = useState<Array<string | null>>([]);
  const [extracted, setExtracted] = useState<
    Array<Block & { conceptId: string | null; needsMapping: boolean }>
  >([]);
  const [draft, setDraft] = useState<Template>(EMPTY);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");
  const [message, setMessage] = useState("");
  const [createTarget, setCreateTarget] = useState<
    | { kind: "extracted"; index: number; defaultLabel: string }
    | { kind: "draft"; index: number; defaultLabel: string }
    | null
  >(null);

  async function loadConcepts() {
    try {
      const token = await getAccessToken();
      const items = (await listConceptsFn({ data: { accessToken: token } })) as Array<{
        id: string;
        label: string;
      }>;
      setConcepts(items);
    } catch {
      /* non-fatal */
    }
  }

  useEffect(() => {
    loadConcepts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    const token = await getAccessToken();
    const data = (await listFn({ data: { accessToken: token } })) as Array<{
      id: string;
      name: string;
      description: string | null;
      defaultWeekdays: string;
      isActive: boolean;
      blocks: Array<{
        startTime: string;
        endTime: string | null;
        title: string;
        notes: string | null;
        blockKind: BlockKind;
        activityConceptId: string | null;
      }>;
    }>;
    setList(
      data.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description ?? "",
        defaultWeekdays: t.defaultWeekdays ? t.defaultWeekdays.split(",").filter(Boolean) : [],
        isActive: t.isActive,
        blocks: t.blocks.map((b) => ({
          startTime: b.startTime,
          endTime: b.endTime ?? "",
          title: b.title,
          notes: b.notes ?? "",
          blockKind: b.blockKind,
          activityConceptId: b.activityConceptId ?? null,
        })),
      })),
    );
    setStatus("idle");
  }

  useEffect(() => {
    refresh().catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    setStatus("saving");
    setMessage("");
    try {
      const token = await getAccessToken();
      await upsertFn({
        data: {
          accessToken: token,
          id: draft.id,
          name: draft.name.trim() || "Template",
          description: draft.description || null,
          defaultWeekdays: draft.defaultWeekdays.join(","),
          isActive: draft.isActive,
          blocks: draft.blocks
            .map((b, idx) => ({ block: b, conceptId: draftConceptIds[idx] ?? b.activityConceptId ?? null }))
            .filter(({ block }) => block.title.trim() && block.startTime)
            .map(({ block, conceptId }) => ({
              startTime: block.startTime,
              endTime: block.endTime || null,
              title: block.title,
              notes: block.notes || null,
              blockKind: block.blockKind,
              activityConceptId: conceptId,
            })),
        },
      });
      setDraft(EMPTY);
      setDraftConceptIds([]);
      await refresh();
      setMessage("Template saved.");
    } catch {
      setMessage("Could not save.");
      setStatus("error");
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this template?")) return;
    const token = await getAccessToken();
    await deleteFn({ data: { accessToken: token, id } });
    if (draft.id === id) setDraft(EMPTY);
    await refresh();
  }

  function moveBlock(idx: number, dir: -1 | 1) {
    setDraft((d) => {
      const next = [...d.blocks];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return d;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...d, blocks: next };
    });
    setDraftConceptIds((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= Math.max(next.length, draft.blocks.length)) return prev;
      [next[idx], next[target]] = [next[target] ?? null, next[idx] ?? null];
      return next;
    });
  }

  return (
    <section className="space-y-6">
      <ul className="space-y-3">
        {list.map((t) => (
          <li key={t.id ?? "new"} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {t.name}{" "}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {t.defaultWeekdays.join(", ") || "—"} · {t.blocks.length} blocks
                  </span>
                </p>
                {t.description ? (
                  <p className="mt-1 text-xs text-muted-foreground">{t.description}</p>
                ) : null}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraft({ ...t });
                    setDraftConceptIds(t.blocks.map((b) => b.activityConceptId ?? null));
                  }}
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold hover:bg-accent"
                >
                  Edit
                </button>
                {t.id ? (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const token = await getAccessToken();
                          await duplicateFn({ data: { accessToken: token, id: t.id! } });
                          await refresh();
                          toast.success("Template duplicated");
                        } catch {
                          toast.error("Could not duplicate");
                        }
                      }}
                      className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold hover:bg-accent"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(t.id!)}
                      className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
                    >
                      Remove
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          </li>
        ))}
        {list.length === 0 && status !== "loading" ? (
          <li className="text-sm text-muted-foreground">No templates yet — add one below.</li>
        ) : null}
      </ul>

      <div className="space-y-3 rounded-3xl border border-primary/30 bg-card p-5">
        <p className="text-sm font-semibold">AI Extract — paste a routine, get blocks</p>
        <textarea
          value={extractText}
          onChange={(e) => setExtractText(e.target.value)}
          rows={4}
          placeholder="Paste a day routine (any format)…"
          className="w-full rounded-xl border border-border bg-background p-3 text-sm"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={extractBusy || !extractText.trim()}
            onClick={async () => {
              setExtractBusy(true);
              try {
                const token = await getAccessToken();
                const [res, conceptList] = await Promise.all([
                  extractFn({ data: { accessToken: token, rawText: extractText } }) as Promise<{
                    blocks: Array<{
                      startTime: string;
                      endTime: string | null;
                      title: string;
                      blockKind: BlockKind;
                      notes: string | null;
                      conceptId: string | null;
                      needsMapping: boolean;
                    }>;
                  }>,
                  listConceptsFn({ data: { accessToken: token } }) as Promise<
                    Array<{ id: string; label: string }>
                  >,
                ]);
                setConcepts(conceptList);
                setExtracted(
                  res.blocks.map((b) => ({
                    startTime: b.startTime,
                    endTime: b.endTime ?? "",
                    title: b.title,
                    notes: b.notes ?? "",
                    blockKind: b.blockKind,
                    activityConceptId: b.conceptId ?? null,
                    conceptId: b.conceptId,
                    needsMapping: b.needsMapping,
                  })),
                );
                toast.success(`Extracted ${res.blocks.length} blocks`);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Extract failed");
              } finally {
                setExtractBusy(false);
              }
            }}
            className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {extractBusy ? "Extracting…" : "AI Extract"}
          </button>
          {extracted.length > 0 ? (() => {
            const unmappedCount = extracted.filter((b) => b.needsMapping && !b.conceptId).length;
            const hasBlocking = unmappedCount > 0;
            return (
              <button
                type="button"
                disabled={hasBlocking}
                className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => {
                  setDraft((d) => ({
                    ...d,
                    blocks: extracted.map((b) => ({
                      startTime: b.startTime,
                      endTime: b.endTime,
                      title: b.title,
                      notes: b.notes,
                      blockKind: b.blockKind,
                      activityConceptId: b.conceptId ?? null,
                    })),
                  }));
                  setDraftConceptIds(extracted.map((b) => b.conceptId ?? null));
                  setExtracted([]);
                  setExtractText("");
                  toast.success("Loaded into editor — review and save");
                }}
              >
                {hasBlocking
                  ? `Map remaining ${unmappedCount} block${unmappedCount === 1 ? "" : "s"} to load`
                  : "Load into editor"}
              </button>
            );
          })() : null}
        </div>
        {extracted.length > 0 ? (
          <ul className="space-y-1.5">
            {extracted.map((b, idx) => (
              <li
                key={idx}
                className={`rounded-lg border p-2 text-xs ${
                  b.needsMapping && !b.conceptId
                    ? "border-destructive/60 bg-destructive/5"
                    : "border-border bg-background"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {b.startTime}{b.endTime ? `–${b.endTime}` : ""}
                  </span>
                  <span className="flex-1 truncate font-medium">{b.title}</span>
                  <button
                    type="button"
                    aria-label="Remove block"
                    onClick={() =>
                      setExtracted((arr) => arr.filter((_, i) => i !== idx))
                    }
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {b.needsMapping ? (
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-[10px] text-destructive">Map to activity:</span>
                    <select
                      value={b.conceptId ?? ""}
                      onChange={(e) =>
                        setExtracted((arr) =>
                          arr.map((x, i) =>
                            i === idx ? { ...x, conceptId: e.target.value || null } : x,
                          ),
                        )
                      }
                      className="h-7 flex-1 rounded border border-border bg-background px-1 text-[11px]"
                    >
                      <option value="">— Select Activity —</option>
                      {concepts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setCreateTarget({ kind: "extracted", index: idx, defaultLabel: b.title })
                      }
                      className="rounded border border-primary/40 bg-primary/10 px-2 text-[11px] font-semibold text-primary hover:bg-primary/20"
                    >
                      + Create
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="space-y-4 rounded-3xl border border-dashed border-border bg-card p-6 text-card-foreground">
        <p className="text-sm font-semibold">{draft.id ? "Edit template" : "New template"}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            Name
            <input
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value.slice(0, 80) }))}
              placeholder="Standard Monday"
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            Description
            <input
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value.slice(0, 200) }))}
              className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((wd) => {
            const active = draft.defaultWeekdays.includes(wd);
            return (
              <button
                key={wd}
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    defaultWeekdays: active
                      ? d.defaultWeekdays.filter((x) => x !== wd)
                      : [...d.defaultWeekdays, wd],
                  }))
                }
                className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-accent"
                }`}
              >
                {wd}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          {draft.blocks.map((b, idx) => (
            <div
              key={idx}
              className="space-y-2 rounded-xl border border-border bg-background p-2"
            >
              <div className="grid items-center gap-2 sm:grid-cols-[80px_80px_1fr_auto]">
              <NumberDrawerField
                variant="time"
                value={b.startTime || null}
                onChange={(v) =>
                  setDraft((d) => {
                    const next = [...d.blocks];
                    next[idx] = { ...next[idx], startTime: (v as string) ?? "" };
                    return { ...d, blocks: next };
                  })
                }
                triggerClassName="h-9 w-[80px]"
              />
              <NumberDrawerField
                variant="time"
                value={b.endTime || null}
                minTime={b.startTime || undefined}
                onChange={(v) =>
                  setDraft((d) => {
                    const next = [...d.blocks];
                    next[idx] = { ...next[idx], endTime: (v as string) ?? "" };
                    return { ...d, blocks: next };
                  })
                }
                triggerClassName="h-9 w-[80px]"
              />
              <input
                value={b.title}
                placeholder="Morning routine"
                onChange={(e) =>
                  setDraft((d) => {
                    const next = [...d.blocks];
                    next[idx] = { ...next[idx], title: e.target.value.slice(0, 120) };
                    return { ...d, blocks: next };
                  })
                }
                className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
              />
              <div className="flex gap-1">
                <button type="button" onClick={() => moveBlock(idx, -1)} className="rounded border border-border px-2 text-xs">↑</button>
                <button type="button" onClick={() => moveBlock(idx, 1)} className="rounded border border-border px-2 text-xs">↓</button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft((d) => ({ ...d, blocks: d.blocks.filter((_, i) => i !== idx) }));
                    setDraftConceptIds((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  className="rounded border border-border px-2 text-xs text-destructive"
                >
                  ✕
                </button>
              </div>
              </div>
              <div className="flex items-center gap-2 pl-1">
                <span className="text-[10px] uppercase text-muted-foreground">Activity:</span>
                <select
                  value={draftConceptIds[idx] ?? ""}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "__create__") {
                      setCreateTarget({
                        kind: "draft",
                        index: idx,
                        defaultLabel: b.title,
                      });
                      return;
                    }
                    setDraftConceptIds((prev) => {
                      const next = [...prev];
                      next[idx] = value || null;
                      return next;
                    });
                  }}
                  className="h-7 flex-1 rounded border border-border bg-background px-1 text-[11px]"
                >
                  <option value="">— None —</option>
                  {concepts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value="__create__">+ Create new activity…</option>
                </select>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              setDraft((d) => ({ ...d, blocks: [...d.blocks, { ...EMPTY_BLOCK }] }));
              setDraftConceptIds((prev) => [...prev, null]);
            }}
            className="rounded-full border border-dashed border-border bg-background px-3 py-1 text-xs font-semibold hover:bg-accent"
          >
            + Add block
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={save}
            disabled={status === "saving"}
            className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {draft.id ? "Save changes" : "Create template"}
          </button>
          {draft.id ? (
            <button
              type="button"
              onClick={() => setDraft(EMPTY)}
              className="rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold hover:bg-accent"
            >
              Cancel edit
            </button>
          ) : null}
          <p className={`text-xs ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
            {message}
          </p>
        </div>
      </div>

      <CreateActivityDrawer
        open={createTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCreateTarget(null);
        }}
        getAccessToken={getAccessToken}
        defaultLabel={createTarget?.defaultLabel}
        onCreated={(concept) => {
          setConcepts((prev) =>
            prev.some((c) => c.id === concept.id) ? prev : [...prev, concept],
          );
          if (!createTarget) return;
          if (createTarget.kind === "extracted") {
            setExtracted((arr) =>
              arr.map((x, i) =>
                i === createTarget.index
                  ? { ...x, conceptId: concept.id, needsMapping: false }
                  : x,
              ),
            );
          } else {
            setDraftConceptIds((prev) => {
              const next = [...prev];
              next[createTarget.index] = concept.id;
              return next;
            });
          }
          // Refresh in background to surface other recent additions.
          loadConcepts();
        }}
      />
    </section>
  );
}
