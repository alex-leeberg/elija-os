/**
 * Focus Mode — the activity-scoped speaking surface of the Kid View.
 *
 * Tapping the big card zooms into the current activity: the plan steps back
 * and a SMALL, FIXED set of sentences that fit this situation appears
 * (AAC "activity page" / visual scene display). Pure presentation: speaking
 * a sentence never changes the plan.
 *
 * Sources, merged per activity (`concept_key`):
 *   canon defaults (this file, reviewed by the PO)  <  family rows
 *   (`focus_phrase_links`, family wins field by field: order + hidden).
 * Two anchors are always present so the child is never stuck: "done" first,
 * "help" last.
 */

/** @deprecated Focus no longer caps tiles; parents decide. */
export const FOCUS_MAX_TILES = 12;
export const FOCUS_ANCHOR_DONE = "focus.done";
export const FOCUS_ANCHOR_HELP = "wrong.help";

/** Focus-only sentences (not on the general board). Text per locale. */
export const FOCUS_PHRASES: Record<string, { de: string; en: string; glyph: string }> = {
  "focus.done": { de: "Ich bin fertig.", en: "I am done.", glyph: "✅" },
  "focus.soapEmpty": { de: "Die Seife ist leer.", en: "The soap is empty.", glyph: "🧼" },
  "focus.towel": { de: "Kannst du mir bitte ein Handtuch geben?", en: "Can you please give me a towel?", glyph: "🧻" },
  "focus.tooHot": { de: "Das Wasser ist zu heiß.", en: "The water is too hot.", glyph: "🔥" },
  "focus.tooCold": { de: "Das ist zu kalt.", en: "That is too cold.", glyph: "🧊" },
  "focus.enjoyMeal": { de: "Guten Appetit!", en: "Enjoy your meal!", glyph: "🍽️" },
  "focus.more": { de: "Ich möchte mehr, bitte.", en: "More, please.", glyph: "➕" },
  "focus.full": { de: "Ich bin satt.", en: "I am full.", glyph: "🙂" },
  "focus.tasty": { de: "Das schmeckt lecker.", en: "This is tasty.", glyph: "😋" },
  "focus.notTasty": { de: "Das mag ich nicht.", en: "I don't like this.", glyph: "🙅" },
  "focus.howLong": { de: "Wie lange noch?", en: "How much longer?", glyph: "⏳" },
  "focus.whereGoing": { de: "Wohin fahren wir?", en: "Where are we going?", glyph: "🗺️" },
  "focus.music": { de: "Kannst du Musik anmachen?", en: "Can you put on music?", glyph: "🎵" },
  "focus.myTurn": { de: "Ich bin dran.", en: "It's my turn.", glyph: "🙋" },
  "focus.yourTurn": { de: "Du bist dran.", en: "Your turn.", glyph: "👉" },
  "focus.playWithMe": { de: "Spielst du mit mir?", en: "Will you play with me?", glyph: "🤝" },
  "focus.lookAtThis": { de: "Schau mal!", en: "Look at this!", glyph: "👀" },
  "focus.stop": { de: "Stopp, bitte.", en: "Stop, please.", glyph: "✋" },
  "focus.slower": { de: "Bitte langsamer.", en: "Slower, please.", glyph: "🐢" },
  // Birthday — new curated set.
  "focus.happyBirthday": { de: "Alles Gute zum Geburtstag!", en: "Happy birthday!", glyph: "🎂" },
  // Both songs keep their own language in every locale (a song is not translated).
  "focus.birthdaySongDe": {
    de: "Zum Geburtstag viel Glück, zum Geburtstag viel Glück, zum Geburtstag, liebes Geburtstagskind, zum Geburtstag viel Glück!",
    en: "Zum Geburtstag viel Glück, zum Geburtstag viel Glück, zum Geburtstag, liebes Geburtstagskind, zum Geburtstag viel Glück!",
    glyph: "🎶",
  },
  "focus.birthdaySongEn": {
    de: "Happy birthday to you, happy birthday to you, happy birthday, dear birthday child, happy birthday to you!",
    en: "Happy birthday to you, happy birthday to you, happy birthday, dear birthday child, happy birthday to you!",
    glyph: "🎵",
  },
  "focus.thanksInvite": { de: "Vielen Dank für die Einladung.", en: "Thank you for inviting me.", glyph: "💌" },
  "focus.howAreYou": { de: "Wie geht es dir?", en: "How are you?", glyph: "👋" },
  "focus.howWasDay": { de: "Wie war dein Tag?", en: "How was your day?", glyph: "☀️" },
  "focus.cake": { de: "Darf ich bitte Kuchen haben?", en: "May I have some cake, please?", glyph: "🍰" },
  "focus.present": { de: "Ich habe ein Geschenk für dich.", en: "I have a present for you.", glyph: "🎁" },
  "focus.openPresent": { de: "Pack es aus!", en: "Open it!", glyph: "🎉" },
  "focus.thankYou": { de: "Danke!", en: "Thank you!", glyph: "🙏" },
  "focus.bye": { de: "Tschüss, bis bald!", en: "Bye, see you soon!", glyph: "👋" },
  // Mama's birthday — family set, every sentence speaks to Mama (2026-11-08).
  "focus.mama.happyBirthday": { de: "Alles Gute zum Geburtstag, Mama!", en: "Happy birthday, Mum!", glyph: "🎂" },
  "focus.mama.songDe": {
    de: "Zum Geburtstag viel Glück, zum Geburtstag viel Glück, zum Geburtstag, liebe Mama, zum Geburtstag viel Glück!",
    en: "Zum Geburtstag viel Glück, zum Geburtstag viel Glück, zum Geburtstag, liebe Mama, zum Geburtstag viel Glück!",
    glyph: "🎶",
  },
  "focus.mama.songEn": {
    de: "Happy birthday to you, happy birthday to you, happy birthday, dear Mama, happy birthday to you!",
    en: "Happy birthday to you, happy birthday to you, happy birthday, dear Mama, happy birthday to you!",
    glyph: "🎵",
  },
  "focus.mama.present": { de: "Mama, ich habe ein Geschenk für dich.", en: "Mum, I have a present for you.", glyph: "🎁" },
  "focus.mama.best": { de: "Du bist die beste Mama der Welt!", en: "You are the best mum in the world!", glyph: "🌟" },
  "focus.mama.loveYou": { de: "Ich hab dich lieb, Mama.", en: "I love you, Mum.", glyph: "❤️" },
  "focus.mama.wish": { de: "Mama, was wünschst du dir?", en: "Mum, what do you wish for?", glyph: "💭" },
  "focus.mama.candle": { de: "Mama, puste die Kerze aus!", en: "Mum, blow out the candle!", glyph: "🕯️" },
  "focus.mama.cake": { de: "Mama, wollen wir zusammen Kuchen essen?", en: "Mum, shall we eat cake together?", glyph: "🍰" },
  "focus.mama.hug": { de: "Mama, ich will dich umarmen.", en: "Mum, I want to hug you.", glyph: "🤗" },
  // Conversation — comfort and joy in talking, not only needs (2026-11-07).
  "focus.yes": { de: "Ja.", en: "Yes.", glyph: "👍" },
  "focus.no": { de: "Nein.", en: "No.", glyph: "👎" },
  "focus.dontKnow": { de: "Ich weiß es nicht.", en: "I don't know.", glyph: "🤷" },
  "focus.tellStory": { de: "Erzähl mir eine Geschichte.", en: "Tell me a story.", glyph: "📖" },
  "focus.readToMe": { de: "Liest du mir etwas vor?", en: "Will you read to me?", glyph: "📚" },
  "focus.listenMusic": { de: "Wollen wir Musik hören?", en: "Shall we listen to music?", glyph: "🎶" },
  "focus.singTogether": { de: "Wollen wir zusammen singen?", en: "Shall we sing together?", glyph: "🎤" },
  "focus.tellJoke": { de: "Erzähl mir einen Witz!", en: "Tell me a joke!", glyph: "😄" },
  "focus.funny": { de: "Das ist lustig!", en: "That is funny!", glyph: "😂" },
  "focus.likeThis": { de: "Das gefällt mir.", en: "I like this.", glyph: "💛" },
  "focus.tellMore": { de: "Erzähl mir mehr!", en: "Tell me more!", glyph: "💬" },
  "focus.whatIsThat": { de: "Was ist das?", en: "What is that?", glyph: "❓" },
  "focus.why": { de: "Warum?", en: "Why?", glyph: "🤔" },
  "focus.whatDoing": { de: "Was machst du gerade?", en: "What are you doing?", glyph: "👀" },
  "focus.yourName": { de: "Wie heißt du?", en: "What is your name?", glyph: "🙋" },
  "focus.loveYou": { de: "Ich hab dich lieb.", en: "I love you.", glyph: "❤️" },
  "focus.missYou": { de: "Ich habe dich vermisst.", en: "I missed you.", glyph: "🤗" },
  "focus.wellDone": { de: "Das hast du toll gemacht!", en: "You did great!", glyph: "🌟" },
  "focus.myDay": { de: "Ich erzähle dir von meinem Tag.", en: "Let me tell you about my day.", glyph: "🗣️" },
  "focus.wantToShow": { de: "Ich will dir etwas zeigen.", en: "I want to show you something.", glyph: "🫴" },
  // Knete spielen — activity set (2026-11-19).
  "focus.knete.rollen": { de: "Wir rollen die Knete.", en: "We roll the play dough.", glyph: "🫓" },
  "focus.knete.pfannkuchen": { de: "Wir machen Knete-Pfannkuchen.", en: "We make play dough pancakes.", glyph: "🥞" },
  "focus.knete.turm": { de: "Wir machen einen Turm.", en: "We make a tower.", glyph: "🗼" },
  "focus.knete.schlange": { de: "Wir machen eine Schlange.", en: "We make a snake.", glyph: "🐍" },
  "focus.knete.messer": { de: "Wir schneiden mit dem Messer.", en: "We cut with the knife.", glyph: "🔪" },
  "focus.knete.kugeln": { de: "Wir rollen Kugeln.", en: "We roll balls.", glyph: "⚪" },
  "focus.knete.formen": { de: "Wir stechen Formen aus.", en: "We cut out shapes.", glyph: "⭐" },
  "focus.knete.druecken": { de: "Ganz fest drücken!", en: "Press really hard!", glyph: "✊" },
  "focus.knete.doseAuf": { de: "Dose aufmachen, bitte.", en: "Open the tub, please.", glyph: "🫙" },
  "focus.knete.farbeTauschen": { de: "Wollen wir Farben tauschen?", en: "Shall we swap colours?", glyph: "🔄" },
  "focus.knete.deckelZu": { de: "Deckel drauf.", en: "Lid on.", glyph: "🧢" },
  "focus.knete.aufraeumen": { de: "Lass uns aufräumen.", en: "Let's tidy up.", glyph: "🧺" },
  // Colours — single words, reusable on any activity (2026-11-19).
  "focus.color.red": { de: "Rot", en: "Red", glyph: "🔴" },
  "focus.color.yellow": { de: "Gelb", en: "Yellow", glyph: "🟡" },
  "focus.color.blue": { de: "Blau", en: "Blue", glyph: "🔵" },
  "focus.color.green": { de: "Grün", en: "Green", glyph: "🟢" },
  "focus.color.orange": { de: "Orange", en: "Orange", glyph: "🟠" },
  "focus.color.purple": { de: "Lila", en: "Purple", glyph: "🟣" },
  "focus.color.pink": { de: "Rosa", en: "Pink", glyph: "🩷" },
  "focus.color.brown": { de: "Braun", en: "Brown", glyph: "🟤" },
  "focus.color.black": { de: "Schwarz", en: "Black", glyph: "⚫" },
  "focus.color.white": { de: "Weiß", en: "White", glyph: "⚪" },
};

