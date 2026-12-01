/**
 * talkSlotDescriptions — a ready-made picture brief for every place on the
 * speaking surface.
 *
 * The image workshop needs a sentence describing what should be visible before
 * it may ask the AI for a picture. Leaving that field empty meant every one of
 * the 30+ places had to be written by hand first, so "Mit KI erstellen" was
 * greyed out everywhere. Each place now ships with one short, concrete brief
 * per locale; parents can still overwrite it.
 *
 * Wording rules kept deliberately uniform, because a talker board only works
 * when its pictures look like one family: one subject, calm background, clear
 * outline, no text in the picture.
 */
import { TALK_BOARD, type TalkAreaId, type TalkPhraseId } from "./talkBoard";
import { talkAreaSlotKey } from "./talkSymbols";
import { TALK_PAUSE_ACTIONS } from "./talkPauseActions";
import { AUTOLOG_KINDS } from "../autolog/prompt";

export type TalkDescriptionLocale = "de" | "en";

const AREAS: Record<TalkAreaId, Record<TalkDescriptionLocale, string>> = {
  feeling: {
    de: "Das Gesicht eines Kindes mit ruhigem, freundlichem Ausdruck als Sinnbild für Gefühle.",
    en: "A child's face with a calm friendly expression, standing for feelings.",
  },
  body: {
    de: "Ein Kind zeigt mit der Hand auf seinen eigenen Bauch — Sinnbild für den Körper.",
    en: "A child pointing at its own tummy — standing for the body.",
  },
  food: {
    de: "Ein Teller mit einfachem Essen und einem Becher daneben.",
    en: "A plate with simple food and a cup beside it.",
  },
  wish: {
    de: "Ein Puzzleteil und ein Ball nebeneinander — Sinnbild für „Ich möchte etwas tun“.",
    en: "A puzzle piece next to a ball — standing for wanting to do something.",
  },
  people: {
    de: "Zwei erwachsene Umrisse und ein Kind, die zusammenstehen und lächeln.",
    en: "Two grown-up outlines and a child standing together and smiling.",
  },
  topic: {
    de: "Ein leuchtender Stern über einem offenen Buch — Sinnbild für das Lieblingsthema.",
    en: "A glowing star above an open book — standing for a favourite topic.",
  },
  wrong: {
    de: "Ein großes, ruhiges Ausrufezeichen, nicht erschreckend, nicht rot blitzend.",
    en: "A large calm exclamation mark, not scary, not flashing red.",
  },
  repair: {
    de: "Zwei runde Pfeile im Kreis — Sinnbild für „nochmal“ und „anders sagen“.",
    en: "Two round arrows in a circle — standing for saying it again or differently.",
  },
};

