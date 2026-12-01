import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";
import { interceptSandboxBlocked } from "@/lib/demo/sandboxBlockedIntercept";
import { cn } from "@/lib/utils";
import { resolveAsyncButtonError } from "@elija-os/core/ui/asyncButtonError";

/**
 * Generalized async action button.
 *
 * - Always shows a spinner + disabled state while the click handler is in flight.
 * - Optionally toasts success / error via sonner.
 * - Safe against unmount (won't setState on a dead component).
 *
 * Use this in place of a manual <button> + useState + try/catch + toast
 * for any server-mutation action (Save, Delete, Archive, …).
 *
 * Wave 3 extraction: the pure error-message resolver lives in
 * `@elija-os/core/ui/asyncButtonError` — the React component itself stays
 * here because it depends on the tenant-specific shadcn `<Button>` variant.
 */
export type AsyncButtonProps = Omit<ButtonProps, "onClick"> & {
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown | Promise<unknown>;
  /** Text shown next to the spinner while pending. Defaults to children. */
  loadingText?: React.ReactNode;
  /** When provided, shows a success toast after a successful resolution. */
  successToast?: string;
  /** When provided, shows an error toast on rejection. May be a formatter. */
  errorToast?: string | ((error: unknown) => string);
  /** Keep rich visual children in place while pending; useful for image-first tiles. */
  preserveChildrenWhilePending?: boolean;
  /** Accessible name announced while the action is pending. */
  loadingAriaLabel?: string;
};

export const AsyncButton = React.forwardRef<HTMLButtonElement, AsyncButtonProps>(
  (
    {
      onClick,
      loadingText,
      successToast,
      errorToast,
      preserveChildrenWhilePending,
      loadingAriaLabel,
      disabled,
      children,
      className,
      "aria-label": ariaLabel,
      ...props
    },
    ref,
  ) => {
    const [pending, setPending] = React.useState(false);

    const handleClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!onClick || pending) return;
      setPending(true);
      try {
        await onClick(event);
        if (successToast) toast.success(successToast);
      } catch (err) {
        // Public-demo boundary: an explainable drawer, never a red toast.
        if (interceptSandboxBlocked(err)) {
          setPending(false);
          return;
        }
        toast.error(resolveAsyncButtonError(err, errorToast));
        // eslint-disable-next-line no-console
        console.error("[AsyncButton] action failed", err);
      } finally {
        setPending(false);
      }
    };

    return (
      <Button
        ref={ref}
        disabled={disabled || pending}
        aria-busy={pending}
        aria-label={pending && loadingAriaLabel ? loadingAriaLabel : ariaLabel}
        onClick={handleClick}
        className={cn(className)}
        {...props}
      >
        {pending && !preserveChildrenWhilePending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {loadingText ?? children}
          </>
        ) : (
          children
        )}
      </Button>
    );
  },
);
AsyncButton.displayName = "AsyncButton";
