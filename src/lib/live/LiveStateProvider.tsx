/**
 * LiveStateProvider — Phase 4 single source of truth for the live planner.
 *
 * This is the PUBLIC wrapper that `src/routes/__root.tsx` mounts. It is
 * intentionally tiny and free of any `@/server/*` imports so the root
 * SSR pre-bundle does not pull serverFn modules into its eager graph
 * (the TanStack import-protection plugin denies static `@/server/**`
 * imports reached before the serverFn splitter has a chance to whitelist
 * them — see `LiveStateProviderInner.tsx`).
 *
 * Behaviour:
 *   - Always provides the context (with inert defaults) so children
 *     never see `undefined` and `useLiveState` never throws.
 *   - Lazy-loads the real worker (`LiveStateProviderInner`) in its own
 *     code-split chunk. While the chunk is in-flight, children render
 *     against the inert default — every consumer already handles
 *     `livePlannerQueueToday === null` / `liveMatrixAssets === null`
 *     and falls back to its offline pipeline.
 *
 * Mounted in src/routes/__root.tsx. Single instance per tab.
 */
import { lazy, Suspense, type ReactNode } from "react";

import {
  LIVE_STATE_DEFAULT,
  LiveStateContext,
} from "./liveStateContext";

export { useLiveState } from "./liveStateContext";
export type {
  LiveAdminConcept,
  LiveAvailableTag,
  LiveMatrixAsset,
  LiveStateContextValue,
  LiveStateStatus,
} from "./liveStateContext";

const LiveStateProviderInner = lazy(() => import("./LiveStateProviderInner"));

function InertFallback({ children }: { children: ReactNode }) {
  return (
    <LiveStateContext.Provider value={LIVE_STATE_DEFAULT}>
      {children}
    </LiveStateContext.Provider>
  );
}

export function LiveStateProvider({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<InertFallback>{children}</InertFallback>}>
      <LiveStateProviderInner>{children}</LiveStateProviderInner>
    </Suspense>
  );
}
