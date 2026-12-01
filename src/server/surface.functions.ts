/**
 * surface.functions.ts — server-side surface resolution.
 *
 * The surface must be known BEFORE the first paint, otherwise a visitor on
 * elija.life would briefly see the private app shell (or its sign-in gate).
 * So `/` resolves it in its loader from the request `Host` header via this
 * public, unauthenticated server fn.
 *
 * `surfaceParam` is only honoured on overridable hosts (localhost, Lovable
 * preview) — see `resolveSurface`. On a real production host a query param can
 * never unlock or downgrade a surface.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { resolveSurface, type Surface } from "@elija-os/core/surface/hostSurface";
import {
  resolvePublicLocale,
  type PublicLocale,
} from "@elija-os/core/surface/requestLocale";

const InputSchema = z
  .object({ surfaceParam: z.string().max(16).optional() })
  .optional();

export const resolveRequestSurface = createServerFn({ method: "GET" })
  .inputValidator((data) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<{ surface: Surface; host: string | null }> => {
    const host = getRequestHeader("host") ?? null;
    return {
      surface: resolveSurface({ host, searchParam: data?.surfaceParam ?? null }),
      host,
    };
  });

/**
 * Public locale — German first.
 *
 * SSR renders CMS content and `head()` metadata before react-i18next boots, so
 * the locale must be decided here. It is ALWAYS German unless an explicit
 * `?lang=` says otherwise. `Accept-Language` is deliberately not consulted:
 * header negotiation raced the always-German client chrome and produced
 * half-translated pages.
 */
export const resolveRequestLocale = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ lang: z.string().max(16).optional() }).optional().parse(data))
  .handler(async ({ data }): Promise<{ locale: PublicLocale }> => ({
    locale: resolvePublicLocale({ explicit: data?.lang ?? null }),
  }));
