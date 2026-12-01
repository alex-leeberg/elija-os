/**
 * featureCatalog — the curated source of truth for Elija OS features.
 *
 * MAINTENANCE RULE (same standing as the translation rule): whenever a
 * capability is built, changed, or removed that matches the definition below,
 * this catalog is updated in the SAME turn — German and English together — and
 * synced into `public.cms_features`. A drawer or a `/features` page that lies
 * about the product is worse than an empty one.
 *
 * What counts as a feature: a capability a parent benefits from knowing about,
 * that is genuinely unusual in this market. Not a button, not table stakes.
 * Shape: name (headline) → promise (subheadline) → two short body sentences:
 * pain → concrete mechanism → felt consequence → icon + colour world.
 *
 * Voice: the DE/EN copywriting cheat sheets in `/mnt/documents` are binding.
 * Claim, rhythm, forbidden vocabulary and bilingual delivery are reviewed here.
 *
 * The founder may rewrite any of these texts in the app. A later sync takes the
 * text here as the new baseline, so fold their wording in before syncing.
 */

import type { FeatureColorKey, FeatureIconKey } from "./featureItems";
import type { FeatureTier } from "./featureTier";

export type FeatureCopy = {
  headline: string;
  subheadline: string;
  body: string;
};

export type FeatureCatalogEntry = {
  slug: string;
  /** Founder's-Hub slug of the screen this feature lives on. */
  hubSlug: string;
  icon: FeatureIconKey;
  color: FeatureColorKey;
  /** 1–3 = hero slot on `/features`. */
  topRank?: number;
  /** Published Science Hub studies shown as citations on this feature card. */
  studySlugs?: string[];
  /** Overrides the default tier (main feature list below, else `update`). */
  tier?: FeatureTier;
  /** Changelog release an `update` card belongs to, e.g. "1.2". */
  release?: string;
  de: FeatureCopy;
  en: FeatureCopy;
};

/**
 * Main features: the reasons a family chooses Elija OS. Everything else in the
 * catalog is a smaller improvement and only appears in "Was ist neu".
 * New main features are proposed to the PO, never added here silently.
 */
export const MAIN_FEATURE_SLUGS: ReadonlySet<string> = new Set([
  "talker-mit-superkraeften",
  "nur-das-was-jetzt-dran-ist",
  "erledigt-schlitz",
  "mikroschritte",
  "veto-recht",
  "eigene-bildwelten",
  "eltern-sprechen-live",
  "energiehaushalt",
  "replan-schuetzt-vergangenes",
  "entlastungsmodus",
  "bear-als-mitdenker",
  "keine-freie-ki-fuer-kinder",
  "ki-erfaehrt-nie-wer-das-kind-ist",
  "essen-ohne-kampf",
  "safe-foods-ernst-nehmen",
  "stille-alarme",
  "logbuch-in-sekunden",
  "verlauf-als-beweis",
  "tagesvorlagen",
  "sequenz-intelligenz",
  "familie-statt-einzelkonto",
  "daten-die-euch-gehoeren",
  "offline-belastbar",
]);

/** Retroactive releases for the improvements shipped so far. */
const RELEASE_BY_SLUG: Record<string, string> = {
  "live-navi": "1.2",
  "plaene-zeigen-aktuelle-aktivitaet": "1.2",
  "pro-modus-in-der-kinderansicht": "1.2",
  "eine-stimme-klare-reihenfolge": "1.2",
};

export function catalogTier(entry: Pick<FeatureCatalogEntry, "slug" | "tier">): FeatureTier {
  return entry.tier ?? (MAIN_FEATURE_SLUGS.has(entry.slug) ? "major" : "update");
}

export function catalogRelease(entry: Pick<FeatureCatalogEntry, "slug" | "tier" | "release">): string | null {
  if (catalogTier(entry) !== "update") return null;
  return entry.release ?? RELEASE_BY_SLUG[entry.slug] ?? "1.1";
}

/** Section order on `/features` — the visitor's journey, not the DB order. */
export const FEATURE_HUB_ORDER = [
  "hub-kid",
  "hub-live",
  "hub-plan",
  "hub-brain",
  "hub-bear",
  "hub-symbols",
  "hub-nutrition",
  "hub-somatogram",
  "hub-logbook",
  "hub-history",
  "hub-timeline",
  "hub-documents",
  "hub-templates",
  "hub-queue",
  "hub-settings",
  "hub-admin",
] as const;