const PHRASES: Record<TalkPhraseId, Record<TalkDescriptionLocale, string>> = {
  "feeling.happy": {
    de: "Ein Kind lächelt breit, Augen zu freundlichen Bögen.",
    en: "A child smiling widely, eyes as friendly arcs.",
  },
  "feeling.excited": {
    de: "Ein Kind springt vor Freude, kleine Sterne um den Kopf.",
    en: "A child jumping with joy, small stars around its head.",
  },
  "feeling.unsure": {
    de: "Ein Kind zieht die Schultern hoch und schaut fragend, ein Fragezeichen daneben.",
    en: "A child shrugging and looking unsure, a question mark beside it.",
  },
  "feeling.sad": {
    de: "Ein Kind schaut nach unten, eine einzelne Träne an der Wange.",
    en: "A child looking down with a single tear on its cheek.",
  },
  "feeling.angry": {
    de: "Ein Kind mit zusammengezogenen Brauen und geballten Fäusten, nicht bedrohlich.",
    en: "A child with furrowed brows and clenched fists, not threatening.",
  },
  "feeling.empty": {
    de: "Ein Kind sitzt still da, Gesicht ohne Ausdruck, leerer Raum um ihn.",
    en: "A child sitting still, face without expression, empty space around it.",
  },
  "body.hungry": {
    de: "Ein Kind hält sich den Bauch und schaut auf einen leeren Teller.",
    en: "A child holding its tummy and looking at an empty plate.",
  },
  "body.thirsty": {
    de: "Ein Kind hält einen Becher Wasser zum Mund.",
    en: "A child lifting a cup of water to their mouth.",
  },
  "body.toilet": {
    de: "Eine geschlossene Toilettentür mit einfachem Toiletten-Piktogramm.",
    en: "A closed toilet door with a simple toilet pictogram.",
  },
  "body.pain": {
    de: "Ein Kind mit einem Pflaster am Arm, zeigt auf die Stelle.",
    en: "A child with a plaster on its arm, pointing at the spot.",
  },
  "body.tooLoud": {
    de: "Ein Kind hält sich beide Ohren zu, daneben ein durchgestrichener Lautsprecher.",
    en: "A child covering both ears, a crossed-out speaker beside them.",
  },
  "body.tooBright": {
    de: "Ein Kind hält die Hand über die Augen, eine helle Lampe daneben.",
    en: "A child shading their eyes with a hand, a bright lamp beside them.",
  },
  "body.tired": {
    de: "Ein Kind gähnt, ein Kissen und ein Mond daneben.",
    en: "A child yawning, a pillow and a moon beside it.",
  },
  "body.break": {
    de: "Ein Kind sitzt auf einem Kissen, daneben ein Pause-Zeichen aus zwei Balken.",
    en: "A child sitting on a cushion, a two-bar pause sign beside it.",
  },
  "people.wantParent": {
    de: "Ein Kind streckt die Arme nach zwei Erwachsenen aus, alle lächeln.",
    en: "A child reaching out to two grown-ups, everyone smiling.",
  },
  "wrong.something": {
    de: "Ein Kind hebt eine Hand, ein ruhiges Ausrufezeichen daneben.",
    en: "A child raising one hand, a calm exclamation mark beside it.",
  },
  "wrong.afraid": {
    de: "Ein Kind hält sich einen Teddy fest und schaut vorsichtig; keine bedrohlichen Elemente.",
    en: "A child holding a teddy tightly and looking cautious, with no threatening elements.",
  },
  "wrong.help": {
    de: "Eine große und eine kleine Hand greifen ineinander.",
    en: "A large hand and a small hand reaching for each other.",
  },
  "wrong.leave": {
    de: "Ein Kind geht durch eine offene Tür nach draußen.",
    en: "A child walking out through an open door.",
  },
  "repair.misunderstood": {
    de: "Zwei Sprechblasen, die aneinander vorbeigehen, eine mit Fragezeichen.",
    en: "Two speech bubbles passing each other, one with a question mark.",
  },
  "repair.other": {
    de: "Zwei Sprechblasen nebeneinander mit einem Pfeil dazwischen.",
    en: "Two speech bubbles side by side with an arrow between them.",
  },
  "repair.again": {
    de: "Ein runder Wiederholungspfeil über einer Sprechblase.",
    en: "A round repeat arrow above a speech bubble.",
  },
  "repair.louder": {
    de: "Ein Lautsprecher mit drei wachsenden Schallbögen.",
    en: "A speaker with three growing sound arcs.",
  },
};

const PAUSE_ACTIONS: Record<string, Record<TalkDescriptionLocale, string>> = {
  "talk.pause.flow": {
    de: "Ein Kind findet mit einer sanften, rhythmischen Bewegung wieder in seinen eigenen Takt; ruhige Wellen sind natürlich in die Szene eingebunden.",
    en: "A child returns to their own rhythm through a gentle rhythmic movement, with calm waves naturally integrated into the scene.",
  },
  "talk.pause.choice": {
    de: "Ein Kind entscheidet sich sichtbar zwischen zwei klar unterschiedlichen, konkreten Tätigkeiten.",
    en: "A child visibly choosing between two clearly different concrete activities.",
  },
  "talk.pause.delay": {
    de: "Ein Kind legt die aktuelle Tätigkeit sichtbar und behutsam für später zur Seite, ohne Uhr, Schrift oder Bedien-Symbol.",
    en: "A child carefully putting the current activity aside for later, without a clock, writing or interface symbol.",
  },
  "talk.pause.steps": {
    de: "Eine vertraute erwachsene Person macht einem Kind den ersten einfachen Handlungsschritt ruhig und konkret vor.",
    en: "A trusted adult calmly and concretely demonstrating the first simple action step to a child.",
  },
  "talk.pause.talk": {
    de: "Ein Kind wendet sich sichtbar sprechend an ein aufmerksames Gegenüber; die Kommunikation ist die klare Haupthandlung.",
    en: "A child visibly speaking to an attentive listener, with communication as the clear main action.",
  },
  "talk.pause.parents": {
    de: "Ein Kind sucht sichtbar Nähe, Kontakt und Unterstützung bei vertrauten Eltern.",
    en: "A child visibly seeking closeness, contact and support from trusted parents.",
  },
};

