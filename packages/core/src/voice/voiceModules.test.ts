import { describe, expect, it } from "vitest";
import {
  VOICE_TAP_TIMEOUT_MS,
  canRecordVoiceInLocale,
  defaultVoiceLocalesFor,
  filterCanonicalConcepts,
  modularCarrierSpecs,
  modularSegmentsFor,
  prepareTtsText,
  resolveModularAudioChain,
  resolveSentenceAudio,
  messageVoiceRequest,
} from "./voiceModules";

describe("voiceModules (Baukasten & ElevenLabs-Sperre)", () => {
  it.each([
    ["want", "Wasser trinken", "Ich möchte Wasser trinken."],
    ["ate", "Pizza", "Ich habe Pizza gegessen."],
    ["drank", "Wasser", "Ich habe Wasser getrunken."],
    ["refuse", "Baden", "Ich möchte nicht Baden."],
  ] as const)("prefers full recordings for %s on every surface", async (kind, label, text) => {
    const calls: string[] = [];
    const result = await resolveSentenceAudio(text, { kind, label, locale: "de" }, async (part) => {
      calls.push(part);
      return part === text ? "full" : "segment";
    });
    expect(result).toEqual(["full"]);
    expect(calls).toEqual([text]);
  });
  it("uses the same cheap want chain when no full recording exists", async () => {
    const clips: Record<string, string> = { "Ich möchte": "carrier", "Wasser trinken": "label" };
    expect(await resolveSentenceAudio("Ich möchte Wasser trinken.", { kind: "want", label: "Wasser trinken", locale: "de" }, async (part) => clips[part] ?? null))
      .toEqual(["carrier", "label"]);
  });
  it("rejects incomplete chains rather than returning a carrier snippet", async () => {
    expect(await resolveSentenceAudio("Ich habe Pizza gegessen.", { kind: "ate", label: "Pizza", locale: "de" }, async (part) => part === "Ich habe" ? "carrier" : null)).toBeNull();
  });
  it("resolves legacy messages without keys from their actual sentence", () => {
    expect(messageVoiceRequest("„Ich möchte Wasser trinken.“", { kind: "want", label: "Wasser trinken" }))
      .toEqual({ text: "Ich möchte Wasser trinken.", kind: "want", label: "Wasser trinken", locale: "de" });
  });
  it("retains explicit spoken language/text independently of parent display language", () => {
    expect(messageVoiceRequest("„Übersetzte Anzeige“", { voice_text: "I want water.", voice_locale: "en", kind: "want", label: "water" }))
      .toEqual({ text: "I want water.", kind: "want", label: "water", locale: "en" });
    expect(messageVoiceRequest("„Hallo.“", { voice_locale: "de", voice_clip_key: "child:en:old:key" }).locale).toBe("de");
    expect(messageVoiceRequest("„I want water.“", { voice_clip_keys: ["child:en:voice:key"] }).locale).toBe("en");
  });
  it("keeps AAC tap timeout at 3000ms", () => {
    expect(VOICE_TAP_TIMEOUT_MS).toBe(3000);
  });

  it("splits German and English utterances into carrier + activity segments", () => {
    expect(modularSegmentsFor("now", "Schwimmbad", "de")).toEqual(["Jetzt", "Schwimmbad"]);
    expect(modularSegmentsFor("done", "Garten", "de")).toEqual(["Garten", "ist fertig."]);
    expect(modularSegmentsFor("continue", "Garten", "de")).toEqual(["Ich mache mit", "Garten", "weiter."]);
    expect(modularSegmentsFor("delay", "Lesen", "de")).toEqual(["Ich möchte", "Lesen", "später machen."]);
    expect(modularSegmentsFor("ate", "Pizza", "de")).toEqual(["Ich habe", "Pizza", "gegessen."]);
    expect(modularSegmentsFor("drank", "Wasser", "de")).toEqual(["Ich habe", "Wasser", "getrunken."]);
    expect(modularSegmentsFor("tookMedicine", "Tropfen", "de")).toEqual(["Ich habe", "Tropfen", "genommen."]);
    expect(modularSegmentsFor("want", "Swimming pool", "en")).toEqual(["I want", "Swimming pool"]);
    expect(modularSegmentsFor("done", "Garden", "en")).toEqual(["Garden", "is done."]);
    expect(modularSegmentsFor("continue", "Garden", "en")).toEqual(["I am continuing with", "Garden"]);
    expect(modularSegmentsFor("delay", "Reading", "en")).toEqual(["I want to do", "Reading", "later."]);
    expect(modularSegmentsFor("ate", "Pizza", "en")).toEqual(["I ate", "Pizza"]);
  });

  it("chains modular URLs when full sentence clip is absent", () => {
    const clips: Record<string, string> = {
      Jetzt: "blob:jetzt",
      Schwimmbad: "blob:schwimmbad",
    };
    const chain = resolveModularAudioChain(
      "Jetzt Schwimmbad.",
      "now",
      "Schwimmbad",
      "de",
      (t) => clips[t] ?? null,
    );
    expect(chain).toEqual(["blob:jetzt", "blob:schwimmbad"]);
  });

  it("prefers existing full sentence clip when available", () => {
    const clips: Record<string, string> = {
      "Jetzt Schwimmbad.": "blob:full",
      Jetzt: "blob:jetzt",
      Schwimmbad: "blob:schwimmbad",
    };
    expect(
      resolveModularAudioChain("Jetzt Schwimmbad.", "now", "Schwimmbad", "de", (t) => clips[t] ?? null),
    ).toEqual(["blob:full"]);
  });

  it("returns null when a modular segment is missing", () => {
    const clips: Record<string, string> = { Jetzt: "blob:jetzt" };
    expect(
      resolveModularAudioChain("Jetzt Schwimmbad.", "now", "Schwimmbad", "de", (t) => clips[t] ?? null),
    ).toBeNull();
  });

  it("builds unique carrier clip specs with matching bear/child speakers", () => {
    const deSpecs = modularCarrierSpecs("de");
    const enSpecs = modularCarrierSpecs("en");
    expect(deSpecs.some((s) => s.kind === "now" && s.speaker === "bear" && s.text === "Jetzt")).toBe(true);
    expect(deSpecs.some((s) => s.speaker === "child" && s.text === "Ich möchte")).toBe(true);
    expect(enSpecs.some((s) => s.kind === "done" && s.speaker === "bear" && s.text === "is done.")).toBe(true);
    expect(enSpecs.some((s) => s.kind === "pause" && s.speaker === "child" && s.text === "I need a break from")).toBe(true);
  });

  it("auto-records only primary locale for normal families, DE+EN for standard/demo", () => {
    expect(defaultVoiceLocalesFor({ isStandardOrDemo: false })).toEqual(["de"]);
    expect(defaultVoiceLocalesFor({ isStandardOrDemo: true })).toEqual(["de", "en"]);
  });

  it("blocks ElevenLabs synthesis in foreign locales without an existing translation", () => {
    expect(canRecordVoiceInLocale({ locale: "de", hasTranslation: false })).toEqual({ allowed: true });
    expect(canRecordVoiceInLocale({ locale: "en", hasTranslation: false })).toEqual({
      allowed: false,
      reason: "translation-missing",
    });
    expect(canRecordVoiceInLocale({ locale: "en", hasTranslation: true })).toEqual({ allowed: true });
  });

  it("filters concepts against canonical registry keys", () => {
    const all = [
      { id: "1", concept_key: "breakfast", label: "Frühstück" },
      { id: "2", concept_key: "custom_oma", label: "Oma besuchen" },
    ];
    const filtered = filterCanonicalConcepts(all, new Set(["breakfast"]));
    expect(filtered.map((c) => c.concept_key)).toEqual(["breakfast"]);
  });

  it("adds terminal punctuation for ElevenLabs TTS so labels do not trail off with a glitch", () => {
    expect(prepareTtsText("Auto staubsaugen")).toBe("Auto staubsaugen.");
    expect(prepareTtsText("Ich möchte Auto staubsaugen.")).toBe("Ich möchte Auto staubsaugen.");
    expect(prepareTtsText("Wie geht es dir?")).toBe("Wie geht es dir?");
    expect(prepareTtsText("Ich möchte", { isCarrierPrefix: true })).toBe("Ich möchte,");
    expect(prepareTtsText("  ")).toBe("");
  });
});