/** Every canon key, for the review list and duplicate guards. */
export function focusCanonKeys(): string[] {
  return [...new Set(Object.values(FOCUS_CANON_DEFAULTS).flat())];
}

export function focusPhraseText(key: string, locale: "de" | "en"): string | null {
  const p = FOCUS_PHRASES[key];
  return p ? p[locale] : null;
}

const MEAL = ["focus.enjoyMeal", "focus.tasty", "focus.notTasty", "focus.more", "focus.full", "body.thirsty"];
const RIDE = ["focus.howLong", "focus.whereGoing", "focus.music", "body.toilet", "body.tooLoud", "body.break"];
const PLAY = ["focus.myTurn", "focus.yourTurn", "focus.playWithMe", "focus.lookAtThis", "feeling.happy", "body.break"];
const WASH = ["focus.soapEmpty", "focus.towel", "focus.tooHot", "focus.tooCold"];
const CARE = ["focus.stop", "focus.slower", "body.pain", "focus.howLong"];
const BIRTHDAY = [
  "focus.happyBirthday", "focus.birthdaySongDe", "focus.birthdaySongEn", "focus.thanksInvite", "focus.present", "focus.openPresent",
  "focus.howAreYou", "focus.cake", "body.break", "wrong.leave", "focus.bye",
];
const MAMA_BIRTHDAY = [
  "focus.mama.happyBirthday", "focus.mama.songDe", "focus.mama.songEn", "focus.mama.present", "focus.mama.wish",
  "focus.mama.candle", "focus.mama.cake", "focus.mama.best", "focus.mama.loveYou", "focus.mama.hug",
];
/** "Ich möchte …" tiles are the talker's activity wishes, keyed `wish:<concept_key>`. */
export const FOCUS_WISH_PREFIX = "wish:";
export const focusWishKey = (conceptKey: string) => `${FOCUS_WISH_PREFIX}${conceptKey}`;
export const focusWishConcept = (key: string): string | null =>
  key.startsWith(FOCUS_WISH_PREFIX) ? key.slice(FOCUS_WISH_PREFIX.length) || null : null;
