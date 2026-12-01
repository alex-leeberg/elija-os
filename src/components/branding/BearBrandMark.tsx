import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";
import { cn } from "@/lib/utils";

const SIZE_CLASS = {
  16: "h-4 w-4",
  24: "h-6 w-6",
  32: "h-8 w-8",
  44: "h-11 w-11",
  56: "h-14 w-14",
} as const;

export function BearBrandMark({
  size = 32,
  shape = "squircle",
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
        "inline-flex aspect-square shrink-0 overflow-hidden",
        SIZE_CLASS[size],
        shape === "circle" ? "rounded-full" : "rounded-lg",
        outlined && "border border-border bg-background shadow-sm",
        className,
      )}
    >
      <img src={STATIC_BRAND_LOGO_URL} alt="" className="h-full w-full object-cover" />
    </span>
  );
}