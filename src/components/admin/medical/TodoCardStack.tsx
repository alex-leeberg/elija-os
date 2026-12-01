import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Archive, ArchiveRestore, Calendar as CalendarIcon, CalendarPlus, Check, ChevronDown, ChevronUp, ListTodo, Loader2, MapPin, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { buildDocMention, PENDING_MENTION_KEY } from "@/lib/medical/docMentions";
import {
  archiveFutureItemFn,
  createFutureItemResolutionUploadFn,
  markFutureItemResolvedFn,
} from "@/server/medicalDocuments.functions";
import { cn } from "@/lib/utils";
import { BearBrandMark } from "@/components/branding/BearBrandMark";

export type TodoCardItem = {
  id: string;
  title: string;
  notes: string | null;
  kind: "todo" | "appointment" | "reminder" | "milestone";
  priority: "low" | "normal" | "high" | "urgent";
  status: "pending" | "in_progress" | "completed" | "cancelled";
  dueDate: string | null;
  dueTime: string | null;
  metadata: { [key: string]: string | number | boolean | null };
  aiDraft: string | null;
  aiDraftGeneratedAt: string | null;
  aiDraftModel: string | null;
  resolutionStoragePath: string | null;
  resolutionSignedUrl: string | null;
  resolutionUploadedAt: string | null;
};

type Props = {
  item: TodoCardItem;
  documentId: string;
  documentTitle: string;
  isArchived?: boolean;
  activeDate?: string | null;
  onArchiveChange?: (archived: boolean) => void;
};

