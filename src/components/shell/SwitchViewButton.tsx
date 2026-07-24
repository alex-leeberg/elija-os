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
import { Repeat } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SwitchViewButton({
  className,
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  const { t } = useTranslation("live");
  const navigate = useNavigate();
  const label = t("routing.switchToKidView");

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (onClick) {
      onClick();
    } else {
      void navigate({ to: "/" });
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
        "h-8 w-8 bg-primary text-primary-foreground hover:bg-primary/90",
        className,
      )}
    >
      <Repeat className="h-4 w-4" />
    </Button>

  );
}
