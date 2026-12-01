/**
 * Vitest config — kept separate from vite.config.ts because the latter is
 * wrapped by `@lovable.dev/vite-tanstack-config` (Cloudflare/SSR plugins,
 * componentTagger, etc.) which aren't needed and would slow down unit tests.
 *
 * Scope today: pure-logic unit tests in `src/lib/**` (planner guards,
 * Berlin-time helpers, etc.). Component / browser tests can be added later
 * by widening `include` and switching `environment` to `happy-dom`.
 */
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: [
      "src/**/*.{test,spec}.{ts,tsx}",
      "packages/**/src/**/*.{test,spec}.{ts,tsx}",
      "scripts/**/*.{test,spec}.ts",
    ],
    exclude: ["node_modules", "dist", ".lovable", "supabase"],
    globals: false,
    reporters: ["default"],
    // A handful of server tests dynamically import large module graphs; under
    // full-suite load the transform can exceed the 20s default and time out
    // even though the same file passes in isolation.
    testTimeout: 45_000,

    // Centralized Berlin-time helpers assume the host runs in Europe/Berlin.
    env: { TZ: "Europe/Berlin" },
  },
});
