/**
 * ConceptCardArtwork — the activity card's own picture, mirrored from the Live
 * tab's `ImageDragHandle`: the concept image sits full-bleed on the RIGHT and
 * fades to the left, so the card text stays flush left and never moves.
 *
 * Purely decorative (`aria-hidden`, `pointer-events-none`): every action on the
 * card keeps its own hit area above this layer.
 *
 * The direct `<img>` is the same documented exception as in the Live tab:
 * `ConceptIcon` hard-codes `object-contain`, but the card design needs
 * `object-cover scale-125` to crop the source PNG's white border. We still read
 * `useConceptImageMap()`, so the resolved asset matches everywhere else.
 */
import { useConceptImageMap } from "@/lib/symbols/useConceptImageMap";
import { cn } from "@/lib/utils";

const FADE = "linear-gradient(to left, black 0%, black 40%, transparent 96%)";

export function ConceptCardArtwork({
  conceptId,
  className,
}: {
  conceptId: string;
  className?: string;
}) {
  const map = useConceptImageMap();
  const url = map.get(conceptId);
  if (!url) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-y-0 right-0 w-[48%] select-none overflow-hidden",
        className,
      )}
      style={{ WebkitMaskImage: FADE, maskImage: FADE }}
    >
      <img
        src={url}
        alt=""
        loading="lazy"
        draggable={false}
        className="h-full w-full scale-125 object-cover opacity-90"
      />
    </span>
  );
}
