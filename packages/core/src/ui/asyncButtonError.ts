/**
 * Pure helper extracted from `<AsyncButton>` (Wave 3).
 *
 * The AsyncButton React component itself stays in `src/components/ui/`
 * because it depends on the tenant-specific shadcn `<Button>` variant set.
 * The error-message resolution rule, however, is portable and worth unit
 * testing in isolation:
 *
 *   - if `errorToast` is a formatter, call it with the raw error;
 *   - if it's a string, use it verbatim;
 *   - otherwise fall back to `err.message` (when `err` is an Error);
 *   - final fallback: the generic "Something went wrong" copy.
 */
export type AsyncButtonErrorSpec = string | ((error: unknown) => string) | undefined;

export function resolveAsyncButtonError(
  err: unknown,
  errorToast: AsyncButtonErrorSpec,
  fallback = "Something went wrong",
): string {
  if (typeof errorToast === "function") return errorToast(err);
  if (typeof errorToast === "string") return errorToast;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
