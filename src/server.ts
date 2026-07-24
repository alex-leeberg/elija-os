/**
 * SSR airbag — wraps the bundled TanStack Start server entry so that any
 * catastrophic failure (module-init throw, h3-swallowed handler error)
 * returns our branded fallback HTML instead of the raw
 * `Internal Server Error` / `{"unhandled":true,"message":"HTTPError"}` text
 * the PO saw in production.
 *
 * Three layers (all required — see `tanstack-ssr-error-handling`):
 *   1. Lazy `import()` of the server entry so module-init throws are catchable.
 *   2. `try/catch` around the dispatch for thrown errors.
 *   3. Post-process the returned `Response` to detect h3's swallowed-error
 *      shape and replace it with the branded page (logging the real Error
 *      captured by globalThis listeners in `./lib/error-capture`).
 *
 * Wired in via `vite.config.ts` (`tanstackStart.server.entry = "server"`) and
 * `wrangler.jsonc` (`"main": "src/server.ts"`).
 */
import "./lib/error-capture";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => ((m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry)),
    );
  }
  return serverEntryPromise;
}

function brandedErrorResponse(): Response {
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  // h3 swallowed the original Error — globalThis-captured one is our only
  // chance to recover the stack for Worker logs.
  const captured = consumeLastCapturedError();
  // eslint-disable-next-line no-console
  console.error(captured ?? new Error(`h3 swallowed SSR error: ${body}`));

  return brandedErrorResponse();
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(error);
      return brandedErrorResponse();
    }
  },
};
