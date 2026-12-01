/**
 * Pure description of a user's Supabase auth identities.
 *
 * The Settings "Sign-in methods" section must be able to say, without any
 * network guesswork: does this account have Google, does it have a password,
 * and is it safe to unlink one of them. Removing the LAST identity would lock
 * the user out of their own tenant, so `canUnlink` is the hard guard.
 *
 * Dependency-free so it can be unit tested exhaustively.
 */

export type IdentityLike = { provider?: string | null } | null | undefined;

export type SignInMethods = {
  /** A Google OAuth identity is linked. */
  hasGoogle: boolean;
  /** An email identity exists (email/password sign-in is available). */
  hasPassword: boolean;
  /** More than one identity — removing one still leaves a way in. */
  canUnlink: boolean;
  /** Distinct provider names, lowercased and de-duplicated. */
  providers: string[];
};

export function describeSignInMethods(identities: readonly IdentityLike[] | null | undefined): SignInMethods {
  const providers: string[] = [];
  for (const identity of identities ?? []) {
    const provider = identity?.provider?.trim().toLowerCase();
    if (!provider) continue;
    if (!providers.includes(provider)) providers.push(provider);
  }
  return {
    hasGoogle: providers.includes("google"),
    hasPassword: providers.includes("email"),
    canUnlink: providers.length > 1,
    providers,
  };
}