const AUTOLOG: Record<string, Record<TalkDescriptionLocale, string>> = {
  "talk.autolog.area": {
    de: "Ein Kind beantwortet ruhig eine einfache Frage zu seinem Tag.",
    en: "A child calmly answering one simple question about their day.",
  },
  "talk.autolog.food": {
    de: "Ein Kind zeigt, was es gegessen hat; ein Teller mit gut erkennbarem Essen.",
    en: "A child showing what they ate, with clearly recognisable food on a plate.",
  },
  "talk.autolog.weight": {
    de: "Zwei Füße stehen ruhig auf einer einfachen Personenwaage.",
    en: "Two feet standing calmly on a simple bathroom scale.",
  },
  "talk.autolog.medication": {
    de: "Eine Hand hält eine einzelne Medizinpackung neben einem Glas Wasser.",
    en: "A hand holding one medicine packet beside a glass of water.",
  },
  "talk.autolog.sleep": {
    de: "Ein Kind liegt zugedeckt und entspannt im Bett, Mond über dem Kissen.",
    en: "A child resting under a blanket in bed, a moon above the pillow.",
  },
  "talk.autolog.bowel": {
    de: "Eine geschlossene Badezimmertür mit einem einfachen Toiletten-Symbol.",
    en: "A closed bathroom door with a simple toilet symbol.",
  },
  "talk.autolog.note": {
    de: "Ein Kind teilt einer aufmerksamen erwachsenen Person etwas Wichtiges mit.",
    en: "A child sharing something important with an attentive adult.",
  },
};

/**
 * The ready-made brief for a place. `label` carries the family's own wording
 * for the family-fed places (food, people, topic), where no fixed text exists.
 */
export function talkSlotDescription(
  slotKey: string,
  locale: TalkDescriptionLocale,
  label?: string | null,
): string {
  const areaMatch = /^area\.(.+)$/.exec(slotKey);
  if (areaMatch) {
    const area = AREAS[areaMatch[1] as TalkAreaId];
    if (area) return area[locale];
  }
  const phrase = PHRASES[slotKey as TalkPhraseId];
  if (phrase) return phrase[locale];
  const pauseAction = PAUSE_ACTIONS[slotKey];
  // Pause actions are pure scene prompts. Their complete visual language comes
  // from the selected theme's exact design prompt in buildSymbolPrompt.
  if (pauseAction) return pauseAction[locale];
  const autolog = AUTOLOG[slotKey];
  if (autolog) return autolog[locale];

  const dynamic = /^talk\.(food|people|topic)\./.exec(slotKey);
  if (dynamic && label && label.trim().length > 0) {
    const name = label.trim();
    const core =
      dynamic[1] === "people"
        ? locale === "de"
          ? `${name} als freundlicher Umriss einer Person, die dem Kind zuwinkt.`
          : `${name} as a friendly outline of a person waving at the child.`
        : dynamic[1] === "food"
          ? locale === "de"
            ? `${name} auf einem einfachen Teller, gut erkennbar.`
            : `${name} on a simple plate, easy to recognise.`
          : locale === "de"
            ? `${name} als einzelnes, klar erkennbares Bild.`
            : `${name} as a single, clearly recognisable picture.`;
    return core;
  }
  return "";
}

/** Every fixed place with its brief — used by tests and by seeding. */
export function allTalkSlotDescriptions(
  locale: TalkDescriptionLocale,
): Array<{ slotKey: string; description: string }> {
  const rows: Array<{ slotKey: string; description: string }> = [];
  for (const area of TALK_BOARD) {
    rows.push({
      slotKey: talkAreaSlotKey(area.id),
      description: talkSlotDescription(talkAreaSlotKey(area.id), locale),
    });
    for (const phrase of area.phrases) {
      rows.push({ slotKey: phrase.id, description: talkSlotDescription(phrase.id, locale) });
    }
  }
  for (const action of TALK_PAUSE_ACTIONS) {
    rows.push({ slotKey: action.key, description: talkSlotDescription(action.key, locale) });
  }
  rows.push({
    slotKey: "talk.autolog.area",
    description: talkSlotDescription("talk.autolog.area", locale),
  });
  for (const kind of AUTOLOG_KINDS) {
    const slotKey = `talk.autolog.${kind}`;
    rows.push({ slotKey, description: talkSlotDescription(slotKey, locale) });
  }
  return rows;
}
