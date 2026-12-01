/**
 * The bear as a chat persona: the ONE profile picture shown next to bear
 * chat bubbles (brown notes, dark-blue announcements). Brand surfaces, agents
 * and Brain Board keep `BearBrandMark` (the logo).
 */
import personaAsset from "@/assets/branding/bear_persona.jpeg.asset.json";
import { cn } from "@/lib/utils";

export const BEAR_PERSONA_URL: string = personaAsset.url;

const SIZE_CLASS = { 16: "h-4 w-4", 24: "h-6 w-6", 32: "h-8 w-8", 44: "h-11 w-11", 56: "h-14 w-14" } as const;

export function BearPersonaAvatar({
  size = 32,
  shape = "circle",
  outlined = false,
  className,
}: {
  size?: keyof typeof SIZE_CLASS;
  shape?: "circle" | "squircle";
  outlined?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex aspect-square shrink-0 overflow-hidden bg-white",
        SIZE_CLASS[size],
        shape === "circle" ? "rounded-full" : "rounded-lg",
        outlined && "border border-border shadow-sm",
        className,
      )}
    >
      <img src={BEAR_PERSONA_URL} alt="" className="h-full w-full object-cover" />
    </span>
  );
}
