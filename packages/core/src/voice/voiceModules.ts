/**
 * voiceModules — modular audio building blocks ("Baukasten") and
 * multilingual recording guardrails. Pure logic, zero runtime dependencies.
 *
 * Instead of generating 11+ unique full-sentence TTS clips per activity,
 * carrier phrases ("Jetzt", "Danach", "ist fertig.") are recorded once per
 * voice/language and chained with the activity's own label clip via
 * `playElijaSpeech`.
 */
import { speakerFor, type UtteranceKind, type VoiceLocale, type VoiceSpeaker } from "./utterance";
import { normalizeSpokenText } from "./clipKey";

/** Extensible list of supported voice locales (ready for fr, es, nl, ...). */
export const SUPPORTED_VOICE_LOCALES: readonly VoiceLocale[] = ["de", "en"] as const;
export const PRIMARY_VOICE_LOCALE: VoiceLocale = "de";

/** Max wait before the child hears the immediate device-voice fallback (AAC < 3s rule). */
export const VOICE_TAP_TIMEOUT_MS = 3_000;

export type ModularCarrier = {
  prefix?: string;
  suffix?: string;
};

export const MODULAR_CARRIERS: Record<VoiceLocale, Partial<Record<UtteranceKind, ModularCarrier>>> = {
  de: {
    now: { prefix: "Jetzt" },
    next: { prefix: "Danach" },
    later: { prefix: "Später" },
    done: { suffix: "ist fertig." },
    refuse: { prefix: "Ich möchte nicht" },
    pause: { prefix: "Ich brauche eine Pause bei" },
    continue: { prefix: "Ich mache mit", suffix: "weiter." },
    help: { prefix: "Ich brauche Hilfe bei" },
    delay: { prefix: "Ich möchte", suffix: "später machen." },
    want: { prefix: "Ich möchte" },
    soonWarning: { prefix: "Noch zwei Minuten" },
    ate: { prefix: "Ich habe", suffix: "gegessen." },
    notAte: { prefix: "Ich habe nicht", suffix: "gegessen." },
    drank: { prefix: "Ich habe", suffix: "getrunken." },
    notDrank: { prefix: "Ich habe nicht", suffix: "getrunken." },
    tookMedicine: { prefix: "Ich habe", suffix: "genommen." },
    notTookMedicine: { prefix: "Ich habe", suffix: "nicht genommen." },
  },
  en: {
    now: { prefix: "Now" },
    next: { prefix: "After that" },
    later: { prefix: "Later" },
    done: { suffix: "is done." },
    refuse: { prefix: "I don't want" },
    pause: { prefix: "I need a break from" },
    continue: { prefix: "I am continuing with" },
    help: { prefix: "I need help with" },
    delay: { prefix: "I want to do", suffix: "later." },
    want: { prefix: "I want" },
    soonWarning: { prefix: "Two more minutes" },
    ate: { prefix: "I ate" },
    notAte: { prefix: "I did not eat" },
    drank: { prefix: "I drank" },
    notDrank: { prefix: "I did not drink" },
    tookMedicine: { prefix: "I took" },
    notTookMedicine: { prefix: "I did not take" },
  },
};

/** Returns the ordered spoken building blocks for an utterance, or null when not modular. */
export function modularSegmentsFor(
  kind: UtteranceKind,
  label: string | null | undefined,
  locale: VoiceLocale,
): string[] | null {
  const clean = normalizeSpokenText(label ?? "").replace(/[.!?]+$/g, "").trim();
  if (!clean) return null;
  const carrier = MODULAR_CARRIERS[locale]?.[kind];
  if (!carrier) return null;
  const parts: string[] = [];
  if (carrier.prefix) parts.push(carrier.prefix);
  parts.push(clean);
  if (carrier.suffix) parts.push(carrier.suffix);
  return parts;
}

