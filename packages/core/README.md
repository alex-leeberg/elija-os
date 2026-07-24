# `@elija-os/core`

The portable kernel of Elija OS. Anything in this package must work
outside the Lovable tenant — no React-Query, no Supabase, no
`react-i18next`, no `@tanstack/react-router`, no `sonner`, no
`process.env`, no imports from `@/…`. If a helper needs any of those,
it belongs in `src/` (the tenant shell), not here.

## What lives here

| Path                             | Purpose                                                              |
| -------------------------------- | -------------------------------------------------------------------- |
| `time/berlinNow`                 | Berlin-local time primitives with an injectable `now()` provider     |
| `measurement/wheelMath`          | Snap / wrap / range math for the Vaul wheel picker                    |
| `pricing/fishRates`              | Fisch (🐟) pricing table + `centsToFish` conversion                   |
| `planner/dayReplanGuard`         | `splitDayAtNow`, `applyTemplateSafe`, and friends (past is locked)   |
| `ui/wheel` · `ui/skeleton`       | Framework-agnostic React primitives — Tailwind classes are the host  |
| `ui/asyncButtonError`            | Pure error → user-message resolver used by `<AsyncButton>`           |
| `utils/cn`                       | Portable `tailwind-merge` + `clsx` combinator                        |
| `wallet/budgetDecision`          | `evaluateBudgetPreflight` / `computePostSpend` — no I/O               |
| `wallet/hibernationError`        | Serializer + parser for the HTTP 402 `HIBERNATION` contract          |

## Purity rules

1. **No side effects at import time.** `sideEffects: false` — modules
   here must be tree-shakeable.
2. **No secrets, no env reads.** `process.env.*` and `import.meta.env.*`
   are forbidden. Callers pass what the pure function needs.
3. **No network, no storage.** No `fetch`, no `localStorage`, no
   `supabase`. Pure functions and stateless React components only.
4. **UI = Tailwind + shadcn-neutral.** Kernel UI (`ui/*`) may assume a
   Tailwind host and use the shared design tokens (`bg-card`,
   `text-foreground`, …). It must not depend on tenant-owned shadcn
   compositions such as `<Button>` / `<Drawer>`.

## Shim contract

For any module extracted from `src/…`, the original tenant path stays
alive as a one-line re-export shim:

```ts
// src/lib/planner/dayReplanGuard.ts
export * from "@elija-os/core/planner/dayReplanGuard";
```

Rules:

- The shim keeps the exact same public API. If you need a
  tenant-specific behavior (e.g. wiring `getMockNow()` into `berlinNow`),
  the kernel exposes an injectable primitive and the shim wires it up
  once — but the imported name from `@/…` stays stable.
- Tests can live either next to the kernel file (preferred for pure
  logic) or next to the shim (if they need tenant mocks like Supabase).

### Exceptions

- **`AsyncButton` React component** stays in `src/components/ui/`
  because it consumes tenant-owned shadcn `<Button>` and `sonner`
  toasts. Only the pure `resolveAsyncButtonError` helper is in
  `ui/asyncButtonError`. Do not "finish the extraction" without first
  abstracting shadcn.
- **`HibernationNotice`** stays in `src/components/wallet/` for the
  same reason (it uses tenant `react-i18next`). The wire-level contract
  it depends on is in `wallet/hibernationError`.

## Skeleton Laws

Loading skeletons in this kernel and in tenant code follow three rules:

1. **Container parity.** A skeleton must render inside the exact same
   container (background, border, radius, padding) as its loaded state.
   No transparent shells over colored backgrounds.
2. **Never skeletonize static text.** Hardcoded headings, labels, and
   navigation copy render from frame 1. Only genuinely-async content is
   allowed to shimmer.
3. **No fake interactives.** Do not shimmer a button. Render the real
   button in `disabled` state without a shimmer, or omit it until the
   data is ready.

Violations cause layout shift and colour flashes that break the
Apple-Premium bar — the reason `SkeletonCard` is deprecated for
top-level use.

## Wave summary

- **Wave 1**: `time/berlinNow`, `measurement/wheelMath`, `pricing/fishRates`
- **Wave 2**: `planner/dayReplanGuard`
- **Wave 3**: `ui/wheel`, `ui/skeleton`, `ui/asyncButtonError`, `utils/cn`
- **Wave 4**: `wallet/budgetDecision`, `wallet/hibernationError`
