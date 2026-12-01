/**
 * hubIntroCatalog — the curated source of truth for the Founder's Hub intros.
 *
 * The hub drawer is NOT the feature page. It is the founder standing next to a
 * screen with their photo beside the text, showing a friend around: three or
 * four short, unnested sentences that say what this screen is and why it
 * exists. Everything else belongs in the feature cards rendered below it.
 *
 * MAINTENANCE RULE (same standing as the catalog and the translation rule):
 * whenever the feature cards of a screen change — added, removed, renamed — the
 * intro of that screen is reviewed in the SAME turn, German and English
 * together. `cards` freezes the card set an intro was written against, so the
 * unit test fails as soon as the two drift apart. `syncFeatureCatalog` reports
 * the same drift for the database as `introsFlagged`.
 *
 * Voice: personal, spoken, never marketing. No feature vocabulary, no nested
 * sentences, no repetition of a card's own wording. Enforced by
 * `assertHubIntroTone`.
 */

import { FEATURE_CATALOG, FEATURE_HUB_ORDER } from "./featureCatalog";

export type HubIntroCopy = {
  /** One short line for the collapsed pill. */
  previewLine: string;
  /** Three to four short sentences — the founder's own voice. */
  bodyMd: string;
};

export type HubIntroCatalogEntry = {
  hubSlug: string;
  /** Feature cards this intro was written against (drift detection). */
  cards: readonly string[];
  de: HubIntroCopy;
  en: HubIntroCopy;
};

/** Card slugs of one screen, straight from the feature catalog. */
export function hubCardSlugs(hubSlug: string): string[] {
  return FEATURE_CATALOG.filter((entry) => entry.hubSlug === hubSlug)
    .map((entry) => entry.slug)
    .sort();
}

/** Stable fingerprint of a screen's card set — compared, never parsed. */
export function hubCardsFingerprint(slugs: readonly string[]): string {
  return [...slugs].sort().join(",");
}

