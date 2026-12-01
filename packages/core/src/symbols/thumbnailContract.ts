/**
 * thumbnailContract — one size for every bulk-signed symbol thumbnail.
 *
 * Lists (matrix, toolbox, theme preview, parent activity cards, the kid view's
 * preview row) all read the same bulk-signed URL. It used to be rendered at
 * 256 px, which is right for a 96 px tile and visibly soft for the parent card
 * and the kid preview row — both ~300–500 device px on a retina screen.
 *
 * 512 fixes those without an extra round-trip per image. The one genuinely big
 * surface (active kid card, lightbox) still mints a sharper copy on demand.
 *
 * The signature lasts a full day because a kid view stays open all day on a
 * charging iPad that never leaves the foreground; one hour left pictures the
 * child opened for the first time in the afternoon (Talker, food question)
 * broken. Clients additionally re-read every 30 minutes.
 */
export const LIST_THUMBNAIL_WIDTH = 512;
export const LIST_THUMBNAIL_QUALITY = 74;
export const SIGNED_URL_TTL_SECONDS = 24 * 60 * 60;

/** Storage transform options for a bulk list thumbnail. */
export function listThumbnailTransform() {
  return {
    width: LIST_THUMBNAIL_WIDTH,
    height: LIST_THUMBNAIL_WIDTH,
    resize: "contain" as const,
    quality: LIST_THUMBNAIL_QUALITY,
  };
}
