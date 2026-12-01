/**
 * A real hourglass: sand in the upper bulb shrinks with the remaining time,
 * a thin stream falls while it runs, and a mound grows below. No digits.
 */
import { useId } from "react";

export function Hourglass({ fraction, running, size = 48, className }: { fraction: number; running: boolean; size?: number; className?: string }) {
  const f = Math.min(1, Math.max(0, fraction));
  const clip = useId().replace(/:/g, "");
  // Upper bulb spans y 8..46, lower 54..92 (viewBox 60x100).
  const topLevel = 46 - 34 * f; // sand surface in the upper bulb
  const bottomLevel = 92 - 34 * (1 - f); // mound top in the lower bulb
  const flowing = running && f > 0 && f < 1;
  return (
    <svg viewBox="0 0 60 100" width={size * 0.6} height={size} className={className} aria-hidden>
      <defs>
        <clipPath id={`${clip}t`}><path d="M10 8 H50 C50 28 34 40 31 50 H29 C26 40 10 28 10 8 Z" /></clipPath>
        <clipPath id={`${clip}b`}><path d="M29 50 H31 C34 60 50 72 50 92 H10 C10 72 26 60 29 50 Z" /></clipPath>
      </defs>
      <path className="hourglass-glass" strokeWidth="1.5" d="M10 8 H50 C50 28 34 40 31 50 C34 60 50 72 50 92 H10 C10 72 26 60 29 50 C26 40 10 28 10 8 Z" />
      <g clipPath={`url(#${clip}t)`}>
        <rect className="hourglass-sand" x="0" y={topLevel} width="60" height={50 - topLevel} style={{ transition: "y 1s linear, height 1s linear" }} />
      </g>
      <g clipPath={`url(#${clip}b)`}>
        <path className="hourglass-sand" d={`M8 92 L8 ${Math.min(92, bottomLevel + 8)} Q30 ${bottomLevel - 4} 52 ${Math.min(92, bottomLevel + 8)} L52 92 Z`} style={{ transition: "d 1s linear" }} />
      </g>
      {flowing ? <line className="hourglass-stream" x1="30" y1="48" x2="30" y2={bottomLevel} strokeWidth="1.6" strokeLinecap="round" /> : null}
      <path className="hourglass-frame" strokeWidth="4" strokeLinecap="round" d="M6 5 H54 M6 95 H54" />
    </svg>
  );
}
