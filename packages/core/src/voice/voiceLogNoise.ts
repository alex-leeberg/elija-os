/**
 * Keeps the 48 h voice log readable: a talker sentence is logged at most once
 * per device, and backlog messages that only show in chat on startup are not
 * logged at all (each reload once wrote hundreds of "skipped" rows).
 */
export function shouldLogTalkerDecision(input: {
  messageCreatedAtMs: number;
  mountedAtMs: number;
  chatOnly: boolean;
  alreadyLogged: boolean;
}): boolean {
  if (input.alreadyLogged) return false;
  if (input.chatOnly && input.messageCreatedAtMs < input.mountedAtMs) return false;
  return true;
}

/** Bounded remembered-id list (newest last). */
export function rememberId(list: readonly string[], id: string, cap = 400): string[] {
  if (list.includes(id)) return [...list];
  const next = [...list, id];
  return next.length > cap ? next.slice(next.length - cap) : next;
}
