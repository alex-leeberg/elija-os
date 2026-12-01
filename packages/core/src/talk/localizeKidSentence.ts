/**
 * localizeKidSentence — show a stored child sentence in the READER's language.
 *
 * Child messages are stored as finished German sentences („Ich möchte Pizza.“).
 * Display only: the stored text never changes. Known talker lines map 1:1,
 * the composed patterns ("Ich möchte X.", "… Pause bei X.") keep their slot and
 * translate the activity through `translateLabel`. Anything unknown stays as is.
 */
import { allTalkTexts } from "./talkUtterance";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

const PHRASES: Map<string, string> = (() => {
  const en = new Map(allTalkTexts("en").map((p) => [p.id, p.text]));
  const out = new Map<string, string>();
  for (const p of allTalkTexts("de")) {
    const target = en.get(p.id);
    if (target) out.set(norm(p.text), target);
  }
  out.set("Mama und Papa!", "Mum and dad!");
  return out;
})();

const PATTERNS: Array<[RegExp, (x: string) => string]> = [
  [/^Ich brauche eine Pause bei (.+)\.$/, (x) => `I need a break from ${x}.`],
  [/^Ich brauche Hilfe bei (.+)\.$/, (x) => `I need help with ${x}.`],
  [/^Ich mache mit (.+) weiter\.$/, (x) => `I'll keep going with ${x}.`],
  [/^Ich möchte über (.+) sprechen\.$/, (x) => `I want to talk about ${x}.`],
  [/^Ich möchte (.+) später machen\.$/, (x) => `I want to do ${x} later.`],
  [/^Ich möchte nicht (.+)\.$/, (x) => `I don't want ${x}.`],
  [/^Ich möchte (.+)\.$/, (x) => `I want ${x}.`],
];

export function localizeKidSentence(
  sentence: string,
  locale: string,
  translateLabel: (label: string) => string = (l) => l,
): string {
  if (!sentence || locale.slice(0, 2) !== "en") return sentence;
  const m = /^\s*([„"“])?(.*?)([“"”])?\s*$/.exec(sentence);
  const open = m?.[1] ?? "";
  const body = norm(m?.[2] ?? sentence);
  const wrap = (t: string) => (open ? `“${t}”` : t);
  const direct = PHRASES.get(body);
  if (direct) return wrap(direct);
  for (const [re, build] of PATTERNS) {
    const hit = re.exec(body);
    if (hit?.[1]) return wrap(build(translateLabel(hit[1])));
  }
  return sentence;
}