export const FEATURE_CATALOG: FeatureCatalogEntry[] = [
  {
    slug: "aktivitaet-gefuehrt-anlegen",
    hubSlug: "hub-live",
    icon: "history",
    color: "structure",
    de: {
      headline: "Neue Aktivität Schritt für Schritt",
      subheadline: "Eine Frage pro Bildschirm.",
      body: "Name, Kategorien, Bildbeschreibung, Bild und Stimme, Energie und Mitbestimmung – jeweils auf einem eigenen großen Bildschirm. Eine Vorschau zeigt, wie das Kind den Pause-Bildschirm sieht. Schließt du früh, merkt sich Elija OS den Entwurf, und der freie Modus mit allen Feldern bleibt jederzeit erreichbar.",
    },
    en: {
      headline: "New activity, step by step",
      subheadline: "One question per screen.",
      body: "Name, categories, picture description, picture and voice, energy and the child's say – each on its own large screen. A preview shows the pause screen your child will see. Close early and Elija OS keeps the draft, and free mode with every field stays one tap away.",
    },
  },
  // ─────────────────────────── Kinderansicht ───────────────────────────
  {
    slug: "plaene-zeigen-aktuelle-aktivitaet",
    hubSlug: "hub-live",
    icon: "history",
    color: "structure",
    de: {
      headline: "Immer die aktuelle Aktivität",
      subheadline: "Der Plan folgt. Der Verlauf bleibt.",
      body: "Änderst du Name, Bild oder Energie einer Aktivität, zeigen Plan, Live und Kinderansicht sofort die neue Version. Bewusste Änderungen für einen Tag und eigene Titel in Vorlagen bleiben erhalten. Erledigtes behält sein Abbild von damals – mit dezentem Hinweis, wenn die Aktivität inzwischen geändert wurde.",
    },
    en: {
      headline: "Always the current activity",
      subheadline: "The plan follows. History stays.",
      body: "Change an activity's name, picture or energy and Plan, Live and Kid View show the new version at once. Deliberate one-day changes and your own template titles are kept. Finished items keep their snapshot from back then – with a quiet note when the activity has changed since.",
    },
  },
  {
    slug: "eltern-sprechen-live",
    hubSlug: "hub-live",
    icon: "talk",
    color: "communication",
    de: {
      headline: "Aus der Ferne trösten",
      subheadline: "Der Bär sagt an. Oder deine echte Stimme.",
      body: "Aus Live lässt du den Bär die nächste Aktivität ansagen oder schickst eine Sprachnachricht bis 10 Sekunden. Sie erklingt auf jedem offenen Kindergerät – du siehst, ob sie gehört wurde. In der öffentlichen Demo spielt das Kindergerät aus Datenschutzgründen keine echten Aufnahmen ab.",
    },
    en: {
      headline: "Comfort from afar",
      subheadline: "The bear announces. Or your real voice.",
      body: "From Live, let the bear announce the next activity or send a voice message of up to 10 seconds. It plays on every open child device – and you see whether it was heard. For privacy, the public demo never plays real recordings on the child device.",
    },
  },
  {
    slug: "talker-mit-superkraeften",
    hubSlug: "hub-kid",
    icon: "talk",
    color: "communication",
    topRank: 1,
    studySlugs: ["bayesian-explanation-autistic-perception", "executive-dysfunction-in-autism"],
    de: {
      headline: "Sprechen mit Folgen",
      subheadline: "Dein Kind spricht. Der Tag hört zu.",
      body: "Ein Talker-Satz darf nicht im Lautsprecher enden. Er bucht Kraft, bewegt den Plan und erreicht dich am richtigen Ort. Umgekehrt sprichst du aus dem Live-Bereich zu deinem Kind: als Bär-Ansage oder mit deiner echten Stimme, bis 10 Sekunden, Lieblingsnachrichten zum erneuten Abspielen.",
    },
    en: {
      headline: "Speech that changes things",
      subheadline: "Your child speaks. The day listens.",
      body: "A talker sentence should not end at the speaker. It books energy, moves the plan and reaches you in context. In return you speak to your child from Live: as a bear announcement or in your own voice, up to 10 seconds, with favorites to play again.",
    },
  },
  {
    slug: "nur-das-was-jetzt-dran-ist",
    hubSlug: "hub-kid",
    icon: "clock",
    color: "calm",
    topRank: 2,
    studySlugs: ["executive-dysfunction-in-autism", "reduced-gabaergic-action-in-autism"],
    de: {
      headline: "Nur das, was jetzt dran ist",
      subheadline: "Ein Bild. Eine Aufgabe. Nicht der ganze Tag.",
      body: "Ein ganzer Tagesplan kann schon beim Hinsehen zu viel sein. Dein Kind sieht nur den Schritt, der jetzt zählt.",
    },
    en: {
      headline: "Only what matters now",
      subheadline: "One picture. One task. Never the whole day.",
      body: "A whole day can be too much before it even starts. Your child sees only the step that matters now.",
    },
  },
  {
    slug: "erledigt-schlitz",
    hubSlug: "hub-kid",
    icon: "check",
    color: "calm",
    de: {
      headline: "Der Erledigt-Schlitz",
      subheadline: "Fertig wird sichtbar. Und spürbar.",
      body: "Ein Häkchen bleibt abstrakt. Die Karte gleitet mit Bewegung und Ton in Erledigt; die nächste wartet schon, ohne Flackern oder Zurückspringen.",
    },
    en: {
      headline: "The done slot",
      subheadline: "Done becomes visible. And tangible.",
      body: "A tick stays abstract. The card glides into Done with movement and sound; the next is already waiting, without flicker or jumping back.",
    },
  },
  {
    slug: "mikroschritte",
    hubSlug: "hub-kid",
    icon: "plan",
    color: "structure",
    de: {
      headline: "Mikroschritte",
      subheadline: "Aus Zähneputzen werden machbare Schritte.",
      body: "Manchmal ist nicht die Aufgabe zu groß, nur der nächste Schritt. Elija OS macht ihn einzeln sichtbar. Das Fußspuren-Symbol auf der Jetzt-Karte öffnet die Schritte direkt; in der öffentlichen Demo erscheinen sie immer im Theme Klar.",
    },
    en: {
      headline: "Micro-steps",
      subheadline: "Brushing teeth becomes a series of doable steps.",
      body: "Sometimes the task is not too big, only the next step is. Elija OS shows it on its own. The footprints button on the Now card opens the steps directly; in the public demo they always appear in the Klar theme.",
    },
  },
  {
    slug: "veto-recht",
    hubSlug: "hub-kid",
    icon: "heart",
    color: "communication",
    studySlugs: ["extreme-demand-avoidance-onions", "polyvagal-perspective-autism"],
    de: {
      headline: "Flow statt stummes Veto",
      subheadline: "Regulation bleibt immer erreichbar. Der Plan bleibt trotzdem verlässlich.",
      body: "Der Flow-Knopf legt eine von den Eltern freigegebene Regulationsaktivität sofort vor die aktuelle Karte; die ursprüngliche Aktivität bleibt danach im Plan, auch bei festen Terminen. Pause zeigt Flow, Hilfe, Talker und Mama oder Papa als große Bilder im familienweit gewählten Talker-Theme; bei freien Aktivitäten auch eine andere Wahl, bei flexiblen zusätzlich Später. Klar ist der gut lesbare Standard, Eltern können Theme und Einzelbilder in der Talker-Verwaltung anpassen.",
    },
    en: {
      headline: "Flow instead of a silent veto",
      subheadline: "Regulation stays within reach. The plan remains dependable.",
      body: "The Flow button immediately places a parent-approved regulating activity before the current card; the original activity stays next, including fixed appointments. Pause shows Flow, help, the Talker and Mum or Dad as large pictures in the family-wide Talker theme; free activities also offer another choice, while flexible ones add Later. Clear is the legible default, and parents can customise the theme and individual pictures in the Talker editor.",
    },
  },
  {
    slug: "gefuehrter-modus",
    hubSlug: "hub-kid",
    icon: "shield",
    color: "calm",
    de: {
      headline: "Geführter Modus",
      subheadline: "Der Plan bleibt offen. YouTube bleibt draußen.",
      body: "Ein falscher Wisch kann den ganzen Übergang kippen. Die Kinderansicht bleibt geschlossen. Raus geht es nur mit Elterngeste.",
    },
    en: {
      headline: "Guided mode",
      subheadline: "The plan stays open. YouTube stays out.",
      body: "One wrong swipe can derail the whole transition. The child view stays closed. Leaving takes a parent gesture.",
    },
  },
  {
    slug: "eigene-bildwelten",
    hubSlug: "hub-kid",
    icon: "picture",
    color: "family",
    de: {
      headline: "Eigene Bildwelten",
      subheadline: "Seine Zahnbürste. Sein Sofa. Seine Welt.",
      body: "Fremde Piktogramme verlangen Übersetzung. Eigene Fotos und passende Bildwelten werden sofort erkannt.",
    },
    en: {
      headline: "Picture worlds that belong",
      subheadline: "Their toothbrush. Their sofa. Their world.",
      body: "Generic pictograms need translating. Familiar photos and matching picture worlds are recognised at once.",
    },
  },

  // ─────────────────────────── Live / Tagesplan ───────────────────────────
  {
    slug: "live-navi",
    hubSlug: "hub-live",
    icon: "clock",
    color: "structure",
    de: {
      headline: "Live-Navi statt Knopfwand",
      subheadline: "Jetzt sehen. Nächstes verstehen. Sofort handeln.",
      body: "Ein voller Tagesplan darf Eltern nicht ausbremsen. Der aktive Glasmarker fließt ruhig zwischen Live, Plan, Brain und Settings, während passende Ladeansichten den Seitenwechsel auffangen; die globale Live-Pill bleibt dabei montiert und zeigt Aktivität, Routinen-Schritt, Pause oder Abschluss ohne Reload.",
    },
    en: {
      headline: "Live navigation, not a wall of buttons",
      subheadline: "See now. Understand next. Act immediately.",
      body: "A full day plan should not slow parents down. The active glass marker flows calmly between Live, Plan, Brain and Settings while destination-shaped loading views bridge each page change; the global Live pill stays mounted and shows the activity, routine step, pause or completion without a reload.",
    },
  },
  {
    slug: "aktivitaet-direkt-einfuegen",
    hubSlug: "hub-live",
    icon: "picture",
    color: "family",
    de: {
      headline: "Aktivitäten dort einfügen, wo sie gebraucht werden",
      subheadline: "Platz markieren. Auswählen oder neu anlegen.",
      body: "Ein Plus öffnet die Aktivitätsleiste und eine gestrichelte Einfügezeile direkt nach der aktuellen Aktivität. Mehrere Aktivitäten landen nacheinander in Klick-Reihenfolge; beim Scrollen oder Ziehen rastet die Zeile von Lücke zu Lücke, nie in eine Routine und nie in die Vergangenheit. Zähler an „Zuvor“ und „Danach“ zeigen, wie viel erledigt ist und noch kommt.",
    },
    en: {
      headline: "Insert activities where they are needed",
      subheadline: "Mark the place. Choose or create.",
      body: "One plus opens the activity toolbox and a dashed insert row right after the current activity. Several activities land one after another in click order; while scrolling or dragging, the row snaps from gap to gap, never into a routine and never into the past. Counters on “Earlier” and “Next” show how much is done and still to come.",
    },
  },
  {
    slug: "pro-modus-in-der-kinderansicht",
    hubSlug: "hub-live",
    icon: "picture",
    color: "family",
    de: {
      headline: "Pro-Modus: den Tag direkt am Kinderbildschirm steuern",
      subheadline: "Bär halten. Ziehen, suchen, anlegen.",
      body: "Wer den Bären zwei Sekunden hält, ordnet den Tag direkt in der Kinderansicht: Bilder ziehen, auch das große Jetzt-Bild, Aktivitäten suchen oder neu anlegen. Schritte einer Routine sind markiert und lassen sich herausziehen; abgeschlossene Routinen bleiben gesperrt. Solange Pro an ist, bleibt der Bär stumm.",
    },
    en: {
      headline: "Pro mode: steer the day right on the child's screen",
      subheadline: "Hold the bear. Drag, search, create.",
      body: "Holding the bear for two seconds lets an adult reorder the day inside the kid view: drag pictures, including the big Now picture, search or create activities. Routine steps are marked and can be dragged out; finished routines stay locked. While Pro is on, the bear stays silent.",
    },
  },
  {
    slug: "energiehaushalt",
    hubSlug: "hub-live",
    icon: "energy",
    color: "energy",
    topRank: 3,
    studySlugs: ["extreme-demand-avoidance-onions", "interoception-autism-williams"],
    de: {
      headline: "Der Energie-Buchhalter",
      subheadline: "Der Tag rechnet mit Kraft. Nicht nur mit Uhrzeit.",
      body: "Ein kompakter Akku zeigt die verfügbare Tagesenergie. Zwei klare Emoji-Fragen erfassen Reaktion beim Start und relative Akku-Wirkung; daraus errechnet Elija OS das Label ++ bis −−, Übergangskosten und Nachhall. Die passende Welle macht das Ergebnis sichtbar und offene Vorschläge lassen sich in einer ruhigen Vollbild-Prüfung bestätigen.",
    },
    en: {
      headline: "The energy ledger",
      subheadline: "The day counts energy. Not just time.",
      body: "A compact battery shows the day's available energy. Two clear emoji questions capture the reaction at the start and the relative battery effect; Elija OS derives the ++ to −− label, transition cost and afterglow. A matching wave makes the result visible and open suggestions can be confirmed in a calm full-screen review.",
    },
  },
  {
    slug: "tagesprotokoll",
    hubSlug: "hub-live",
    icon: "notebook",
    color: "knowledge",
    de: {
      headline: "Der Tag führt Protokoll",
      subheadline: "Essen, Medizin und Sätze bleiben am richtigen Moment.",
      body: "Ein Chat verliert den Zusammenhang. Der Tag sammelt Antworten, Messwerte und Kindersätze direkt an der Aktivität. Mengen bleiben mit Bild, Quelle und Einheit korrigierbar, Energie-Vorschläge werden als einzelne Karten geprüft und derselbe Feed bleibt später ergänzbar, während Plan, Energie und Theme eingefroren bleiben.",
    },
    en: {
      headline: "The day keeps the record",
      subheadline: "Food, medicine and speech stay with the right moment.",
      body: "A chat loses context. The day collects answers, measurements and the child's words under the activity. Quantities stay correctable with image, source and unit, energy suggestions are reviewed as individual cards and the same feed remains completable while plan, energy and theme stay frozen.",
    },
  },
  {
    slug: "tageswechsel-nachts",
    hubSlug: "hub-live",
    icon: "moon",
    color: "calm",
    de: {
      headline: "Tage enden nicht um Mitternacht",
      subheadline: "Ein langer Abend bleibt derselbe Tag.",
      body: "Familien springen um null Uhr nicht auf morgen. Elija OS hält den Tag bis 02:50 zusammen.",
    },
    en: {
      headline: "Days do not end at midnight",
      subheadline: "A long evening stays part of the same day.",
      body: "Families do not jump to tomorrow at midnight. Elija OS keeps the day together until 2:50 am.",
    },
  },
  {
    slug: "eltern-on-the-loop",
    hubSlug: "hub-live",
    icon: "bell",
    color: "family",
    studySlugs: ["extreme-demand-avoidance-onions", "polyvagal-perspective-autism"],
    de: {
      headline: "Eltern on the loop",
      subheadline: "Dein Kind handelt. Du bleibst informiert.",
      body: "Du musst nicht jeden Tipp selbst machen. Dein Kind bucht. Du siehst es in Klartext und kannst korrigieren.",
    },
    en: {
      headline: "Parents on the loop",
      subheadline: "Your child acts. You stay informed.",
      body: "You do not have to make every tap yourself. Your child books it. You see it plainly and can correct it.",
    },
  },

  // ─────────────────────────── Planung ───────────────────────────
  {
    slug: "replan-schuetzt-vergangenes",
    hubSlug: "hub-plan",
    icon: "clock",
    color: "structure",
    de: {
      headline: "Umplanen ohne Radiergummi",
      subheadline: "Vergangenes bleibt. Nur die Zukunft bewegt sich.",
      body: "Ein neuer Plan darf den Vormittag nicht löschen. Elija OS sperrt das Erlebte und baut nur ab jetzt neu.",
    },
    en: {
      headline: "Replan without erasing",
      subheadline: "The past stays. Only the future moves.",
      body: "A new plan should not delete the morning. Elija OS locks what happened and rebuilds only from now.",
    },
  },
  {
    slug: "entlastungsmodus",
    hubSlug: "hub-plan",
    icon: "heart",
    color: "calm",
    de: {
      headline: "Entlastungsmodus",
      subheadline: "Voller Tag. Ein Tipp. Mehr Luft.",
      body: "Wenn der Akku fällt, fehlt Kraft zum Neuplanen. Ein Tipp streicht Verzichtbares und setzt Pausen.",
    },
    en: {
      headline: "Relief mode",
      subheadline: "Full day. One tap. Room to breathe.",
      body: "When the battery drops, replanning takes energy you do not have. One tap removes the optional and adds breaks.",
    },
  },
  {
    slug: "flexible-tage",
    hubSlug: "hub-plan",
    icon: "plan",
    color: "structure",
    de: {
      headline: "Flexible Tage",
      subheadline: "Struktur bleibt. Die Uhr geht.",
      body: "Ferien brauchen Reihenfolge ohne Termindruck. Die Aufgaben bleiben sichtbar. Das Tempo gehört deinem Kind.",
    },
    en: {
      headline: "Flexible days",
      subheadline: "The structure stays. The clock goes.",
      body: "Days off need order without deadlines. The tasks stay visible. The pace belongs to your child.",
    },
  },

  // ─────────────────────────── Brain / Bär ───────────────────────────
  {
    slug: "bear-als-mitdenker",
    hubSlug: "hub-brain",
    icon: "brain",
    color: "knowledge",
    de: {
      headline: "Bär denkt mit",
      subheadline: "Ein Vorschlag. Deine Entscheidung.",
      body: "Mental Load wächst im Hintergrund. Das Elija-Logo kennzeichnet Bär und seine Vorschläge überall eindeutig. Nichts ändert sich ohne dich.",
    },
    en: {
      headline: "Bear thinks with you",
      subheadline: "One suggestion. Your decision.",
      body: "Mental load grows in the background. The Elija logo identifies Bear and every suggestion consistently. Nothing changes without you.",
    },
  },
  {
    slug: "muster-statt-momentaufnahmen",
    hubSlug: "hub-brain",
    icon: "flask",
    color: "knowledge",
    studySlugs: ["attention-monotropism-autism", "executive-dysfunction-in-autism"],
    de: {
      headline: "Muster statt Momentaufnahmen",
      subheadline: "Forschung, Heute und Erinnerung in einem Fluss.",
      body: "Schlaf, Essen und Termine wirken oft später. Die Register verbinden Forschung, aktive Agenten, den heutigen Tag und das Langzeitgedächtnis. Im Brainboard bleiben Aufgaben, Zustand und Verantwortung jedes Agenten klar erkennbar.",
    },
    en: {
      headline: "Patterns, not snapshots",
      subheadline: "Research, today and memory in one flow.",
      body: "Sleep, food and appointments often show their effect later. The registers connect research, active agents, today and long-term memory. In the Brainboard, each agent’s task, state and responsibility stay clear.",
    },
  },
  {
    slug: "erklaerbare-eltern-hinweise",
    hubSlug: "hub-bear",
    icon: "shield",
    color: "knowledge",
    de: {
      headline: "Hinweise mit Begründung",
      subheadline: "Sehen, woher es kommt. Dann entscheiden.",
      body: "Ein Rat ohne Herkunft ist nur eine Behauptung. Jeder Hinweis zeigt seine Daten und seine Quelle.",
    },
    en: {
      headline: "Prompts with reasons",
      subheadline: "See where it came from. Then decide.",
      body: "Advice without provenance is only a claim. Every prompt shows its data and its source.",
    },
  },
  {
    slug: "keine-freie-ki-fuer-kinder",
    hubSlug: "hub-bear",
    icon: "shield",
    color: "calm",
    de: {
      headline: "Kein offener KI-Chat",
      subheadline: "Dein Kind bekommt geprüfte Sätze. Keine Blackbox.",
      body: "Freie Antworten gehören nicht auf das Kinder-iPad. Dein Kind nutzt kuratierte Bilder und Sätze. Bär arbeitet bei den Eltern.",
    },
    en: {
      headline: "No open AI chat",
      subheadline: "Your child gets approved phrases. No black box.",
      body: "Open-ended answers do not belong on a child's iPad. Your child uses curated pictures and phrases. Bear works with the parents.",
    },
  },
  {
    slug: "ki-erfaehrt-nie-wer-das-kind-ist",
    hubSlug: "hub-bear",
    icon: "shield",
    color: "knowledge",
    de: {
      headline: "Die KI erfährt nie, wer dein Kind ist",
      subheadline: "Der Name bleibt bei dir. Die KI sieht Platzhalter.",
      body: "Jeder Text und jedes Dokument geht nur anonymisiert zur KI: Name, Spitzname, Schule, Nummern und Adressen werden zu Platzhaltern. Die Antwort setzt die echten Namen erst bei dir wieder ein. Scans ohne Text gehen nur mit deiner Freigabe raus.",
    },
    en: {
      headline: "The AI never learns who your child is",
      subheadline: "The name stays with you. The AI sees placeholders.",
      body: "Every text and document reaches the AI only anonymized: name, nickname, school, numbers and addresses become placeholders. The answer restores the real names only on your side. Text-less scans only leave with your approval.",
    },
  },

  // ─────────────────────────── Symbole & Bildwelten ───────────────────────────
  {
    slug: "bildwerkstatt",
    hubSlug: "hub-symbols",
    icon: "camera",
    color: "family",
    de: {
      headline: "Die Bildwerkstatt",
      subheadline: "Was fehlt, bekommt ein Bild.",
      body: "Fertige Symbolsammlungen passen nie ganz. Foto oder gestaltetes Bild landen direkt beim richtigen Begriff.",
    },
    en: {
      headline: "The picture workshop",
      subheadline: "What is missing gets a picture.",
      body: "Finished symbol sets never quite fit. A photo or designed image lands directly on the right concept.",
    },
  },
  {
    slug: "ein-bild-pro-bildwelt",
    hubSlug: "hub-symbols",
    icon: "picture",
    color: "family",
    de: {
      headline: "Ein Bild pro Bildwelt",
      subheadline: "Der Stil wechselt. Nichts geht verloren.",
      body: "Ein neues Theme darf deine Sammlung nicht überschreiben. Jeder Begriff behält sein Bild pro Bildwelt.",
    },
    en: {
      headline: "One picture per picture world",
      subheadline: "The style changes. Nothing gets lost.",
      body: "A new theme should not overwrite your collection. Every concept keeps its picture for each picture world.",
    },
  },

  // ─────────────────────────── Ernährung ───────────────────────────
  {
    slug: "essen-ohne-kampf",
    hubSlug: "hub-nutrition",
    icon: "food",
    color: "energy",
    de: {
      headline: "Essen antippen",
      subheadline: "Kein Tagebuch. Ein Bild.",
      body: "Tippen und Schätzen scheitert mitten im Alltag. Ein Tap dokumentiert, was wirklich gegessen wurde.",
    },
    en: {
      headline: "Tap the food",
      subheadline: "No diary. One picture.",
      body: "Typing and estimating fail in real life. One tap records what was actually eaten.",
    },
  },
  {
    slug: "safe-foods-ernst-nehmen",
    hubSlug: "hub-nutrition",
    icon: "heart",
    color: "family",
    de: {
      headline: "Safe Foods ernst nehmen",
      subheadline: "Eure Namen. Eure Bilder. Kein Urteil.",
      body: "Eine fremde Lebensmittelliste kennt euer Zuhause nicht. Ihr pflegt genau das Essen, das wirklich da ist.",
    },
    en: {
      headline: "Safe foods taken seriously",
      subheadline: "Your names. Your pictures. No judgement.",
      body: "A generic food list does not know your home. You keep exactly the food that is really there.",
    },
  },

  // ─────────────────────────── Somatogramm ───────────────────────────
  {
    slug: "koerperdaten-im-kontext",
    hubSlug: "hub-somatogram",
    icon: "energy",
    color: "knowledge",
    studySlugs: ["interoception-autism-williams", "polyvagal-perspective-autism"],
    de: {
      headline: "Körperdaten im Kontext",
      subheadline: "Die Kurve bekommt einen Tag dazu.",
      body: "Ein Pulswert allein sagt wenig. Neben Essen, Aktivitäten und Sätzen bekommt er Zusammenhang.",
    },
    en: {
      headline: "Body data in context",
      subheadline: "The graph gets the day beside it.",
      body: "A heart-rate value says little on its own. Beside food, activities and speech, it gets context.",
    },
  },
  {
    slug: "stille-alarme",
    hubSlug: "hub-somatogram",
    icon: "bell",
    color: "calm",
    de: {
      headline: "Frühwarnung statt Rückblick",
      subheadline: "Belastung wird sichtbar. Während sie passiert.",
      body: "Der Ausschlag von heute Mittag hilft abends nicht mehr. Auffällige Muster melden sich im laufenden Tag.",
    },
    en: {
      headline: "Early warning, not hindsight",
      subheadline: "Strain becomes visible. While it is happening.",
      body: "A noon spike is little help by bedtime. Unusual patterns surface while the day is still running.",
    },
  },

  // ─────────────────────────── Logbuch ───────────────────────────
  {
    slug: "logbuch-in-sekunden",
    hubSlug: "hub-logbook",
    icon: "notebook",
    color: "structure",
    de: {
      headline: "Logbuch in Sekunden",
      subheadline: "Antippen statt Formulare ausfüllen.",
      body: "Was täglich getippt werden muss, wird nicht täglich erfasst. Große Räder und Kacheln machen aus Sekunden einen Verlauf.",
    },
    en: {
      headline: "A logbook in seconds",
      subheadline: "Tap instead of filling forms.",
      body: "What needs daily typing rarely gets logged daily. Large wheels and tiles turn seconds into a history.",
    },
  },

  // ─────────────────────────── Verlauf ───────────────────────────
  {
    slug: "verlauf-als-beweis",
    hubSlug: "hub-history",
    icon: "history",
    color: "knowledge",
    de: {
      headline: "Ein Verlauf, der trägt",
      subheadline: "Nicht erinnern. Zeigen.",
      body: "Im Termin fehlen oft genau die Beispiele, die zu Hause ständig passieren. Der Tag dokumentiert Zeiten, Abbrüche und Reaktionen nebenbei.",
    },
    en: {
      headline: "A history that holds up",
      subheadline: "Do not remember. Show.",
      body: "Appointments erase the examples that happen every day at home. The day records times, stops and reactions as they happen.",
    },
  },

  // ─────────────────────────── Timeline ───────────────────────────
  {
    slug: "zukunfts-timeline",
    hubSlug: "hub-timeline",
    icon: "timeline",
    color: "family",
    de: {
      headline: "Die Zukunfts-Timeline",
      subheadline: "Große Termine kommen nicht mehr plötzlich.",
      body: "Klinik, Einschulung oder Urlaub brauchen Vorlauf. Zukunftstage öffnen den passenden Termin oder Arztbrief; anstehende medizinische Unterlagen bleiben auch im Live-Tag sichtbar.",
    },
    en: {
      headline: "The future timeline",
      subheadline: "Big dates stop arriving suddenly.",
      body: "A clinic visit, school start or holiday needs a runway. Future days open the matching appointment or doctor letter, while upcoming medical documents remain visible in Live.",
    },
  },

  // ─────────────────────────── Dokumente ───────────────────────────
  {
    slug: "dokumente-die-mitreden",
    hubSlug: "hub-documents",
    icon: "document",
    color: "knowledge",
    de: {
      headline: "Dokumente, die mitreden",
      subheadline: "Aus Papier wird Kontext.",
      body: "Befunde im Ordner helfen dem heutigen Dienstag nicht. Elija OS verbindet sie mit dem, was im Alltag passiert.",
    },
    en: {
      headline: "Documents that join in",
      subheadline: "Paper becomes context.",
      body: "Reports in a folder cannot help this Tuesday. Elija OS connects them with what happens in daily life.",
    },
  },

  // ─────────────────────────── Vorlagen ───────────────────────────
  {
    slug: "tagesvorlagen",
    hubSlug: "hub-templates",
    icon: "plan",
    color: "structure",
    de: {
      headline: "Tagesvorlagen",
      subheadline: "Einmal bauen. Wieder leben.",
      body: "Jeden Morgen neu planen frisst Kraft. Schule, Ferien und Krankheit liegen als fertige Tage bereit.",
    },
    en: {
      headline: "Day templates",
      subheadline: "Build once. Live again.",
      body: "Rebuilding every morning burns energy. School, holiday and sick days wait ready to use.",
    },
  },
  {
    slug: "sequenz-intelligenz",
    hubSlug: "hub-templates",
    icon: "timeline",
    color: "energy",
    studySlugs: ["attention-monotropism-autism", "executive-dysfunction-in-autism"],
    de: {
      headline: "Vorlagen, die eure Reihenfolge lernen",
      subheadline: "Nicht weniger machen. Anders ordnen.",
      body: "Ein Tag kippt selten an einer Aktivität, sondern dort, wo zwei anstrengende Schritte ohne Pause aufeinandertreffen. Elija OS erkennt in euren echten Tagen wiederkehrende Ketten, Puffer und Reibung und passt die Vorlage nach festen Regeln an – jede Änderung lässt sich mit einem Tipp rückgängig machen. Tippst du im Live-Modus auf den Akku, siehst du die nächste Engstelle und was ein ruhiger Schritt davor ändern würde.",
    },
    en: {
      headline: "Templates that learn your order",
      subheadline: "Don't do less. Order it differently.",
      body: "A day rarely tips because of one activity – it tips where two demanding steps meet without a break. Elija OS spots recurring chains, buffers and friction in your real days and updates the template by fixed rules, every change undoable with one tap. Tap the battery in Live mode to see the next pinch point and what a calm step before it would change.",
    },
  },

  // ─────────────────────────── Warteschlange ───────────────────────────
  {
    slug: "ideen-warteschlange",
    hubSlug: "hub-queue",
    icon: "sparkle",
    color: "structure",
    de: {
      headline: "Die Ideen-Warteschlange",
      subheadline: "Was warten kann, wartet.",
      body: "Gute Ideen brauchen nicht sofort einen Termin. Sie bleiben liegen, bis Akku und Zeit passen.",
    },
    en: {
      headline: "The idea queue",
      subheadline: "What can wait, waits.",
      body: "A good idea does not need an instant deadline. It stays put until energy and time fit.",
    },
  },

  // ─────────────────────────── Einstellungen / Familie ───────────────────────────
  {
    slug: "familie-statt-einzelkonto",
    hubSlug: "hub-settings",
    icon: "family",
    color: "family",
    de: {
      headline: "Ein Stand für die Familie",
      subheadline: "Keine Screenshots. Keine Übergabeprotokolle.",
      body: "Wenn Wissen in einem Handy lebt, fragt der Rest hinterher. Beide Eltern sehen denselben Tag und dieselben Nachrichten.",
    },
    en: {
      headline: "One family. One shared day.",
      subheadline: "No screenshots. No handover report.",
      body: "When knowledge lives on one phone, everyone else has to ask. Both parents see the same day and the same messages.",
    },
  },
  {
    slug: "daten-die-euch-gehoeren",
    hubSlug: "hub-settings",
    icon: "shield",
    color: "calm",
    de: {
      headline: "Daten, die euch gehören",
      subheadline: "Abo statt Werbemodell.",
      body: "Die sensibelsten Daten eurer Familie sind kein Geschäftsmodell. Ihr bezahlt für Elija OS. Nicht mit euren Daten.",
    },
    en: {
      headline: "Data that belongs to you",
      subheadline: "Subscription, not surveillance.",
      body: "Your family's most sensitive data is not a business model. You pay for Elija OS. Not with your data.",
    },
  },
  {
    slug: "offline-belastbar",
    hubSlug: "hub-admin",
    icon: "shield",
    color: "structure",
    de: {
      headline: "Hält auch ohne Netz",
      subheadline: "Das WLAN fällt aus. Der Plan nicht.",
      body: "Eine weiße Wandtafel zerstört Vertrauen. Die Kinderansicht läuft weiter und synchronisiert später.",
    },
    en: {
      headline: "Works without a network",
      subheadline: "The Wi-Fi drops. The plan does not.",
      body: "A blank wall display destroys trust. The child view keeps going and syncs later.",
    },
  },
  {
    slug: "eine-stimme-klare-reihenfolge",
    hubSlug: "hub-kid",
    icon: "bell",
    color: "communication",
    de: {
      headline: "Eine Stimme, klare Reihenfolge",
      subheadline: "Nichts redet durcheinander.",
      body: "Bär, Talker und Essensfrage teilen sich einen Lautsprecher. Das Kind hat immer Vorrang. Nach „Frühstück ist fertig“ fragt der Bär, was es gegessen hat, und nennt die nächste Karte erst, wenn die Frage beantwortet ist.",
    },
    en: {
      headline: "One voice, clear order",
      subheadline: "Nothing talks over anything.",
      body: "The bear, the talker and the meal question share one speaker. The child always comes first. After “Breakfast is done” the bear asks what was eaten and names the next card only once the question is answered.",
    },
  },
  {
    slug: "eigene-stimme-aufnehmen",
    hubSlug: "hub-kid",
    icon: "voice",
    color: "communication",
    de: {
      headline: "Eine Stimme aus der Familie",
      subheadline: "Einmal aufnehmen. Immer wieder sprechen.",
      body: "Eine Standardstimme klingt fremd. Du nimmst den Satz einmal auf. Alte Fassungen bleiben ohne neue Kosten verfügbar.",
    },
    en: {
      headline: "A voice from the family",
      subheadline: "Record once. Speak it again and again.",
      body: "A standard voice sounds unfamiliar. Record the sentence once. Earlier takes remain available at no extra cost.",
    },
  },
  {
    slug: "feste-plaetze-fuer-worte",
    hubSlug: "hub-kid",
    icon: "talk",
    color: "communication",
    de: {
      headline: "Worte bleiben, wo sie sind",
      subheadline: "Acht Plätze. Kein Suchen.",
      body: "Verschobene Kacheln nehmen motorische Sicherheit. Bilder und Sätze dürfen wechseln. Ihre Plätze nicht.",
    },
    en: {
      headline: "Words stay where they are",
      subheadline: "Eight places. No hunting.",
      body: "Moving tiles breaks motor memory. Pictures and phrases may change. Their places do not.",
    },
  },
  {
    slug: "kinderansicht-ohne-ausweg",
    hubSlug: "hub-kid",
    icon: "shield",
    color: "calm",
    de: {
      headline: "Keine Abzweigung ins Internet",
      subheadline: "Plan rein. Ablenkung raus.",
      body: "Ein falscher Knopf führt schnell zu Video, Shop oder Kamera. Diese Ansicht kennt keinen davon.",
    },
    en: {
      headline: "No side door to the internet",
      subheadline: "Plan in. Distraction out.",
      body: "One wrong button can lead to video, shop or camera. This view has none of them.",
    },
  },
  {
    slug: "energie-badges-verstehen",
    hubSlug: "hub-live",
    icon: "energy",
    color: "energy",
    de: {
      headline: "Sichtbar, was Kraft kostet",
      subheadline: "Jede Aktivität zeigt ihre Buchung.",
      body: "Sechs Labels von ++ bis −−− zeigen schnell, was eine Aktivität gibt oder kostet. Die konkrete Zahl bleibt separat prüfbar; der Akku erklärt heute, Nachhall den nächsten Morgen. Die Modellseite lässt sich teilen, als Klartext kopieren oder als gestaltetes PDF-Whitepaper herunterladen.",
    },
    en: {
      headline: "See what costs energy",
      subheadline: "Every activity shows its entry.",
      body: "Six labels from ++ to −−− quickly show what an activity gives or costs. The exact number stays separately inspectable; the battery explains today and carry-over the next morning. The model page can be shared, copied as plain text or downloaded as a designed PDF whitepaper.",
    },
  },
  {
    slug: "nachrichten-am-richtigen-ort",
    hubSlug: "hub-live",
    icon: "bell",
    color: "communication",
    de: {
      headline: "Gesagtes bleibt im Zusammenhang",
      subheadline: "Satz. Uhrzeit. Aktivität.",
      body: "Ein Chat sagt wann. Nicht wobei. Elija OS hängt jede Nachricht an den Moment im Tag.",
    },
    en: {
      headline: "Speech keeps its context",
      subheadline: "Sentence. Time. Activity.",
      body: "A chat tells you when. Not during what. Elija OS anchors every message to its moment in the day.",
    },
  },
  {
    slug: "stiller-tag",
    hubSlug: "hub-plan",
    icon: "clock",
    color: "calm",
    de: {
      headline: "Ruhezeiten, die gelten",
      subheadline: "Nachts bleibt es still.",
      body: "Eine Meldung um drei Uhr ist kein Beistand. Hinweise warten bis morgens. Nur Dringendes darf durch.",
    },
    en: {
      headline: "Quiet hours that hold",
      subheadline: "Night stays quiet.",
      body: "A notification at 3 am is not support. Prompts wait until morning. Only the urgent gets through.",
    },
  },
  {
    slug: "gespeicherte-routinen",
    hubSlug: "hub-plan",
    icon: "plan",
    color: "structure",
    de: {
      headline: "Routinen als Bausteine",
      subheadline: "Einmal bauen. In Sekunden einsetzen.",
      body: "Morgen und Abend sind zu groß für tägliche Handarbeit. Im Live-Navi klappen Routinen in direkt bedienbare Schritte mit ihrer eigenen Energiebuchung auf. Änderungen gelten für Vorlagen und kommende Tage, nie rückwirkend.",
    },
    en: {
      headline: "Routines as building blocks",
      subheadline: "Build once. Drop in within seconds.",
      body: "Mornings and bedtimes are too big for daily manual work. In Live navigation, routines expand into directly actionable steps with their own energy entries. Edits flow into templates and upcoming days, never backwards.",
    },
  },
  {
    slug: "vorschlaege-mit-veto",
    hubSlug: "hub-brain",
    icon: "brain",
    color: "knowledge",
    de: {
      headline: "Vorschläge mit Veto",
      subheadline: "Bär schlägt vor. Du entscheidest.",
      body: "Automatik ohne Nein macht Eltern zu Zuschauern. Jeder Vorschlag kommt mit Grund, Vorschau und Ablehnen.",
    },
    en: {
      headline: "Suggestions with a veto",
      subheadline: "Bear suggests. You decide.",
      body: "Automation without a no turns parents into spectators. Every suggestion comes with a reason, preview and reject button.",
    },
  },
  {
    slug: "wissen-mit-quelle",
    hubSlug: "hub-brain",
    icon: "flask",
    color: "knowledge",
    studySlugs: ["bayesian-explanation-autistic-perception", "intense-world-theory"],
    de: {
      headline: "Wissen mit Quelle",
      subheadline: "Nachlesen statt glauben.",
      body: "Ein Rat ohne Herkunft trägt nicht weit. Bär verlinkt die Studie. Fehlt sie, steht das ebenso klar da.",
    },
    en: {
      headline: "Knowledge with a source",
      subheadline: "Read it. Do not just trust it.",
      body: "Advice without provenance does not carry far. Bear links the study. If there is none, it says so just as clearly.",
    },
  },
  {
    slug: "eigene-fotos-statt-piktogramme",
    hubSlug: "hub-symbols",
    icon: "camera",
    color: "family",
    de: {
      headline: "Das eigene Bad. Nicht irgendeins.",
      subheadline: "Fotos aus eurem Zuhause.",
      body: "Ein Normsymbol zeigt eine fremde Welt. Eigene Fotos zeigen den Ort, an dem der Schritt wirklich passiert.",
    },
    en: {
      headline: "Your bathroom. Not any bathroom.",
      subheadline: "Photos from your own home.",
      body: "A standard symbol shows somebody else's world. Your photos show where the step really happens.",
    },
  },
  {
    slug: "schlaf-und-rhythmus",
    hubSlug: "hub-somatogram",
    icon: "clock",
    color: "calm",
    de: {
      headline: "Schlaf im Zusammenhang",
      subheadline: "Die Nacht steht nicht allein.",
      body: "Eine Schlafkurve erklärt keinen Tag. Neben Essen, Aktivitäten und Akku zeigt sie mögliche Muster.",
    },
    en: {
      headline: "Sleep in context",
      subheadline: "The night does not stand alone.",
      body: "A sleep graph does not explain a day. Beside food, activities and energy, it can reveal patterns.",
    },
  },
  {
    slug: "logbuch-fuer-termine",
    hubSlug: "hub-logbook",
    icon: "notebook",
    color: "knowledge",
    de: {
      headline: "Vorbereitet in den Termin",
      subheadline: "Wochen werden lesbar.",
      body: "Im Sprechzimmer ist der Alltag plötzlich weg. Elija OS bündelt Notizen, Energie und Ereignisse zum Mitnehmen.",
    },
    en: {
      headline: "Walk in prepared",
      subheadline: "Weeks become readable.",
      body: "Daily life disappears in the consulting room. Elija OS gathers notes, energy and events into something you can take with you.",
    },
  },
  {
    slug: "mehrere-kinder",
    hubSlug: "hub-settings",
    icon: "family",
    color: "family",
    de: {
      headline: "Platz für Geschwister",
      subheadline: "Eine Familie. Getrennte Tage.",
      body: "Ein Konto pro Kind zerreißt den Familienalltag. Jedes Kind bekommt eigenen Plan, eigene Bilder und eigene Stimme.",
    },
    en: {
      headline: "Room for siblings",
      subheadline: "One family. Separate days.",
      body: "One account per child splits family life apart. Each child gets their own plan, pictures and voice.",
    },
  },
  {
    slug: "elija-auf-englisch",
    hubSlug: "hub-settings",
    icon: "talk",
    color: "family",
    tier: "update",
    release: "1.3",
    de: {
      headline: "Elija OS auf Englisch",
      subheadline: "Eine Flagge. Alles in einer Sprache.",
      body: "Ein Tipp auf die Flagge stellt Website, Demo, Eltern- und Kinderansicht gemeinsam um – mit Aktivitäten, Routinen, Talker-Sätzen und Bär-Stimme. Gemeinsame Aktivitäten werden im Hintergrund übersetzt, eigene Texte lassen sich von Hand korrigieren.",
    },
    en: {
      headline: "Elija OS in English",
      subheadline: "One flag. Everything in one language.",
      body: "One tap on the flag switches the website, demo, parent and kid view together – activities, routines, talker sentences and the bear's voice included. Shared activities are translated in the background, and your own texts can be corrected by hand.",
    },
  },
  {
    slug: "essen-und-trinken-getrennt",
    hubSlug: "hub-nutrition",
    icon: "food",
    color: "family",
    tier: "update",
    release: "1.3",
    de: {
      headline: "Gegessen und getrunken",
      subheadline: "Packungen, Gläser und passende Sätze.",
      body: "Getränke heißen jetzt „getrunken“ statt „gegessen“. Essen zählt in Stück oder Packungen mit Viertel und Hälfte, Getränke in Glas oder Milliliter. Und der Talker zeigt jedes eingeblendete Bild, nicht mehr nur acht.",
    },
    en: {
      headline: "Eaten and drunk",
      subheadline: "Packs, glasses and fitting sentences.",
      body: "Drinks now say “drank” instead of “ate”. Food counts in pieces or packs with quarters and halves, drinks in glasses or millilitres. And the talker shows every visible picture, not just eight.",
    },
  },
  {
    slug: "zwei-klare-tarife",
    hubSlug: "hub-settings",
    icon: "heart",
    color: "family",
    tier: "update",
    release: "1.3",
    de: {
      headline: "Zwei klare Wege",
      subheadline: "9,90 € im Monat oder 179 € Lifetime.",
      body: "Keine Einrichtungsgebühr mehr: Monatlich mit 100 Fischen pro Monat oder einmal Lifetime mit 500 Fischen zum Start. Jeder Tarif hat seinen eigenen Knopf, und die 30-Tage-Garantie erstattet, was wirklich bezahlt wurde.",
    },
    en: {
      headline: "Two clear plans",
      subheadline: "€9.90 a month or €179 lifetime.",
      body: "No more setup fee: monthly with 100 fish each month, or lifetime once with 500 fish to start. Each plan has its own button, and the 30-day guarantee refunds what was actually paid.",
    },
  },
];

