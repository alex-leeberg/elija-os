/**
 * AlphaIndexRail — the A–Z fast track. Tap a letter, or drag a finger along
 * the rail to scrub through the list (like the iOS contacts index).
 *
 * Long libraries (symbols, activities) all need the same rail, so it lives in
 * one place instead of being re-typed per list. Letters without an entry stay
 * present but disabled, so the rail never jumps around while filtering.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** First letter used for anchoring — umlauts fold onto their base letter. */
export function anchorLetter(label: string): string {
  const first = (label ?? "").trim().charAt(0).toUpperCase();
  const folded =
    first === "Ä" ? "A" : first === "Ö" ? "O" : first === "Ü" ? "U" : first === "ß" ? "S" : first;
  return LETTERS.includes(folded) ? folded : "#";
}

/** Nearest present letter at or after `letter`, else before it. */
function nearestPresent(letter: string, present: ReadonlySet<string>): string | null {
  const i = LETTERS.indexOf(letter);
  for (let j = i; j < LETTERS.length; j++) if (present.has(LETTERS[j])) return LETTERS[j];
  for (let j = i - 1; j >= 0; j--) if (present.has(LETTERS[j])) return LETTERS[j];
  return null;
}

export function AlphaIndexRail({
  present,
  anchorAttribute = "data-letter-anchor",
  label,
}: {
  /** Letters that actually occur in the visible list. */
  present: ReadonlySet<string>;
  anchorAttribute?: string;
  label?: string;
}) {
  const { t } = useTranslation(["symbols"]);
  const lastRef = useRef<string | null>(null);
  const [scrubbing, setScrubbing] = useState<string | null>(null);

  const jump = (letter: string, smooth: boolean) => {
    const target = nearestPresent(letter, present);
    if (!target || target === lastRef.current) return;
    lastRef.current = target;
    setScrubbing(target);
    document
      .querySelector(`[${anchorAttribute}="${target}"]`)
      ?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    try {
      navigator.vibrate?.(5);
    } catch {
      /* haptics optional */
    }
  };

  const letterAt = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    return el?.closest<HTMLElement>("[data-rail-letter]")?.dataset.railLetter ?? null;
  };

  return (
    <nav
      aria-label={label ?? t("symbols:store.matrix.alphabet")}
      className="pointer-events-auto sticky top-16 z-10 float-right ml-2 flex touch-none select-none flex-col items-center gap-px pl-1 text-sm font-bold"
      onPointerDown={(event) => {
        lastRef.current = null;
        (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
        const letter = letterAt(event.clientX, event.clientY);
        if (letter) jump(letter, false);
      }}
      onPointerMove={(event) => {
        if (event.buttons === 0 && event.pointerType === "mouse") return;
        const letter = letterAt(event.clientX, event.clientY);
        if (letter) jump(letter, false);
      }}
      onPointerUp={() => {
        lastRef.current = null;
        setScrubbing(null);
      }}
      onPointerCancel={() => {
        lastRef.current = null;
        setScrubbing(null);
      }}
    >
      {LETTERS.map((letter) => (
        <button
          key={letter}
          type="button"
          data-rail-letter={letter}
          disabled={!present.has(letter)}
          onClick={() => {
            lastRef.current = null;
            jump(letter, true);
            setScrubbing(null);
          }}
          className={
            scrubbing === letter
              ? "w-5 rounded bg-primary text-primary-foreground"
              : present.has(letter)
                ? "w-5 rounded text-primary hover:bg-primary/10"
                : "w-5 rounded text-muted-foreground opacity-40"
          }
        >
          {letter}
        </button>
      ))}
    </nav>
  );
}