const w = (...keys: string[]) => keys.map(focusWishKey);
/** Only wishes that are possible right there — no swimming pool in the kitchen. */
const ROOM_WISHES = w("lego-bauen", "kleben-basteln", "ein-puzzle-machen", "autos-spielen", "hot-wheels-spielen", "eisenbahn-spielen", "malen", "knete-spielen");
const GARDEN_WISHES = w("matschpfütze_springen", "wasser-spielen", "seifenblasen", "kreide-malen", "ball-spielen", "sandkasten-spielen", "schaukeln");
const PLAYGROUND_WISHES = w("schaukeln", "rutschen", "sandkasten-spielen", "ball-spielen", "fangen", "verstecken-spielen");
const TOGETHER_WISHES = w("brettspiel", "kartenspiel", "verstecken-spielen", "fangen", "ball-spielen", "lego-bauen");
const VISIT = ["focus.howAreYou", "focus.yourName", "focus.missYou", "focus.howWasDay", "focus.whatDoing", "focus.wantToShow", "focus.playWithMe", "focus.lookAtThis", "focus.thankYou", "focus.bye"];
const STORY = ["focus.tellStory", "focus.readToMe", "focus.tellMore", "focus.funny", "focus.whatIsThat", "focus.why", "focus.likeThis", "body.break"];
const MUSIC = ["focus.listenMusic", "focus.singTogether", "focus.likeThis", "body.tooLoud", "focus.more"];
const SCREEN = ["focus.funny", "focus.likeThis", "focus.whatIsThat", "body.tooLoud", "focus.howLong", "body.break"];
const CUDDLE = ["focus.loveYou", "focus.tellStory", "focus.tellJoke", "focus.more", "focus.stop"];
const OUTING = ["focus.lookAtThis", "focus.whatIsThat", "focus.why", "focus.howLong", "body.thirsty", "body.toilet", "body.break", "wrong.leave"];
const CHAT = ["focus.yes", "focus.no", "focus.dontKnow", "focus.myDay", "focus.tellMore", "focus.funny"];

