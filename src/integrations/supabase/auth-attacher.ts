// Hotfix-modified (hotfix/ipad-sync-deadlock). Adds a synchronous localStorage
// short-circuit + 1.5s race around `supabase.auth.getSession()` so a phantom
// WebSocket cannot wedge every serverFn behind a 30–60s auth-lock stall.
import { createMiddleware } from '@tanstack/react-start'
import { supabase } from './client'

const GET_SESSION_TIMEOUT_MS = 1500

/**
 * Parse the cached session token Supabase writes to localStorage. Synchronous,
 * no network, no WebSocket. Returns just the bearer token (or null) — we
 * intentionally do NOT validate expiry here; the server middleware
 * (`requireSupabaseAuth`) will reject expired tokens, which is correct
 * behavior. Better to ship a stale token than to wedge for 60s.
 */
function readCachedAccessTokenSync(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const storage = window.localStorage
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (!key || !key.startsWith('sb-') || !key.endsWith('-auth-token')) continue
      const raw = storage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw) as { access_token?: string } | null
      if (parsed?.access_token) return parsed.access_token
    }
  } catch {
    /* ignore parse errors — fall through to async path */
  }
  return null
}

function getSessionWithTimeout(): Promise<string | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), GET_SESSION_TIMEOUT_MS)
    supabase.auth
      .getSession()
      .then(({ data }) => {
        clearTimeout(timer)
        resolve(data.session?.access_token ?? null)
      })
      .catch(() => {
        clearTimeout(timer)
        resolve(null)
      })
  })
}

// Must be registered as a global `functionMiddleware` in `src/start.ts`.
export const attachSupabaseAuth = createMiddleware({ type: 'function' }).client(
  async ({ next }) => {
    // 1. Sync fast-path: read the token straight from localStorage. Avoids the
    //    phantom-WebSocket deadlock entirely for the 99% case.
    let token = readCachedAccessTokenSync()
    // 2. Async fallback: only when no cached token exists. Race a 1.5s timer
    //    so a wedged Supabase auth-lock never blocks an RPC for 60s.
    if (!token) {
      token = await getSessionWithTimeout()
    }
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
  },
)
