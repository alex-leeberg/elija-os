/**
 * speechStage — while a speaking drawer owns the screen (eating question,
 * pause, talker) the bear announces nothing new. Announcements that fall due
 * meanwhile are parked; on release only the NEWEST one is spoken.
 *
 * The hold starts the moment a card is checked off — before the server says
 * whether a question follows — so "Jetzt Anziehen" can never slip in between.
 */
/** A check-off whose question never arrives opens the stage after this. */
export const STAGE_SAFETY_MS = 8_000;

export type SpeechStage = { holds: number; pendingNow: string | null; hasPending: boolean };

export const OPEN_STAGE: SpeechStage = { holds: 0, pendingNow: null, hasPending: false };

export function holdStage(stage: SpeechStage): SpeechStage {
  return { ...stage, holds: stage.holds + 1 };
}

export function isStageHeld(stage: SpeechStage): boolean {
  return stage.holds > 0;
}

/** Park a "now" line; a newer one replaces an older one. */
export function deferNow(stage: SpeechStage, label: string | null): SpeechStage {
  return { ...stage, pendingNow: label, hasPending: true };
}

/** Release one hold. When the last hold goes, the newest parked line is due. */
export function releaseStage(stage: SpeechStage): {
  stage: SpeechStage;
  announce: { label: string | null } | null;
} {
  const holds = Math.max(0, stage.holds - 1);
  if (holds > 0) return { stage: { ...stage, holds }, announce: null };
  return {
    stage: OPEN_STAGE,
    announce: stage.hasPending ? { label: stage.pendingNow } : null,
  };
}
