// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Route the Worker SSR entry through `src/server.ts` so the catastrophic-
    // SSR airbag (lazy import + try/catch + h3-swallowed-response
    // normalizer) actually runs. Without this override, `@cloudflare/vite-plugin`
    // bundles `@tanstack/react-start/server-entry` directly and our wrapper is
    // never invoked — even if `wrangler.jsonc` `main` points at the wrapper.
    // See `tanstack-ssr-error-handling`.
    server: { entry: "server" },
    // The default import-protection rule denies any client import resolving to
    // `**/server/**`. That rule predates this project's convention of keeping
    // serverFn wrappers (`*.functions.ts(x)`) and pre-existing edge-function
    // entry points (`*.edge.ts`) under `src/server/`. The TanStack serverFn
    // splitter rewrites those imports into client-safe RPC stubs at transform
    // time, so they ARE safe to reach from client code — but only after the
    // splitter has run. When such a file is reached eagerly via the root SSR
    // pre-bundle (e.g. through `src/routes/__root.tsx`), the protection check
    // fires BEFORE the splitter has had a chance to whitelist it, and the
    // whole dev build dies. Excluding the `.functions.ts(x)` filename suffix
    // restores the project-wide assumption that those wrappers are callable
    // from any client module. Plain `*.server.ts` and ad-hoc helpers under
    // `src/server/` remain protected.
    importProtection: {
      client: {
        excludeFiles: ["**/*.functions.ts", "**/*.functions.tsx"],
      },
    },
  },
});

