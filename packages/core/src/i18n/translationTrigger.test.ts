import { describe, expect, it } from "vitest";
import { buildTranslationIndex, sourceHash } from "./localizedContent";
import { selectTranslationTodo } from "./translationTrigger";

const row = (id: string, src: string, status = "auto") => ({
  entity_type: "activity_concept", entity_id: id, field: "label", locale: "en",
  text: "x", source_hash: sourceHash(src), status, family_id: null,
});
const item = (id: string, text: string, sourceLocale?: string) => ({ entityType: "activity_concept", entityId: id, field: "label", text, sourceLocale });

describe("selectTranslationTodo", () => {
  const index = buildTranslationIndex([row("eat", "Essen"), row("old", "Alt"), row("own", "Alt", "manual")]);
  it("skips an up-to-date translation", () => expect(selectTranslationTodo([item("eat", "Essen")], index, "en")).toEqual([]));
  it("triggers for a missing translation", () => expect(selectTranslationTodo([item("new", "Neu")], index, "en")).toHaveLength(1));
  it("triggers when the German text changed", () => expect(selectTranslationTodo([item("old", "Neu")], index, "en")).toHaveLength(1));
  it("never overwrites a manual correction", () => expect(selectTranslationTodo([item("own", "Neu")], index, "en")).toEqual([]));
  it("skips empty and same-language texts", () =>
    expect(selectTranslationTodo([item("a", "  "), item("b", "Hello", "en")], index, "en")).toEqual([]));
  it("dedupes the same text in one save", () =>
    expect(selectTranslationTodo([item("n", "Neu"), item("n", "Neu")], null, "en")).toHaveLength(1));
});