const APP_BASE = "https://elija.life";

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function toIcsStamp(date: string, time: string | null) {
  const [y, m, d] = date.split("-").map(Number);
  if (time) {
    const [hh, mm] = time.split(":").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, hh, mm));
    return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00Z`;
  }
  return `${y}${pad(m)}${pad(d)}`;
}
function escIcs(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function buildIcs(item: TodoCardItem, documentId: string, documentTitle: string): string {
  if (!item.dueDate) return "";
  const isAllDay = !item.dueTime;
  const dtStart = toIcsStamp(item.dueDate, item.dueTime);
  const description = [
    item.notes ?? "",
    "",
    `Dokument: ${documentTitle}`,
    `Im Elija OS öffnen: ${APP_BASE}/admin/timeline?doc=${documentId}`,
  ].join("\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ElijaOS//Medical Workflow//DE",
    "BEGIN:VEVENT",
    `UID:${item.id}@elija.life`,
    `DTSTAMP:${toIcsStamp(new Date().toISOString().slice(0, 10), `${pad(new Date().getUTCHours())}:${pad(new Date().getUTCMinutes())}`)}`,
    isAllDay ? `DTSTART;VALUE=DATE:${dtStart}` : `DTSTART:${dtStart}`,
    `SUMMARY:${escIcs(item.title)}`,
    `DESCRIPTION:${escIcs(description)}`,
  ];
  const location = (item.metadata?.location as string | undefined) ?? null;
  if (location) lines.push(`LOCATION:${escIcs(location)}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function TodoCardStack({ item, documentId, documentTitle, isArchived = false, activeDate = null, onArchiveChange }: Props) {
  const navigate = useNavigate();
  const createUpload = useServerFn(createFutureItemResolutionUploadFn);
  const markResolved = useServerFn(markFutureItemResolvedFn);
  const archiveFn = useServerFn(archiveFutureItemFn);
  const [archiving, setArchiving] = useState(false);

  const [draftOpen, setDraftOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [resolved, setResolved] = useState(item.status === "completed");
  const [resolutionUrl, setResolutionUrl] = useState<string | null>(item.resolutionSignedUrl);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const location = (item.metadata?.location as string | undefined) ?? null;

  function helpInChat(prompt?: string) {
    const mention = buildDocMention(documentId, documentTitle);
    const seed = prompt
      ? `${mention} ${prompt}`
      : `${mention} Hilf mir mit dieser Aufgabe: „${item.title}“.`;
    try {
      sessionStorage.setItem(
        PENDING_MENTION_KEY,
        JSON.stringify({
          documentId,
          title: documentTitle,
          mention,
          seed,
          itemId: item.id,
          ts: Date.now(),
        }),
      );
    } catch {
      /* no-op */
    }
    navigate({ to: "/admin/bear" });
  }

  function downloadIcs() {
    const ics = buildIcs(item, documentId, documentTitle);
    if (!ics) return;
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 40) || "termin"}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function googleCalLink(): string | null {
    if (!item.dueDate) return null;
    const start = toIcsStamp(item.dueDate, item.dueTime);
    const endRaw = item.dueTime
      ? new Date(`${item.dueDate}T${item.dueTime}:00Z`).getTime() + 60 * 60 * 1000
      : null;
    const end = endRaw
      ? toIcsStamp(new Date(endRaw).toISOString().slice(0, 10), `${pad(new Date(endRaw).getUTCHours())}:${pad(new Date(endRaw).getUTCMinutes())}`)
      : start;
    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: item.title,
      dates: `${start}/${end}`,
      details: `${item.notes ?? ""}\n\nDokument: ${documentTitle}\n${APP_BASE}/admin/timeline?doc=${documentId}`,
    });
    if (location) params.set("location", location);
    return `https://www.google.com/calendar/render?${params.toString()}`;
  }

  async function handleFile(file: File) {
    setUploading(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      const upload = await createUpload({
        data: { accessToken, itemId: item.id, fileName: file.name, mimeType: file.type || "application/octet-stream" },
      });
      const { error } = await supabase.storage
        .from("medical-documents")
        .uploadToSignedUrl(upload.storagePath, upload.token, file, {
          contentType: file.type || "application/octet-stream",
        });
      if (error) throw error;
      await markResolved({ data: { accessToken, itemId: item.id, storagePath: upload.storagePath } });
      const { data: signed } = await supabase.storage
        .from("medical-documents")
        .createSignedUrl(upload.storagePath, 600);
      setResolutionUrl(signed?.signedUrl ?? null);
      setResolved(true);
    } catch (err) {
      console.error("[todo-card] upload failed", err);
    } finally {
      setUploading(false);
    }
  }

  async function handleArchiveToggle() {
    setArchiving(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      await archiveFn({ data: { accessToken, itemId: item.id, archive: !isArchived } });
      onArchiveChange?.(!isArchived);
    } catch (err) {
      console.error("[todo-card] archive failed", err);
    } finally {
      setArchiving(false);
    }
  }

  const isAppointment = item.kind === "appointment";
  const KindIcon = isAppointment ? CalendarIcon : ListTodo;
  const isOffDay = !!(activeDate && item.dueDate && item.dueDate !== activeDate);

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-2xl border border-zinc-700 bg-zinc-900 p-3 text-zinc-100 shadow-sm transition-all",
        isArchived && "opacity-60",
        isOffDay && "opacity-50 grayscale",
      )}
    >
      {/* 1. Info card */}
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
            isAppointment ? "bg-sky-500/15 text-sky-300" : "bg-zinc-800 text-zinc-200",
            (item.priority === "urgent" || item.priority === "high") && "ring-1 ring-rose-500/60",
          )}
          aria-hidden
        >
          <KindIcon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-zinc-50">{item.title}</p>
          {isAppointment && item.dueDate ? (
            <p className="mt-0.5 text-lg font-bold leading-tight text-zinc-100">
              {item.dueDate}
              {item.dueTime ? <span className="ml-2 font-mono">{item.dueTime}</span> : null}
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-zinc-400">
              {item.dueDate ?? "Kein Datum"}
              {item.dueTime ? ` · ${item.dueTime}` : ""}
              {` · ${item.kind}`}
            </p>
          )}
          {location ? (
            <p className="mt-1 inline-flex items-center gap-1 text-sm text-zinc-400">
              <MapPin className="h-3 w-3" /> {location}
            </p>
          ) : null}
          {item.notes ? <p className="mt-1 text-sm text-zinc-200">{item.notes}</p> : null}
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7 shrink-0 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50"
          onClick={handleArchiveToggle}
          disabled={archiving}
          aria-label={isArchived ? "Wiederherstellen" : "Archivieren"}
          title={isArchived ? "Wiederherstellen" : "Archivieren"}
        >
          {archiving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isArchived ? (
            <ArchiveRestore className="h-3.5 w-3.5" />
          ) : (
            <Archive className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>

      {/* 2. AI Action card */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full justify-start gap-2 border-zinc-600 bg-zinc-800 text-zinc-100 hover:bg-zinc-700 hover:text-zinc-50"
        onClick={() => helpInChat()}
      >
        <BearBrandMark size={24} shape="circle" />
        <span>Hilf mir damit</span>
      </Button>

      {/* 3. Draft card */}
      {item.aiDraft ? (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10">
          <button
            type="button"
            onClick={() => setDraftOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-semibold text-amber-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <BearBrandMark size={16} shape="circle" /> Der Bär hat einen Entwurf vorbereitet
            </span>
            {draftOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {draftOpen ? (
            <div className="border-t border-amber-400/30 px-3 py-2">
              <pre className="whitespace-pre-wrap text-sm leading-5 text-zinc-100">{item.aiDraft}</pre>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="bg-zinc-700 text-zinc-100 hover:bg-zinc-600"
                  onClick={() => helpInChat("Bitte verfeinere diesen Entwurf.")}
                >
                  Im Chat verfeinern
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-zinc-200 hover:bg-zinc-800 hover:text-zinc-50"
                  onClick={() => navigator.clipboard?.writeText(item.aiDraft ?? "")}
                >
                  Kopieren
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Appointment helper */}
      {item.kind === "appointment" && item.dueDate ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="gap-1.5 bg-zinc-700 text-zinc-100 hover:bg-zinc-600"
            onClick={downloadIcs}
          >
            <CalendarPlus className="h-4 w-4" /> Zum Kalender
          </Button>
          {googleCalLink() ? (
            <a
              href={googleCalLink()!}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-600 bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
            >
              Google Kalender
            </a>
          ) : null}
        </div>
      ) : null}

      {/* 4. Resolution card */}
      <div className="rounded-xl border border-dashed border-zinc-600 bg-zinc-800/40 p-2.5">
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = "";
          }}
        />
        {resolved ? (
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-emerald-300">
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4" /> Erledigt
            </span>
            {resolutionUrl ? (
              <a href={resolutionUrl} target="_blank" rel="noreferrer" className="underline">
                Upload ansehen
              </a>
            ) : null}
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="w-full justify-start gap-2 text-zinc-100 hover:bg-zinc-700 hover:text-zinc-50"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {uploading ? "Lade hoch…" : "Scan hochladen / Erledigen"}
          </Button>
        )}
      </div>
    </div>
  );
}
