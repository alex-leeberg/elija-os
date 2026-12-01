/**
 * AutoLogBadge — "this activity asks and remembers".
 *
 * The same brain the parent taps to add something to the day's memory, reused
 * on the activity card so a curator can see at a glance which activities keep
 * their own record. Sibling of MicroStepBadge on purpose: one visual language.
 */
import { Brain } from "lucide-react";

import { Pill } from "@/components/admin/symbols/ui/Pill";

export function AutoLogBadge({ label }: { label: string }) {
  return (
    <Pill size="sm" tone="primary">
      <Brain className="h-3.5 w-3.5" aria-hidden />
      {label}
    </Pill>
  );
}
