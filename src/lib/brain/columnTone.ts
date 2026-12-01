/**
 * Exoskeleton Brain — cognitive colour coding for the Brain Board swimlanes.
 *
 * Agent workspace pass: lanes stay dark and calm. Region identity is carried
 * only by a subtle edge and icon chip, while cards remain bright Wallet pills.
 * Status meaning is never colour-only — the cards still render a label.
 */
export type BrainColumnKey = "executive" | "interaction" | "memory" | "infra";

export type BrainColumnTone = {
  /** Glass utility for the swimlane panel — neutral, so the lane stays clean. */
  panel: string;
  /** Card surface: white glass + a subtle tinted border. */
  card: string;
  /** `IconChip` tone name. */
  chip: "blue" | "green" | "violet" | "amber";
  /** Shared region identity for icon fields and the thin Agent Trace. */
  trace: string;
};

const TONES: Record<BrainColumnKey, BrainColumnTone> = {
  executive: { panel: "agent-board-lane agent-board-lane-blue agent-trace-blue", card: "agent-board-card agent-trace-blue", chip: "blue", trace: "agent-trace-blue" },
  interaction: {
    panel: "agent-board-lane agent-board-lane-green agent-trace-green",
    card: "agent-board-card agent-trace-green",
    chip: "green",
    trace: "agent-trace-green",
  },
  memory: { panel: "agent-board-lane agent-board-lane-violet agent-trace-violet", card: "agent-board-card agent-trace-violet", chip: "violet", trace: "agent-trace-violet" },
  infra: { panel: "agent-board-lane agent-board-lane-amber agent-trace-amber", card: "agent-board-card agent-trace-amber", chip: "amber", trace: "agent-trace-amber" },
};

export function brainColumnTone(key: BrainColumnKey): BrainColumnTone {
  return TONES[key];
}
