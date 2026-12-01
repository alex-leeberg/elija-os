import type { TalkPhraseId } from "@elija-os/core/talk/talkBoard";
import type { TalkUrgency } from "@elija-os/core/talk/talkSignals";
import type { VoiceLocale } from "@elija-os/core/voice/utterance";

export const TALK_OUTBOX_KEY = "elija.talk.outbox.v1";

export type TalkOutboxEntry = {
  eventId: string;
  phraseId: TalkPhraseId;
  locale: VoiceLocale;
  urgency: TalkUrgency;
  createdAt: string;
  /** The card that was open while the child spoke — kept across the offline gap. */
  plannedDayItemId?: string | null;
};

function isEntry(value: unknown): value is TalkOutboxEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<TalkOutboxEntry>;
  return typeof row.eventId === "string"
    && typeof row.phraseId === "string"
    && (row.locale === "de" || row.locale === "en")
    && (row.urgency === "normal" || row.urgency === "important" || row.urgency === "urgent")
    && typeof row.createdAt === "string";
}

export function readTalkOutbox(storage: Pick<Storage, "getItem">): TalkOutboxEntry[] {
  try {
    const parsed = JSON.parse(storage.getItem(TALK_OUTBOX_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isEntry).sort((a, b) => {
      const rank = { urgent: 0, important: 1, normal: 2 } as const;
      return rank[a.urgency] - rank[b.urgency] || a.createdAt.localeCompare(b.createdAt);
    });
  } catch {
    return [];
  }
}

export function enqueueTalkOutbox(
  storage: Pick<Storage, "getItem" | "setItem">,
  entry: TalkOutboxEntry,
): void {
  const entries = readTalkOutbox(storage);
  if (!entries.some((candidate) => candidate.eventId === entry.eventId)) entries.push(entry);
  storage.setItem(TALK_OUTBOX_KEY, JSON.stringify(entries.slice(-100)));
}

export function removeTalkOutbox(
  storage: Pick<Storage, "getItem" | "setItem">,
  eventId: string,
): void {
  const entries = readTalkOutbox(storage).filter((entry) => entry.eventId !== eventId);
  storage.setItem(TALK_OUTBOX_KEY, JSON.stringify(entries));
}