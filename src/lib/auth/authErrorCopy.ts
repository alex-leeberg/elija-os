/**
 * Maps Supabase auth error text to stable i18n keys so the sign-in screen can
 * show human copy instead of raw API strings. Pure — unit tested.
 */
export type AuthErrorKey =
  | "invalidCredentials"
  | "alreadyRegistered"
  | "weakPassword"
  | "invalidEmail"
  | "rateLimited"
  | "emailNotConfirmed"
  | "network"
  | "generic";

export function mapAuthError(raw: unknown): AuthErrorKey {
  const message = (raw instanceof Error ? raw.message : String(raw ?? "")).toLowerCase();
  if (!message) return "generic";
  if (message.includes("invalid login credentials")) return "invalidCredentials";
  if (message.includes("already registered") || message.includes("already been registered")) {
    return "alreadyRegistered";
  }
  if (message.includes("user already exists")) return "alreadyRegistered";
  if (message.includes("password") && (message.includes("weak") || message.includes("pwned") || message.includes("compromised") || message.includes("at least"))) {
    return "weakPassword";
  }
  if (message.includes("email address") && message.includes("invalid")) return "invalidEmail";
  if (message.includes("rate limit") || message.includes("too many")) return "rateLimited";
  if (message.includes("email not confirmed")) return "emailNotConfirmed";
  if (message.includes("failed to fetch") || message.includes("network")) return "network";
  return "generic";
}

/** Errors where the fastest recovery is flipping sign-up → sign-in. */
export function suggestsSignIn(key: AuthErrorKey): boolean {
  return key === "alreadyRegistered";
}