/** Every locale row that belongs in `public.cms_features`, in catalog order. */
export function featureCatalogRows(): Array<{
  slug: string;
  locale: "de" | "en";
  hubSlug: string;
  headline: string;
  subheadline: string;
  bodyMd: string;
  icon: FeatureIconKey;
  color: FeatureColorKey;
  sortOrder: number;
  topRank: number | null;
  studySlugs: string[];
  tier: FeatureTier;
  releaseVersion: string | null;
}> {
  const perHub = new Map<string, number>();
  const rows: ReturnType<typeof featureCatalogRows> = [];
  for (const entry of FEATURE_CATALOG) {
    const next = (perHub.get(entry.hubSlug) ?? 0) + 10;
    perHub.set(entry.hubSlug, next);
    for (const locale of ["de", "en"] as const) {
      const copy = entry[locale];
      rows.push({
        slug: entry.slug,
        locale,
        hubSlug: entry.hubSlug,
        headline: copy.headline,
        subheadline: copy.subheadline,
        bodyMd: copy.body,
        icon: entry.icon,
        color: entry.color,
        sortOrder: next,
        topRank: entry.topRank ?? null,
        studySlugs: entry.studySlugs ?? [],
        tier: catalogTier(entry),
        releaseVersion: catalogRelease(entry),
      });
    }
  }
  return rows;
}
