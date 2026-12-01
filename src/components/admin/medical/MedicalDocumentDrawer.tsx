import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { ExternalLink, Loader2, MessageSquarePlus, RefreshCw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  getMedicalDocumentBundleFn,
  listArchivedFutureItemsForDocumentFn,
} from "@/server/medicalDocuments.functions";
import { regenerateDocumentOcrFn } from "@/server/ocr.functions";
import { buildDocMention, PENDING_MENTION_KEY } from "@/lib/medical/docMentions";

import { TodoCardStack } from "./TodoCardStack";
import { DocumentNotes } from "./DocumentNotes";
import { DOC_CLOSED_EVENT } from "./MedicalDocumentDrawerProvider";

type Bundle = Awaited<ReturnType<typeof loadStub>>;
async function loadStub() {
  return null as unknown as {
    id: string;
    title: string;
    documentType: string | null;
    documentDate: string | null;
    storagePath: string;
    mimeType: string;
    signedPdfUrl: string | null;
    ocrText: string | null;
    driveWebLink: string | null;
    summary: string | null;
    tags: string[];
    personalNotes: string | null;
    futureItems: Array<Parameters<typeof TodoCardStack>[0]["item"]>;
  };
}

type Props = {
  documentId: string | null;
  activeDate?: string | null;
  onClose: () => void;
  /**
   * Read-only mode (PO mandate): hides every mutating affordance so opening
   * a historical letter from the Somatogram detail drawer never triggers
   * agent side-effects (no Regenerate OCR, no Todo editing, no Notes write,
   * no chat-mention dispatch). The Document tab stays fully visible.
   */
  readOnly?: boolean;
};

function isIOS() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

