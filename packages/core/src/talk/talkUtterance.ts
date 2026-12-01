/**
 * talkUtterance — the closed sentence kit of the talker.
 *
 * Same principle as `voice/utterance.ts`: nothing is generated freely. Each
 * phrase has exactly one wording per locale, forever, so every clip is
 * produced once, cached on the device and replayed offline for free.
 *
 * All talker lines are spoken in the CHILD's voice — the child is speaking,
 * not the bear.
 */
import type { VoiceLocale, VoiceSpeaker } from "../voice/utterance";
import type { TalkPhraseId } from "./talkBoard";

export const TALK_SPEAKER: VoiceSpeaker = "child";

const TEXTS: Record<VoiceLocale, Record<TalkPhraseId, string>> = {
  de: {
    "feeling.happy": "Ich bin froh.",
    "feeling.excited": "Ich bin aufgeregt.",
    "feeling.unsure": "Ich bin unsicher.",
    "feeling.sad": "Ich bin traurig.",
    "feeling.angry": "Ich bin wütend.",
    "feeling.empty": "Ich bin leer.",
    "body.hungry": "Ich habe Hunger.",
    "body.thirsty": "Ich habe Durst.",
    "body.toilet": "Ich muss auf die Toilette.",
    "body.pain": "Ich habe Schmerzen.",
    "body.tooLoud": "Es ist zu laut.",
    "body.tooBright": "Es ist zu hell.",
    "body.tired": "Ich bin müde.",
    "body.break": "Ich brauche eine Pause.",
    "people.wantParent": "Ich möchte zu Mama oder Papa.",
    "wrong.something": "Etwas stimmt nicht.",

    "wrong.afraid": "Ich habe Angst.",
    "wrong.help": "Ich brauche Hilfe.",
    "wrong.leave": "Ich möchte hier weg.",
    "repair.misunderstood": "Du hast mich falsch verstanden.",
    "repair.other": "Ich meine etwas anderes.",
    "repair.again": "Nochmal bitte.",
    "repair.louder": "Bitte lauter.",
  },
  en: {
    "feeling.happy": "I am happy.",
    "feeling.excited": "I am excited.",
    "feeling.unsure": "I feel unsure.",
    "feeling.sad": "I am sad.",
    "feeling.angry": "I am angry.",
    "feeling.empty": "I feel empty.",
    "body.hungry": "I am hungry.",
    "body.thirsty": "I am thirsty.",
    "body.toilet": "I need the toilet.",
    "body.pain": "I am in pain.",
    "body.tooLoud": "It is too loud.",
    "body.tooBright": "It is too bright.",
    "body.tired": "I am tired.",
    "body.break": "I need a break.",
    "people.wantParent": "I want to see mum or dad.",
    "wrong.something": "Something is wrong.",

    "wrong.afraid": "I am afraid.",
    "wrong.help": "I need help.",
    "wrong.leave": "I want to leave.",
    "repair.misunderstood": "You misunderstood me.",
    "repair.other": "I mean something else.",
    "repair.again": "Again, please.",
    "repair.louder": "Louder, please.",
  },
};

/** The one wording of this phrase, or `null` for an unknown id. */
export function talkPhraseText(id: TalkPhraseId, locale: VoiceLocale): string | null {
  return TEXTS[locale]?.[id] ?? TEXTS.de[id] ?? null;
}

/** Every talker line of one locale — the full clip pack to pre-produce. */
export function allTalkTexts(
  locale: VoiceLocale,
): Array<{ id: TalkPhraseId; text: string; speaker: VoiceSpeaker }> {
  const table = TEXTS[locale] ?? TEXTS.de;
  return (Object.keys(table) as TalkPhraseId[]).map((id) => ({
    id,
    text: table[id],
    speaker: TALK_SPEAKER,
  }));
}

/** Is this a wording the talker owns? Guards the server against free text. */
export function isTalkText(text: string, locale: VoiceLocale): boolean {
  const table = TEXTS[locale] ?? TEXTS.de;
  const needle = text.replace(/\s+/g, " ").trim();
  return Object.values(table).some((value) => value === needle);
}