/**
 * Canon curation (concept_key → phrase keys, without the two anchors).
 * PO-review list; becomes active for all families once
 * `FOCUS_CANON_DEFAULTS_ENABLED` is switched on.
 */
export const FOCUS_CANON_DEFAULTS: Record<string, readonly string[]> = {
  "hande-waschen": WASH, "wash-hands": WASH, "gesicht-waschen": WASH, baden: ["focus.tooHot", "focus.tooCold", "focus.towel", "focus.howLong"],
  "brush-teeth": ["focus.slower", "body.pain", "focus.howLong"], "haare-kaemmen": CARE, "haare-schneiden": CARE,
  "naegel-schneiden": CARE, eincremen: CARE, "nase-putzen": ["focus.stop", "focus.slower", "body.pain"],
  fruhstuck: MEAL, mittagessen: MEAL, abendessen: MEAL, food: MEAL, "essen-im-auto": MEAL, "eis-essen-gehen": MEAL,
  drink: ["focus.more", "focus.tasty", "focus.notTasty"],
  "car-ride": RIDE, "bus-fahren": RIDE, "bus-zur-schule": RIDE, "flugzeug-fliegen": RIDE,
  "spielzeit-kinderzimmer": [...ROOM_WISHES, "focus.playWithMe", "focus.lookAtThis"],
  garden: [...GARDEN_WISHES, "focus.playWithMe", "focus.lookAtThis", "body.thirsty"],
  spielplatz: [...PLAYGROUND_WISHES, "focus.lookAtThis", "body.thirsty", "body.toilet", "wrong.leave"],
  "gemeinsam-spielen": [...TOGETHER_WISHES, "focus.myTurn", "focus.yourTurn"], brettspiel: PLAY, kartenspiel: PLAY, "ball-spielen": PLAY, "fussball-spielen": PLAY,
  "knete-spielen": ["focus.knete.rollen", "focus.knete.pfannkuchen", "focus.knete.turm", "focus.knete.schlange", "focus.knete.messer", "focus.knete.kugeln", "focus.knete.formen", "focus.knete.doseAuf", "focus.knete.farbeTauschen", "focus.knete.aufraeumen", "focus.color.red", "focus.color.yellow", "focus.color.blue", "focus.color.green", "focus.color.orange", "focus.color.purple", "focus.color.pink", "focus.color.brown", "focus.color.black", "focus.color.white"],
  "lego-bauen": PLAY, "autos-spielen": PLAY, fangen: PLAY,
  "geburtstags-party": BIRTHDAY, "kindergeburtstag-eingeladen": BIRTHDAY, "geburtstags-video-aufnehmen": BIRTHDAY, "mamas-geburtstag": MAMA_BIRTHDAY,
  besuch: VISIT, "freund-kommt-zu-besuch": VISIT, "freund-treffen": VISIT, "nachbarn-besuchen": VISIT,
  "baba-dido-besuchen": VISIT, "baba-dido-besuchen-2": VISIT,
  arzt: ["focus.stop", "body.pain", "focus.howLong", "wrong.afraid", "wrong.leave"],
  augenarzt: ["focus.stop", "focus.howLong", "wrong.afraid", "wrong.leave"],
  anziehen: ["focus.tooCold", "focus.slower", "focus.howLong"],
  "buch-lesen": STORY, "vorlesen-am-abend": [...STORY.slice(0, 6), "focus.loveYou"], "hoerspiel-hoeren": STORY, "lesen-ueben": ["focus.whatIsThat", "focus.why", "focus.dontKnow", "focus.wellDone", "body.break"],
  lieblingsmusik: MUSIC, singen: MUSIC, "kopfhoerer-aufsetzen": ["focus.listenMusic", "body.tooLoud", "focus.stop"],
  fernsehen: SCREEN, "film-schauen": SCREEN, tabletime: SCREEN, "lernspiel-am-tablet": [...SCREEN, "wrong.help"],
  "kuscheln-kitzeln": CUDDLE, "kuscheln-2": CUDDLE,
  zoo: OUTING, waldspaziergang: OUTING, spaziergang: [...OUTING.slice(0, 3), ...CHAT.slice(3)], "wochenend-ausflug": OUTING, "stadt-ausflug": OUTING,
};
// Conversation lifts for everyday moments — merged, capped and de-duplicated per key.
for (const [k, extra] of Object.entries({
  fruhstuck: ["focus.myDay"], abendessen: ["focus.myDay", "focus.howWasDay"],
  "car-ride": ["focus.listenMusic", "focus.singTogether", "focus.tellStory", "focus.tellJoke"],
  "bus-fahren": ["focus.listenMusic", "focus.tellStory"],
  "gemeinsam-spielen": ["focus.funny", "focus.wellDone"],
  "spielzeit-kinderzimmer": ["focus.wantToShow"],
} as Record<string, string[]>)) {
  FOCUS_CANON_DEFAULTS[k] = [...new Set([...(FOCUS_CANON_DEFAULTS[k] ?? []), ...extra])];
}

