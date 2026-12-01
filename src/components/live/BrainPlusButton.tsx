/**
 * BrainPlusButton — "log something, without an activity".
 *
 * Sits at the end of the day's plan. One tap opens the SAME talker the child
 * gets after ticking something off — no second design, no category list of its
 * own: the talker's first level already is the list of questions, as pictures.
 *
 * The button says its job in one symbol: a big brain with a small plus badge on
 * its shoulder — something is being added to the memory of the day.
 */
import { useState } from "react";
import { AutoLogDrawer } from "@/components/live/AutoLogDrawer";
import { BrainPlusChip } from "@/components/live/BrainPlusChip";

export function BrainPlusButton({
  dayKey,
  pictures,
}: {
  /** Day the entries belong to; null = the family's live day. */
  dayKey?: string | null;
  pictures?: Record<string, { url: string; altText: string }>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="mt-3 flex justify-start">
        <BrainPlusChip kind={null} bare onClick={() => setOpen(true)} />
      </div>

      {open ? (
        <AutoLogDrawer
          open
          onOpenChange={setOpen}
          kind={null}
          dayKey={dayKey ?? null}
          pictures={pictures}
        />
      ) : null}
    </>
  );
}
