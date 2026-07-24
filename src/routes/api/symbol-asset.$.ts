import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Same-origin proxy for symbol assets.
 *
 * Why this exists: when the planner runs on a custom apex domain like
 * `https://elija.life`, the browser refuses to load images from
 * `https://*.supabase.co` because Supabase Storage's default CORS policy
 * blocks cross-origin fetches from arbitrary hosts. The Storage REST/JS API
 * does NOT expose a way to programmatically configure those CORS rules, so
 * we instead serve the bytes from our own origin via this route. The Worker
 * fetches the object using the service role and streams the bytes back —
 * the browser only ever sees a same-origin response, so CORS never applies.
 *
 * Path shape: `/api/symbol-asset/<storage-path>`
 *   e.g. `/api/symbol-asset/<familyId>/symbols/<setId>/<conceptId>/foo.webp`
 *
 * Security: storage paths in the `symbol-assets` bucket are scoped per
 * family (`<familyId>/symbols/...`). Anyone with a valid family path can
 * already obtain a signed URL — this proxy provides equivalent read access
 * without the CORS overhead. We do reject obvious traversal attempts.
 */

const BUCKET = "symbol-assets";
const MAX_AGE_SECONDS = 60 * 60 * 24; // 24h browser cache; symbols are immutable per upload

export const Route = createFileRoute("/api/symbol-asset/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const rawPath = params._splat ?? "";
        if (!rawPath) {
          return new Response("Missing path", { status: 400 });
        }
        // Decode and reject traversal / absolute paths.
        const storagePath = decodeURIComponent(rawPath);
        if (storagePath.includes("..") || storagePath.startsWith("/")) {
          return new Response("Invalid path", { status: 400 });
        }
        // Family-scoped paths only: <uuid>/symbols/...
        if (!/^[0-9a-f-]{36}\/symbols\//i.test(storagePath)) {
          return new Response("Forbidden", { status: 403 });
        }

        // Optional ?w=400 for retroactive thumbnail of large/legacy AI images.
        const url = new URL(request.url);
        const widthParam = url.searchParams.get("w");
        const requestedWidth = widthParam ? Math.min(1024, Math.max(64, parseInt(widthParam, 10) || 0)) : 0;
        const transform = requestedWidth > 0
          ? { width: requestedWidth, height: requestedWidth, resize: "contain" as const, quality: 75 }
          : undefined;

        try {
          const { data, error } = await supabaseAdmin.storage
            .from(BUCKET)
            .download(storagePath, transform ? { transform } : undefined);
          if (error || !data) {
            return new Response("Not found", { status: 404 });
          }
          const arrayBuffer = await data.arrayBuffer();
          return new Response(arrayBuffer, {
            status: 200,
            headers: {
              "Content-Type": transform ? "image/webp" : data.type || "application/octet-stream",
              "Cache-Control": `public, max-age=${MAX_AGE_SECONDS}, immutable`,
              // Same-origin requests don't need CORS, but set permissive
              // headers so dev tools / cross-subdomain previews also work.
              "Access-Control-Allow-Origin": "*",
            },
          });
        } catch {
          return new Response("Proxy error", { status: 502 });
        }
      },
      OPTIONS: async () => {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400",
          },
        });
      },
    },
  },
});
