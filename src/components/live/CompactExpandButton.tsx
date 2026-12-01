import { ChevronDown, ChevronUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CompactExpandButton({
  expanded,
  onClick,
  expandLabel,
  collapseLabel,
  className,
}: {
  expanded: boolean;
  onClick: () => void;
  expandLabel: string;
  collapseLabel: string;
  className?: string;
}) {
  const label = expanded ? collapseLabel : expandLabel;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      className={cn("focus-ring h-9 w-9 rounded-full", className)}
    >
      {expanded ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
    </Button>
  );
}