/**
 * accountPaneBus — "open the minus/plus list of the energy account".
 *
 * A Talker energy pill sits inside a speech bubble deep in the day plan, while
 * the drawer that lists the bookings lives in the energy card at the top of the
 * same screen. Threading a callback through every editor layer in between would
 * couple unrelated components; one tiny event bus keeps the pill dumb and the
 * drawer the single owner of its own state.
 */
export type EnergyAccountPaneRequest = "minus" | "plus" | "start";

type Listener = (pane: EnergyAccountPaneRequest) => void;

const listeners = new Set<Listener>();

export function requestEnergyAccountPane(pane: EnergyAccountPaneRequest): void {
  for (const listener of [...listeners]) listener(pane);
}

export function subscribeEnergyAccountPane(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
