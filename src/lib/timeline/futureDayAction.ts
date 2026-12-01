export type FutureDayItem = {
  id: string;
  kind: "todo" | "appointment" | "reminder" | "milestone";
  sourceDocumentId: string | null;
};

export type FutureDayAction =
  | { kind: "document"; documentId: string }
  | { kind: "future-list" }
  | { kind: "day-feed" };

export function futureDayAction(isFuture: boolean, items: readonly FutureDayItem[]): FutureDayAction {
  if (!isFuture) return { kind: "day-feed" };
  if (items.length === 1 && items[0]?.sourceDocumentId) {
    return { kind: "document", documentId: items[0].sourceDocumentId };
  }
  return { kind: "future-list" };
}