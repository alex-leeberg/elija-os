/**
 * activeCardStore — which activity card is open on the child's screen RIGHT NOW.
 *
 * The live plan is the parent's protocol of the day, so a sentence the child
 * taps in the talker belongs to the card that was running when it spoke — not
 * to a clock time and not to a word inside the sentence. The kid canvas owns
 * that knowledge; the voice hook needs it at send time without every call site
 * having to thread it through. One tiny module-level slot is enough: there is
 * exactly one child screen per device.
 */

let activeCardId: string | null = null;

export function setActiveKidCardId(id: string | null): void {
  activeCardId = id && id.trim() ? id : null;
}

export function getActiveKidCardId(): string | null {
  return activeCardId;
}