/** PO approved the v2 list on 2026-11-07. */
export const FOCUS_CANON_DEFAULTS_ENABLED = true;

export type FocusLinkRow = { phraseKey: string; sortOrder: number; hidden: boolean };

/**
 * One ordered tile list: canon defaults, then family rows (family order wins,
 * family `hidden` removes), anchors forced to first/last, capped.
 */
export function resolveFocusPhrases(
  conceptKey: string | null | undefined,
  familyRows: readonly FocusLinkRow[],
  opts: { canonEnabled?: boolean; includeHidden?: boolean } = {},
): string[] {
  const canonEnabled = opts.canonEnabled ?? FOCUS_CANON_DEFAULTS_ENABLED;
  const canon = canonEnabled && conceptKey ? FOCUS_CANON_DEFAULTS[conceptKey] ?? [] : [];
  const byKey = new Map(familyRows.map((r) => [r.phraseKey, r]));
  const merged: { key: string; order: number }[] = [];
  canon.forEach((key, i) => {
    const fam = byKey.get(key);
    merged.push({ key, order: fam ? fam.sortOrder : 1000 + i });
  });
  for (const r of familyRows) if (!canon.includes(r.phraseKey)) merged.push({ key: r.phraseKey, order: r.sortOrder });
  const visible = merged
    .filter((m) => opts.includeHidden || !byKey.get(m.key)?.hidden)
    .filter((m) => m.key !== FOCUS_ANCHOR_DONE && m.key !== FOCUS_ANCHOR_HELP)
    .sort((a, b) => a.order - b.order)
    .map((m) => m.key);
  // No cap (PO 2026-11-20): parents decide by hand what shows.
  const unique = [...new Set(visible)];
  // Both anchors close the grid (PO 2026-11-07): situation first, "done"/"help" last.
  return [...unique, FOCUS_ANCHOR_DONE, FOCUS_ANCHOR_HELP];
}

/** Night mode always wins over focus. */
export function focusModeAllowed(nightActive: boolean): boolean {
  return !nightActive;
}

/** Legacy signature retained; focus is never a child lock. Night is separate. */
export function canExitFocus(focusLock: boolean, adultMode: boolean): boolean {
  return true;
}

/** Only the local state controls focus; remote commands update that state. */
export function isFocusShown(opts: { opened: boolean; focusLock: boolean; nightActive: boolean }): boolean {
  if (!focusModeAllowed(opts.nightActive)) return false;
  return opts.opened;
}

/** New order after a handle drag, as dense sort orders for upsert. */
export function reorderFocusKeys(keys: readonly string[], from: number, to: number): FocusLinkRow[] {
  const next = [...keys];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return keys.map((k, i) => ({ phraseKey: k, sortOrder: i, hidden: false }));
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moved);
  return next.map((k, i) => ({ phraseKey: k, sortOrder: i, hidden: false }));
}
