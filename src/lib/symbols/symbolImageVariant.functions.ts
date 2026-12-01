/**
 * symbolImageVariant — one sharp copy of a symbol image, on demand.
 *
 * Every list in the app reads 256 px thumbnails (`getAdminSymbolsState`
 * signs them in bulk). That is right for tiles and wrong for the one big
 * card the child is looking at: on a retina tablet that card is ~900–1100
 * device px wide, so a 256 px source looked soft no matter how large the
 * upload was.
 *
 * Signing every asset twice would double hundreds of Storage calls per
 * refresh, so the large copy is minted per visible image instead — one call
 * for the active card, one per opened lightbox. Storage renders and caches
 * the resized WebP itself; we never store a second file.
 *
 * Authorization is re-imposed as the CALLER (never as admin): the same
 * `can_read_symbol_storage_path` rule the image proxy uses.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Allowed widths — a fixed ladder keeps the render cache from fragmenting. */
export const SYMBOL_IMAGE_WIDTHS = [256, 512, 1024, 1600] as const;
export type SymbolImageWidth = (typeof SYMBOL_IMAGE_WIDTHS)[number];

/** Snap any requested width up to the next ladder step. */
export function clampSymbolImageWidth(width: number): SymbolImageWidth {
  for (const step of SYMBOL_IMAGE_WIDTHS) {
    if (width <= step) return step;
  }
  return 1600;
}

/**
 * Which ladder step a surface should ask for, given CSS width and pixel
 * density. Pure so it can be unit-tested without a DOM.
 */
export function symbolImageWidthFor(cssWidth: number, devicePixelRatio: number): SymbolImageWidth {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const css = Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : 256;
  return clampSymbolImageWidth(Math.round(css * Math.min(dpr, 3)));
}

const Input = z.object({
  accessToken: z.string().min(1),
  storagePath: z.string().min(1).max(500),
  width: z.number().int().min(64).max(1600),
});

export const signSymbolImageVariantRpc = createServerFn({ method: "POST" })
  .inputValidator((data) => Input.parse(data))
  .handler(async ({ data }): Promise<{ signedUrl: string | null }> => {
    const storagePath = data.storagePath;
    if (storagePath.includes("..") || storagePath.startsWith("/")) return { signedUrl: null };

    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) return { signedUrl: null };

    const { createClient } = await import("@supabase/supabase-js");
    const caller = createClient(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${data.accessToken}` } },
    });
    const { data: readable, error } = await caller.rpc("can_read_symbol_storage_path", {
      _path: storagePath,
    });
    if (error || readable !== true) return { signedUrl: null };

    const width = clampSymbolImageWidth(data.width);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed } = await supabaseAdmin.storage
      .from("symbol-assets")
      .createSignedUrl(storagePath, 60 * 60, {
        transform: { width, height: width, resize: "contain", quality: 82 },
      });
    return { signedUrl: signed?.signedUrl ?? null };
  });
