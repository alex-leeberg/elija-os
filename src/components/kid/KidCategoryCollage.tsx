/**
 * KidCategoryCollage — the picture on a CATEGORY tile in the child's choice.
 *
 * A category is not one activity, so it does not get one activity's photo.
 * Up to four pictures from inside the category are laid out so the child can
 * already recognise what lives behind the tile:
 *
 *   2 → side by side      3 → one big + two small      4 → 2×2
 *
 * One picture is painted full bleed by the caller (`kind: "single"`), never
 * framed inside the tile — a lone small thumbnail looks broken.
 */

import { KidConceptImage } from "./KidConceptImage";

export function KidCategoryCollage({ urls, alt }: { urls: string[]; alt: string }) {
  const pictures = urls.slice(0, 4);
  const cell = "h-full w-full bg-elija-void";

  if (pictures.length === 3) {
    return (
      <div className="grid aspect-square w-full grid-cols-2 gap-1.5 overflow-hidden rounded-2xl bg-elija-void">
        <KidConceptImage src={pictures[0]} alt={alt} className={`row-span-2 ${cell}`} />
        <KidConceptImage src={pictures[1]} alt="" className={cell} />
        <KidConceptImage src={pictures[2]} alt="" className={cell} />
      </div>
    );
  }

  return (
    <div
      className={`grid aspect-square w-full gap-1.5 overflow-hidden rounded-2xl bg-elija-void ${
        pictures.length === 2 ? "grid-cols-2" : "grid-cols-2 grid-rows-2"
      }`}
    >
      {pictures.map((url, index) => (
        <KidConceptImage key={`${url}-${index}`} src={url} alt={index === 0 ? alt : ""} className={cell} />
      ))}
    </div>
  );
}