export function MedicalDocumentDrawer({ documentId, activeDate = null, onClose, readOnly = false }: Props) {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const fetchBundle = useServerFn(getMedicalDocumentBundleFn);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"document" | "todos" | "notes">("document");

  useEffect(() => {
    if (!documentId) {
      setBundle(null);
      setError(null);
      return;
    }
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await fetchBundle({ data: { accessToken, documentId } });
        if (active) setBundle(result as unknown as Bundle);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "load-failed");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [documentId, fetchBundle]);

  function handleMentionInChat() {
    if (!bundle) return;
    const mention = buildDocMention(bundle.id, bundle.title);
    try {
      sessionStorage.setItem(
        PENDING_MENTION_KEY,
        JSON.stringify({ documentId: bundle.id, title: bundle.title, mention, ts: Date.now() }),
      );
    } catch {
      /* no-op */
    }
    onClose();
    navigate({ to: "/admin/bear" });
  }

  const open = !!documentId;

  return (
    <Drawer open={open} onOpenChange={(v) => !v && onClose()}>
      <DrawerContent className="max-h-[92dvh]">
        <DrawerHeader className="flex flex-row items-start justify-between gap-3 px-4 pb-2 pt-2">
          <div className="min-w-0">
            <DrawerTitle className="truncate text-base">
              {bundle?.title ?? (loading ? "Lade…" : "Dokument")}
            </DrawerTitle>
            <p className="truncate text-sm text-muted-foreground">
              {bundle?.documentType ?? "Dokument"}
              {bundle?.documentDate ? ` · ${bundle.documentDate}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!readOnly && bundle ? <RegenerateButton documentId={bundle.id} onClose={onClose} /> : null}
            {!readOnly ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="gap-1.5"
                onClick={handleMentionInChat}
                disabled={!bundle}
              >
                <MessageSquarePlus className="h-4 w-4" />
                Im Chat erwähnen
              </Button>
            ) : (
              <span className="hidden rounded-md bg-muted px-2 py-1 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:inline">
                Read-only
              </span>
            )}
            <Button type="button" size="icon" variant="ghost" onClick={onClose} aria-label="Schließen">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4">
          {loading && (
            <div className="m-auto flex items-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Lade Dokument…
            </div>
          )}
          {error && (
            <p className="m-auto text-sm text-destructive">Fehler beim Laden: {error}</p>
          )}
          {bundle && !loading && !error && (
            readOnly ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <DocumentPane bundle={bundle} compact={isMobile} />
              </div>
            ) : isMobile ? (
              <Tabs
                value={tab}
                onValueChange={(v) => setTab(v as "document" | "todos" | "notes")}
                className="flex min-h-0 flex-1 flex-col"
              >
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="document">Dokument</TabsTrigger>
                  <TabsTrigger value="todos">
                    To-Dos ({bundle.futureItems.length})
                  </TabsTrigger>
                  <TabsTrigger value="notes">Notizen</TabsTrigger>
                </TabsList>
                <TabsContent value="document" className="min-h-0 flex-1 overflow-y-auto">
                  <DocumentPane bundle={bundle} compact />
                </TabsContent>
                <TabsContent value="todos" className="min-h-0 flex-1 overflow-y-auto">
                  <TodoListPane bundle={bundle} activeDate={activeDate} />
                </TabsContent>
                <TabsContent value="notes" className="min-h-0 flex-1 overflow-y-auto">
                  <DocumentNotes documentId={bundle.id} initialNotes={bundle.personalNotes} />
                </TabsContent>
              </Tabs>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)] gap-4">
                  <div className="min-h-0 overflow-y-auto">
                    <DocumentPane bundle={bundle} />
                  </div>
                  <div className="min-h-0 overflow-y-auto">
                    <TodoListPane bundle={bundle} activeDate={activeDate} />
                  </div>
                </div>
                <div className="border-t border-border pt-3">
                  <DocumentNotes documentId={bundle.id} initialNotes={bundle.personalNotes} />
                </div>
              </div>
            )
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function RegenerateButton({ documentId, onClose }: { documentId: string; onClose: () => void }) {
  const regenerate = useServerFn(regenerateDocumentOcrFn);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"soft" | "hard">("soft");
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function start() {
    setRunning(true);
    setErr(null);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      await regenerate({ data: { accessToken, documentId, mode } });
      setOpen(false);
      try {
        window.dispatchEvent(new CustomEvent(DOC_CLOSED_EVENT, { detail: { documentId } }));
      } catch {
        /* no-op */
      }
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "regenerate-failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className="gap-1.5" aria-label="Erneut einlesen">
          <RefreshCw className={cn("h-4 w-4", running && "animate-spin")} />
          <span className="hidden sm:inline">Erneut einlesen</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div>
          <h4 className="text-sm font-semibold">OCR neu generieren</h4>
          <p className="text-sm text-muted-foreground">
            Liest das Dokument erneut mit Gemini ein (Sprache: Deutsch).
          </p>
        </div>
        <div className="space-y-2">
          <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-2 hover:glass-slate">
            <input
              type="radio"
              name="regen-mode"
              value="soft"
              checked={mode === "soft"}
              onChange={() => setMode("soft")}
              className="mt-1"
            />
            <div className="flex-1">
              <div className="text-sm font-medium">Basis (sicher)</div>
              <p className="text-sm text-muted-foreground">
                Aktualisiert Texte, behält bestehende To-Dos und hochgeladene Belege.
              </p>
            </div>
          </label>
          <label
            className={cn(
              "flex cursor-pointer items-start gap-2 rounded-md border p-2 hover:glass-slate",
              mode === "hard" ? "border-destructive bg-destructive/5" : "border-border",
            )}
          >
            <input
              type="radio"
              name="regen-mode"
              value="hard"
              checked={mode === "hard"}
              onChange={() => setMode("hard")}
              className="mt-1"
            />
            <div className="flex-1">
              <div className="text-sm font-medium">Erweitert (gefährlich)</div>
              <p className="text-sm text-muted-foreground">
                Ersetzt alle abgeleiteten To-Dos durch neue. Hochgeladene Belege gehen verloren.
              </p>
            </div>
          </label>
        </div>
        {mode === "hard" && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-sm text-destructive">
            Achtung: Bestehende To-Dos werden gelöscht.
          </p>
        )}
        {err && <p className="text-sm text-destructive">Fehler: {err}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={running}>
            Abbrechen
          </Button>
          <Button type="button" size="sm" onClick={start} disabled={running}>
            {running ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            Starten
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function DocumentPane({ bundle, compact = false }: { bundle: NonNullable<Bundle>; compact?: boolean }) {
  const ios = isIOS();
  const isPdf = bundle.mimeType === "application/pdf";
  return (
    <div className="flex h-full flex-col gap-3">
      {isPdf && bundle.signedPdfUrl && !ios ? (
        <iframe
          src={bundle.signedPdfUrl}
          title={bundle.title}
          className={cn(
            "w-full rounded-xl border border-border glass-slate",
            compact ? "h-[60dvh]" : "min-h-[60vh] flex-1",
          )}
        />
      ) : null}
      {(ios || !bundle.signedPdfUrl) && bundle.signedPdfUrl ? (
        <a
          href={bundle.signedPdfUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-border glass-slate px-4 py-3 text-sm font-semibold text-foreground hover:glass-slate"
        >
          <ExternalLink className="h-4 w-4" /> PDF in neuem Tab öffnen
        </a>
      ) : null}
      {bundle.driveWebLink ? (
        <a
          href={bundle.driveWebLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline"
        >
          <ExternalLink className="h-3.5 w-3.5" /> In Google Drive öffnen
        </a>
      ) : null}
      {bundle.summary ? (
        <p className="rounded-xl bg-muted/40 px-3 py-2 text-sm text-foreground">{bundle.summary}</p>
      ) : null}
      {bundle.ocrText ? (
        <details className="rounded-xl border border-border glass-slate">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">OCR-Text</summary>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap px-3 pb-3 text-sm leading-5 text-muted-foreground">
            {bundle.ocrText}
          </pre>
        </details>
      ) : null}
    </div>
  );
}

function TodoListPane({ bundle, activeDate = null }: { bundle: NonNullable<Bundle>; activeDate?: string | null }) {
  const fetchArchived = useServerFn(listArchivedFutureItemsForDocumentFn);
  const [showArchived, setShowArchived] = useState(false);
  const [archived, setArchived] = useState<NonNullable<Bundle>["futureItems"]>([]);
  const [loadingArchived, setLoadingArchived] = useState(false);

  useEffect(() => {
    if (!showArchived) return;
    let active = true;
    (async () => {
      setLoadingArchived(true);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const items = await fetchArchived({ data: { accessToken, documentId: bundle.id } });
        if (active) setArchived(items as NonNullable<Bundle>["futureItems"]);
      } finally {
        if (active) setLoadingArchived(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showArchived, bundle.id, fetchArchived]);

  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />
        Archivierte anzeigen
      </label>
      {bundle.futureItems.length === 0 && !showArchived ? (
        <p className="rounded-xl border border-dashed border-border glass-slate p-4 text-sm text-muted-foreground">
          Aus diesem Dokument wurden keine To-Dos abgeleitet.
        </p>
      ) : null}
      {[...bundle.futureItems]
        .sort((a, b) => {
          const aOff = activeDate && a.dueDate && a.dueDate !== activeDate ? 1 : 0;
          const bOff = activeDate && b.dueDate && b.dueDate !== activeDate ? 1 : 0;
          if (aOff !== bOff) return aOff - bOff;
          const aAppt = a.kind === "appointment" ? 0 : 1;
          const bAppt = b.kind === "appointment" ? 0 : 1;
          if (aAppt !== bAppt) return aAppt - bAppt;
          return (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
        })
        .map((item) => (
        <TodoCardStack
          key={item.id}
          item={item}
          documentId={bundle.id}
          documentTitle={bundle.title}
          activeDate={activeDate}
          onArchiveChange={() => {
            try {
              window.dispatchEvent(new CustomEvent(DOC_CLOSED_EVENT, { detail: { documentId: bundle.id } }));
            } catch {
              /* no-op */
            }
          }}
        />
      ))}
      {showArchived ? (
        <div className="mt-2 flex flex-col gap-3 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Archiviert {loadingArchived ? "(lädt…)" : `(${archived.length})`}
          </p>
          {archived.map((item) => (
            <TodoCardStack
              key={item.id}
              item={item}
              documentId={bundle.id}
              documentTitle={bundle.title}
              isArchived
              onArchiveChange={() => {
                setArchived((prev) => prev.filter((i) => i.id !== item.id));
                try {
                  window.dispatchEvent(new CustomEvent(DOC_CLOSED_EVENT, { detail: { documentId: bundle.id } }));
                } catch {
                  /* no-op */
                }
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
