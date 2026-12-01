/**
 * SwitchViewButton — Admin → Kid trigger in the Live Routing header.
 *
 * Wave 2 — viewMode indirection removed. Two behaviors:
 *   1. With `onClick`: caller fully owns the click (used by /admin/live
 *      to open an in-place overlay; no route change).
 *   2. Without `onClick`: navigates straight to `/` (the standalone
 *      kid face). No global state machine, no crossfade shell.
 */
import type { MouseEvent } from "react";
import { Baby } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { useDemoHint } from "@/lib/demo/demoHints";
import { useDemoMode } from "@/lib/demo/demoMode";
import { publicReturnPath } from "@elija-os/core/demo/kidViewTarget";
import { cn } from "@/lib/utils";

export function SwitchViewButton({
  className,
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  const { t } = useTranslation(["live", "demo"]);
  const navigate = useNavigate();
  const label = t("live:routing.switchToKidView");

  // Public demo only: the two view switches are the whole tour, so both of them
  // stay visible from the first second (a visiting professional must not have to
  // discover them). Paying families keep the calm cockpit.
  const isDemo = useDemoMode();
  const hint = useDemoHint("switch-view", isDemo, { autoHideMs: 5200 });

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    hint.dismiss();
    if (onClick) {
      onClick();
    } else {
      void navigate({ to: publicReturnPath(isDemo) });
    }
  };

  return (
    <Button
      type="button"
      size="icon"
      variant="secondary"
      onClick={handleClick}
      aria-label={label}
      title={label}
      className={cn(
        // `[&_svg]:size-6` beats the base button's `[&_svg]:size-4`: a 24px
        // glyph inside the 44px circle keeps the Apple-style negative space.
        "relative h-11 w-11 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 [&_svg]:size-6",
        // Demo only: the SAME solid-amber beacon the kid view uses (see
        // KidOverlayExitButton). A shimmering ring around a blue icon read as
        // cheap; a filled, breathing amber disc reads as "press me".
        isDemo &&
          "elija-beacon border border-amber-300 bg-amber-400 text-amber-950 ring-4 ring-amber-300/70 ring-offset-2 ring-offset-background hover:bg-amber-300",
        className,
      )}
    >
      <Baby strokeWidth={1.75} aria-hidden />
      {hint.visible ? (
        <span className="pointer-events-none absolute right-full top-1/2 mr-2 -translate-y-1/2 animate-pulse whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-sm font-semibold text-amber-900 shadow-sm motion-reduce:animate-none">
          {t("demo:switchHint.toKid")}
        </span>
      ) : null}
    </Button>
  );

}