export const HUB_INTRO_CATALOG: HubIntroCatalogEntry[] = [
  {
    hubSlug: "hub-kid",
    cards: hubCardSlugs("hub-kid"),
    de: {
      previewLine: "Das hier ist die Kinderansicht. Bei uns hängt sie am iPad an der Wand.",
      bodyMd:
        "Das hier ist die Kinderansicht. Bei uns hängt sie auf einem iPad an der Wand. Dein Kind sieht immer nur den Schritt, der jetzt dran ist. Und es darf antworten: sprechen, abhaken, auch mal nein sagen.",
    },
    en: {
      previewLine: "This is the child view. Ours lives on an iPad on the wall.",
      bodyMd:
        "This is the child view. Ours lives on an iPad on the wall. Your child only ever sees the step that is happening now. And your child may answer: speak, tick off, sometimes say no.",
    },
  },
  {
    hubSlug: "hub-live",
    cards: hubCardSlugs("hub-live"),
    de: {
      previewLine: "Der laufende Tag. Hier siehst du, wo dein Kind gerade steht.",
      bodyMd:
        "Das ist der laufende Tag. Du siehst, wo dein Kind gerade steht und was schon erledigt ist. Alles, was gesagt wurde, steht an der Stelle, an der es passiert ist. Ich schaue hier morgens zuerst drauf.",
    },
    en: {
      previewLine: "The running day. You can see where your child is right now.",
      bodyMd:
        "This is the running day. You see where your child is right now and what is already done. Everything that was said stays at the moment it happened. This is the first screen I open in the morning.",
    },
  },
  {
    hubSlug: "hub-plan",
    cards: hubCardSlugs("hub-plan"),
    de: {
      previewLine: "Hier baust du den Tag. Umplanen löscht nie das Vergangene.",
      bodyMd:
        "Hier baust du den Tag. Umplanen bewegt nur die Zukunft, das Erlebte bleibt stehen. An schweren Tagen nehme ich einen Tipp und der Tag wird leichter. Gute Abläufe speichere ich einmal und setze sie wieder ein.",
    },
    en: {
      previewLine: "This is where the day is built. Replanning never erases the past.",
      bodyMd:
        "This is where you build the day. Replanning only moves what is still ahead. On hard days I tap once and the day gets lighter. Routines that work I save once and reuse.",
    },
  },
  {
    hubSlug: "hub-brain",
    cards: hubCardSlugs("hub-brain"),
    de: {
      previewLine: "Hier denkt Bär mit. Vorschlagen ja, entscheiden nein.",
      bodyMd:
        "Hier denkt Bär mit. Er sieht Muster über Wochen, nicht nur den heutigen Moment. Er schlägt vor, du entscheidest. Jeder Hinweis zeigt, woher er kommt.",
    },
    en: {
      previewLine: "This is where the bear thinks along. It suggests, you decide.",
      bodyMd:
        "This is where the bear thinks along. It sees patterns across weeks, not just today. It suggests, you decide. Every hint shows where it came from.",
    },
  },
  {
    hubSlug: "hub-bear",
    cards: hubCardSlugs("hub-bear"),
    de: {
      previewLine: "Bär im Hintergrund. Er redet mit dir, nie frei mit deinem Kind.",
      bodyMd:
        "Bär arbeitet im Hintergrund und meldet sich bei dir. Mit deinem Kind spricht er nie frei. Es bekommt nur Sätze, die vorher geprüft sind. Diese Grenze war mir wichtiger als jede Funktion.",
    },
    en: {
      previewLine: "The bear in the background. It talks to you, never freely to your child.",
      bodyMd:
        "The bear works in the background and reports to you. It never talks freely to your child. Your child only gets sentences that were checked first. That line mattered more to me than any feature.",
    },
  },
  {
    hubSlug: "hub-symbols",
    cards: hubCardSlugs("hub-symbols"),
    de: {
      previewLine: "Bilder und Bildwelten. Sein Bad, nicht irgendein Piktogramm.",
      bodyMd:
        "Hier leben die Bilder, die dein Kind erkennt. Fehlt eines, entsteht es hier in wenigen Sekunden. Ein Foto aus eurem Zuhause wirkt oft besser als jedes Piktogramm. Einmal zugewiesen, passt es in jede Bildwelt.",
    },
    en: {
      previewLine: "Pictures and picture worlds. Your bathroom, not a generic icon.",
      bodyMd:
        "This is where the pictures your child recognises live. If one is missing it is made here in seconds. A photo from your own home often works better than any icon. Assigned once, it fits every picture world.",
    },
  },
  {
    hubSlug: "hub-nutrition",
    cards: hubCardSlugs("hub-nutrition"),
    de: {
      previewLine: "Ernährung. Antippen statt Tagebuch führen.",
      bodyMd:
        "Essen wird hier angetippt, nicht aufgeschrieben. Safe Foods bekommen euren Namen und euer Bild. Kein Urteil, keine Bewertung. Ein Tipp reicht, der Rest passiert im Hintergrund.",
    },
    en: {
      previewLine: "Food. One tap instead of a food diary.",
      bodyMd:
        "Food is tapped here, not written down. Safe foods get your names and your pictures. No judgement, no scoring. One tap is enough, the rest happens quietly.",
    },
  },
  {
    hubSlug: "hub-somatogram",
    cards: hubCardSlugs("hub-somatogram"),
    de: {
      previewLine: "Körperdaten mit Tageskontext. Puls plus das, was gerade lief.",
      bodyMd:
        "Hier bekommen Körperdaten einen Tag dazu. Eine Kurve allein sagt wenig. Neben ihr steht, was in dieser Stunde lief. Belastung fällt so früher auf.",
    },
    en: {
      previewLine: "Body data with the day around it. Not a curve on its own.",
      bodyMd:
        "Here body data gets the day around it. A curve on its own says little. Next to it you see what was happening in that hour. Strain shows up earlier that way.",
    },
  },
  {
    hubSlug: "hub-logbook",
    cards: hubCardSlugs("hub-logbook"),
    de: {
      previewLine: "Das Logbuch. Sekunden am Abend, statt Formulare.",
      bodyMd:
        "Das Logbuch kostet abends ein paar Sekunden. Antippen genügt, tippen ist optional. Nach ein paar Wochen wird ein Muster lesbar. Genau das nehme ich zum Termin mit.",
    },
    en: {
      previewLine: "The logbook. Seconds in the evening instead of forms.",
      bodyMd:
        "The logbook costs a few seconds in the evening. Tapping is enough, typing is optional. After a few weeks a pattern becomes readable. That is what I take into appointments.",
    },
  },
  {
    hubSlug: "hub-history",
    cards: hubCardSlugs("hub-history"),
    de: {
      previewLine: "Der Verlauf. Zeigen statt erinnern.",
      bodyMd:
        "Der Verlauf ist unser Gedächtnis. In Gesprächen muss ich nichts mehr aus dem Kopf belegen. Ich zeige einfach die Wochen. Das hat uns schon zwei Termine gerettet.",
    },
    en: {
      previewLine: "The history. Showing instead of remembering.",
      bodyMd:
        "The history is our memory. In conversations I no longer argue from memory. I simply show the weeks. That has saved us two appointments already.",
    },
  },
  {
    hubSlug: "hub-timeline",
    cards: hubCardSlugs("hub-timeline"),
    de: {
      previewLine: "Die Zukunft. Große Termine kommen nicht mehr plötzlich.",
      bodyMd:
        "Hier steht, was noch kommt. Große Termine dürfen nicht plötzlich vor der Tür stehen. Dein Kind kann sie schrittweise mitnehmen. Wir haben so das erste Mal einen Zahnarzttermin ruhig geschafft.",
    },
    en: {
      previewLine: "What is still ahead. Big appointments stop arriving suddenly.",
      bodyMd:
        "This is what is still ahead. A big appointment must not appear out of nowhere. Your child can come along step by step. This is how we got through a dentist visit calmly for the first time.",
    },
  },
  {
    hubSlug: "hub-documents",
    cards: hubCardSlugs("hub-documents"),
    de: {
      previewLine: "Dokumente. Aus Papier wird Zusammenhang.",
      bodyMd:
        "Hier liegen Berichte und Briefe, die euch betreffen. Sie bleiben nicht Papier im Ordner. Was drinsteht, taucht dort wieder auf, wo es gebraucht wird. Suchen entfällt.",
    },
    en: {
      previewLine: "Documents. Paper turns into context.",
      bodyMd:
        "This is where reports and letters live. They do not stay paper in a folder. What is inside shows up where it is needed. No more searching.",
    },
  },
  {
    hubSlug: "hub-templates",
    cards: hubCardSlugs("hub-templates"),
    de: {
      previewLine: "Vorlagen. Einen guten Tag einmal bauen.",
      bodyMd:
        "Ein guter Tag entsteht hier einmal. Danach setzt du ihn in Sekunden ein. Bei uns gibt es Schultag, Wochenende und Krankheitstag. Mehr braucht es meistens nicht.",
    },
    en: {
      previewLine: "Templates. Build a good day once.",
      bodyMd:
        "A good day is built here once. After that you place it in seconds. We keep a school day, a weekend and a sick day. That is usually all it takes.",
    },
  },
  {
    hubSlug: "hub-queue",
    cards: hubCardSlugs("hub-queue"),
    de: {
      previewLine: "Die Warteschlange. Der Vorrat für schwierige Momente.",
      bodyMd:
        "Das ist unser Vorrat für schwierige Momente. Hier stehen Aktivitäten, die bei euch wirklich funktionieren. Platzt ein Plan, greift Bär hier hinein. Die Frage „was jetzt?“ ist dann schon beantwortet.",
    },
    en: {
      previewLine: "The queue. Your reserve for hard moments.",
      bodyMd:
        "This is our reserve for hard moments. It holds activities that really work for your child. When a plan falls apart, the bear reaches in here. The question \"what now?\" is already answered.",
    },
  },
  {
    hubSlug: "hub-settings",
    cards: hubCardSlugs("hub-settings"),
    de: {
      previewLine: "Familie und Daten. Ein Stand für alle, die mitbetreuen.",
      bodyMd:
        "Hier hängt die Familie zusammen. Alle, die mitbetreuen, sehen denselben Stand. Keine Screenshots, keine Übergabezettel. Die Daten gehören euch, bezahlt wird mit einem Abo.",
    },
    en: {
      previewLine: "Family and data. One shared state for everyone who cares.",
      bodyMd:
        "This is where the family holds together. Everyone who helps sees the same state. No screenshots, no handover notes. The data belongs to you, and a subscription pays for it.",
    },
  },
  {
    hubSlug: "hub-admin",
    cards: hubCardSlugs("hub-admin"),
    de: {
      previewLine: "Die Grundlagen. Auch ohne Netz bleibt der Tag stehen.",
      bodyMd:
        "Das hier ist der Unterbau. Fällt das WLAN aus, läuft der Tag weiter. Texte ändere ich direkt an der Stelle, an der sie stehen. Unspektakulär, aber genau das trägt den Alltag.",
    },
    en: {
      previewLine: "The groundwork. The day holds even without a network.",
      bodyMd:
        "This is the groundwork. If the network drops, the day keeps running. Texts I change right where they stand. Unspectacular, and exactly what carries daily life.",
    },
  },
];