/** Returns the unique carrier clip specs (kind + speaker + text) to pre-record once per locale. */
export function modularCarrierSpecs(
  locale: VoiceLocale,
): Array<{ kind: UtteranceKind; speaker: VoiceSpeaker; text: string; isPrefix: boolean }> {
  const carriers = MODULAR_CARRIERS[locale];
  if (!carriers) return [];
  const seen = new Set<string>();
  const specs: Array<{ kind: UtteranceKind; speaker: VoiceSpeaker; text: string; isPrefix: boolean }> = [];
  for (const [kindKey, carrier] of Object.entries(carriers) as Array<[UtteranceKind, ModularCarrier | undefined]>) {
    if (!carrier) continue;
    const speaker = speakerFor(kindKey);
    for (const [part, isPrefix] of [
      [carrier.prefix, true],
      [carrier.suffix, false],
    ] as const) {
      const text = part?.trim();
      if (!text) continue;
      const dedupeKey = `${speaker}:${text}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      specs.push({ kind: kindKey, speaker, text, isPrefix });
    }
  }
  return specs;
}

/**
 * Ensure text sent to ElevenLabs ends with proper punctuation so the model
 * closes the utterance cleanly (EOS) instead of trailing off with a vocal
 * glitch ("…ääähhh") or abrupt rising cut-off.
 *
 * Cache keys (`clipKey`) stay unchanged on the raw normalized text.
 */
export function prepareTtsText(
  text: string,
  opts?: { isCarrierPrefix?: boolean },
): string {
  const clean = normalizeSpokenText(text);
  if (!clean) return "";
  if (/[.!?,;:…]$/.test(clean)) return clean;
  return opts?.isCarrierPrefix ? `${clean},` : `${clean}.`;
}

/**
 * Resolves a playable URL chain: prefers an existing full-sentence clip if
 * already cached, otherwise assembles the modular `[carrier, label]` chain.
 */
export function resolveModularAudioChain(
  fullSentenceText: string,
  kind: UtteranceKind,
  label: string | null | undefined,
  locale: VoiceLocale,
  lookupUrl: (text: string) => string | null,
): string[] | null {
  const direct = lookupUrl(fullSentenceText);
  if (direct) return [direct];
  const segments = modularSegmentsFor(kind, label, locale);
  if (!segments || segments.length === 0) return null;
  const urls: string[] = [];
  for (const seg of segments) {
    const u = lookupUrl(seg);
    if (!u) return null;
    urls.push(u);
  }
  return urls;
}

/** One selection policy for browser caches, production and historical messages.
 * A complete recording wins; partial building blocks must never be played.
 * Resolution itself never synthesizes or charges anything.
 */
export async function resolveSentenceAudio<T>(
  text: string,
  modular: { kind: UtteranceKind; label: string | null | undefined; locale: VoiceLocale } | undefined,
  lookup: (text: string) => Promise<T | null>,
): Promise<Awaited<T>[] | null> {
  const direct = await lookup(text);
  if (direct !== null) return [direct];
  if (!modular) return null;
  const segments = modularSegmentsFor(modular.kind, modular.label, modular.locale);
  if (!segments?.length) return null;
  const parts = await Promise.all(segments.map(lookup));
  if (parts.some((part) => part === null)) return null;
  return parts.filter((part): part is Awaited<T> => part !== null);
}

export function isModularUtteranceKind(value: unknown): value is UtteranceKind {
  return typeof value === "string" && Object.hasOwn(MODULAR_CARRIERS.de, value);
}

/** New messages carry exact spoken text/locale; legacy quoted bodies still work. */
export function messageVoiceRequest(body: string, metadata: Record<string, unknown> | null) {
  const text = typeof metadata?.['voice_text'] === "string"
    ? metadata['voice_text']
    : body.trim().replace(/^[„“"«]+|[“”"»]+$/g, "").trim();
  const chainKeys = metadata?.['voice_clip_keys'];
  const storedKey = typeof metadata?.['voice_clip_key'] === "string" ? metadata['voice_clip_key']
    : Array.isArray(chainKeys) ? chainKeys.find((key: unknown): key is string => typeof key === "string") ?? "" : "";
  const locale: VoiceLocale = metadata?.['voice_locale'] === "en" ? "en"
    : metadata?.['voice_locale'] === "de" ? "de"
    : storedKey.startsWith("child:en:") ? "en" : "de";
  const kind = isModularUtteranceKind(metadata?.['kind']) ? metadata['kind'] : undefined;
  const label = typeof metadata?.['label'] === "string" ? metadata['label'] : null;
  return { text, locale, kind, label };
}

/** Default locales auto-recorded when an activity is saved. */
export function defaultVoiceLocalesFor(opts: {
  isStandardOrDemo: boolean;
  primaryLocale?: VoiceLocale;
}): VoiceLocale[] {
  if (opts.isStandardOrDemo) return ["de", "en"];
  return [opts.primaryLocale ?? PRIMARY_VOICE_LOCALE];
}

/**
 * Strict ElevenLabs translation gate: non-primary locales may NEVER be
 * synthesized unless an approved/valid translation exists for that activity.
 */
export function canRecordVoiceInLocale(input: {
  locale: VoiceLocale;
  primaryLocale?: VoiceLocale;
  hasTranslation: boolean;
}): { allowed: true } | { allowed: false; reason: "translation-missing" } {
  const primary = input.primaryLocale ?? PRIMARY_VOICE_LOCALE;
  if (input.locale === primary) return { allowed: true };
  if (!input.hasTranslation) return { allowed: false, reason: "translation-missing" };
  return { allowed: true };
}

/** Filter concepts down to canonical registry keys when viewing the standard scope. */
export function filterCanonicalConcepts<T extends { concept_key: string }>(
  concepts: readonly T[],
  canonicalKeys: ReadonlySet<string>,
): T[] {
  return concepts.filter((c) => canonicalKeys.has(c.concept_key));
}