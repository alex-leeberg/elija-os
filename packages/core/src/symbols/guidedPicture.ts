/**
 * guidedPicture — pure rules for the guided "new activity" picture step and
 * the name-step announcement preview.
 */
export type PictureDoor = "camera" | "library" | "generate";
export type ThemeContentType = "ai_based" | "personal_photo";

/**
 * Which picture buttons the guided step shows, most prominent first.
 * Photo themes lead with the camera; AI themes lead with generation. Every
 * door stays available — only the order and emphasis change.
 */
export function pictureDoorsFor(contentType: ThemeContentType | null | undefined): {
  order: PictureDoor[];
  primary: PictureDoor[];
} {
  if (contentType === "personal_photo") {
    return { order: ["camera", "library", "generate"], primary: ["camera", "library"] };
  }
  return { order: ["generate", "library", "camera"], primary: ["generate"] };
}

/** What the bear says when the activity starts, e.g. "Jetzt Knete spielen." */
export function announcementFor(label: string, locale: string): string {
  const name = label.trim().replace(/[.!?]+$/, "");
  if (!name) return "";
  return locale.startsWith("de") ? `Jetzt ${name}.` : `Now: ${name}.`;
}