/** Flat rows for the sync: one per screen and language. */
export function hubIntroCatalogRows(): Array<{
  hubSlug: string;
  locale: "de" | "en";
  previewLine: string;
  bodyMd: string;
}> {
  return HUB_INTRO_CATALOG.flatMap((entry) =>
    (["de", "en"] as const).map((locale) => ({
      hubSlug: entry.hubSlug,
      locale,
      previewLine: entry[locale].previewLine,
      bodyMd: entry[locale].bodyMd,
    })),
  );
}

/** Every screen of the journey must own an intro — no silent gaps. */
export function missingHubIntroSlugs(): string[] {
  const known = new Set(HUB_INTRO_CATALOG.map((entry) => entry.hubSlug));
  return FEATURE_HUB_ORDER.filter((slug) => !known.has(slug));
}

/**
 * Screens whose card set moved away from the wording the intro was written
 * against. `stored` is the live card set (database), so the founder is told to
 * review an intro even when the code catalog itself did not change.
 */
export function driftedHubIntroSlugs(stored: Map<string, readonly string[]>): string[] {
  return HUB_INTRO_CATALOG.filter((entry) => {
    const live = stored.get(entry.hubSlug);
    if (!live) return false;
    return hubCardsFingerprint(live) !== hubCardsFingerprint(entry.cards);
  }).map((entry) => entry.hubSlug);
}
