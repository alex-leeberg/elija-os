/**
 * Epic 9.14 — Personal notes for a medical document.
 * Persists to documents_registry.metadata.personal_notes (debounced).
 * Supports Markdown editing + rendered preview (react-markdown + GFM).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Eye, Loader2, Maximize2, Minimize2, Pencil } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Button } from "@/components/ui/button";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { cn } from "@/lib/utils";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { saveDocumentPersonalNotesFn } from "@/server/medicalDocuments.functions";

type Props = {
  documentId: string;
  initialNotes: string | null;
  className?: string;
};

export function DocumentNotes({ documentId, initialNotes, className }: Props) {
  const save = useServerFn(saveDocumentPersonalNotesFn);
  const [value, setValue] = useState(initialNotes ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  // Default to preview when there is content to read.
  const [mode, setMode] = useState<"edit" | "preview">(
    (initialNotes ?? "").trim().length > 0 ? "preview" : "edit",
  );
  const lastSavedRef = useRef<string>(initialNotes ?? "");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset when document changes.
  useEffect(() => {
    setValue(initialNotes ?? "");
    lastSavedRef.current = initialNotes ?? "";
    setStatus("idle");
    setMode((initialNotes ?? "").trim().length > 0 ? "preview" : "edit");
  }, [documentId, initialNotes]);

  const flush = useCallback(
    async (text: string) => {
      if (text === lastSavedRef.current) return;
      setStatus("saving");
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("admin-auth-required");
        await save({ data: { accessToken, documentId, notes: text } });
        lastSavedRef.current = text;
        setStatus("saved");
        setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 1500);
      } catch {
        setStatus("error");
      }
    },
    [save, documentId],
  );

  function handleChange(next: string) {
    setValue(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void flush(next), 800);
  }

  // Flush on unmount / doc change.
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (value !== lastSavedRef.current) void flush(value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* no-op */
    }
  }

  function insertCheckbox() {
    const prefix = value.length === 0 || value.endsWith("\n") ? "" : "\n";
    const next = `${value}${prefix}- [ ] `;
    setValue(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void flush(next), 800);
  }

  const editor = (
    <div className={cn("flex flex-col gap-2", fullscreen ? "h-full" : "", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h4 className="text-sm font-semibold text-foreground">Persönliche Notizen</h4>
          <span className="text-xs text-muted-foreground">
            {status === "saving" && (
              <span className="inline-flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" /> Speichern…
              </span>
            )}
            {status === "saved" && <span className="text-emerald-600">Gespeichert</span>}
            {status === "error" && <span className="text-destructive">Fehler</span>}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={mode === "preview" ? "secondary" : "ghost"}
            className="h-7 gap-1.5 px-2 text-xs"
            onClick={() => setMode((m) => (m === "edit" ? "preview" : "edit"))}
            aria-label={mode === "edit" ? "Vorschau" : "Bearbeiten"}
          >
            {mode === "edit" ? (
              <>
                <Eye className="h-3.5 w-3.5" /> Vorschau
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" /> Bearbeiten
              </>
            )}
          </Button>
          {mode === "edit" ? (
            <Button type="button" size="sm" variant="ghost" onClick={insertCheckbox} className="h-7 px-2 text-xs">
              ☐ To-Do
            </Button>
          ) : null}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={handleCopy}
            aria-label="Notizen kopieren (Markdown)"
            title="Markdown kopieren"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={() => setFullscreen((v) => !v)}
            aria-label={fullscreen ? "Vollbild verlassen" : "Vollbild"}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>
      {mode === "edit" ? (
        <TextDrawerField
          value={value}
          onChange={handleChange}
          title="Persönliche Notizen"
          placeholder="Eigene Notizen, Fragen an den Arzt, To-Dos … (Markdown wird unterstützt)"
          triggerClassName={cn(
            "font-mono text-sm leading-6",
            fullscreen ? "min-h-0 flex-1 items-start" : "min-h-[120px] items-start",
          )}
        />
      ) : (
        <div
          className={cn(
            "prose prose-sm dark:prose-invert max-w-none rounded-md border border-border bg-card px-3 py-2 text-sm leading-6 text-foreground",
            "prose-headings:font-semibold prose-a:text-primary",
            fullscreen ? "min-h-0 flex-1 overflow-y-auto" : "min-h-[120px]",
          )}
          onDoubleClick={() => setMode("edit")}
        >
          {value.trim() ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
          ) : (
            <p className="italic text-muted-foreground">
              Noch keine Notizen. Auf „Bearbeiten“ klicken, um zu beginnen.
            </p>
          )}
        </div>
      )}
    </div>
  );

  if (!fullscreen) return editor;

  return (
    <div className="fixed inset-0 z-[80] flex flex-col gap-2 bg-background p-4">
      {editor}
    </div>
  );
}
