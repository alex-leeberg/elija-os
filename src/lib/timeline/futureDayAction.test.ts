import { describe, expect, it } from "vitest";

import { futureDayAction } from "./futureDayAction";

const appointment = (id: string, sourceDocumentId: string | null) => ({
  id,
  kind: "appointment" as const,
  sourceDocumentId,
});

describe("futureDayAction", () => {
  it("opens the one correctly linked document", () => {
    expect(futureDayAction(true, [appointment("a", "doc-a")])).toEqual({ kind: "document", documentId: "doc-a" });
  });

  it("keeps document-less and multiple appointments in the future list", () => {
    expect(futureDayAction(true, [appointment("a", null)])).toEqual({ kind: "future-list" });
    expect(futureDayAction(true, [appointment("a", "doc-a"), appointment("b", "doc-b")])).toEqual({ kind: "future-list" });
  });

  it("uses the day feed outside the future", () => {
    expect(futureDayAction(false, [appointment("a", "doc-a")])).toEqual({ kind: "day-feed" });
  });
});