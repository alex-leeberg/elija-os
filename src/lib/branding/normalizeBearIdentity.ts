const LEADING_BEAR_IDENTITY = /^\s*🐻(?:\uFE0F)?(?:\s*💤)?\s*/u;

/** Removes only a leading legacy AI identity mark. User content stays untouched. */
export function stripLeadingBearIdentity(body: string): string {
  return body.replace(LEADING_BEAR_IDENTITY, "");
}