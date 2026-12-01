/**
 * ElevenLabs refusals that mean "no credit left" (not a bad sentence or voice):
 * those must reach the founder's service inbox once, never per clip.
 */
export function isVoiceQuotaError(status: number, body: string): boolean {
  if (status === 402) return true;
  const text = (body ?? "").toLowerCase();
  const creditWords = /quota|credit|insufficient|character_limit|limit_exceeded|payment/;
  return (status === 401 || status === 429 || status === 403) && creditWords.test(text);
}

/** One open alert per window: a batch of 40 failing clips writes one message. */
export const VOICE_QUOTA_ALERT_WINDOW_MS = 12 * 60 * 60 * 1000;
export const VOICE_QUOTA_ALERT_SUBJECT = "ElevenLabs-Guthaben aufgebraucht – Stimmen pausiert";
