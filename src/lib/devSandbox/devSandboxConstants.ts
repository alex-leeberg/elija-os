/**
 * Shared constants for the dev-only auth bypass / test-sandbox.
 * Safe to import from both client and server.
 */
export const DEV_TEST_FAMILY_ID = "00000000-dead-beef-0000-000000000001";
export const DEV_TEST_FAMILY_NAME = "__DEV_TEST_FAMILY__";

/**
 * Hosts where the dev bypass is allowed to operate. Production hosts
 * (elija.life, elija.lovable.app, www.elija.life, elija.lifestyyle.com)
 * are intentionally NOT matched — the bypass is physically inert there.
 */
export function isDevSandboxHost(hostname: string | null | undefined): boolean {
  if (!hostname) return false;
  if (hostname === "localhost" || hostname === "127.0.0.1") return true;
  if (hostname.endsWith(".lovableproject.com")) return true;
  if (hostname.includes("id-preview--")) return true;
  return false;
}
