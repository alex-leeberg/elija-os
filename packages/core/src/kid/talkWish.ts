/**
 * Talker "Ich möchte …": the child ASKS for an activity. The only outcome is a
 * spoken sentence for the parents — never a plan command (that stays Flow /
 * parents), so asking for "Auto fahren" can never change the day.
 */
export type TalkWishAction = { kind: "speak"; intent: "want"; label: string };

export function decideTalkWish(label: string | null | undefined): TalkWishAction | null {
  const clean = (label ?? "").trim();
  if (!clean) return null;
  return { kind: "speak", intent: "want", label: clean };
}
