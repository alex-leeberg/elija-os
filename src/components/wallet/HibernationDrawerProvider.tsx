/**
 * HibernationDrawerProvider — the single mount point for the shared
 * `WalletTopUpDrawer` used by every AI surface's `wake()` action.
 *
 * Rendering the drawer here (once, at the admin shell) means:
 *   - `useHibernationGuard()` and `<HibernationNotice/>` can trigger
 *     the "Insert Fish" flow without every consumer having to own the
 *     drawer state.
 *   - The drawer isn't unmounted when a page re-renders after an AI
 *     call fails, so the animation feels premium (not a re-appear).
 *
 * Consumers call `open(onClose?)` to pop the drawer and optionally run
 * a callback when it closes (e.g. to invalidate the wallet balance
 * query so the notice disappears the moment the wallet is funded).
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

import { useWalletBalance } from "@/lib/wallet/useWalletBalance";
import { WalletTopUpDrawer } from "@/components/admin/settings/WalletTopUpDrawer";

type OpenFn = (onClose?: () => void) => void;

const HibernationDrawerContext = createContext<{ open: OpenFn; isOpen: boolean } | null>(null);

export function HibernationDrawerProvider({
  isFounder,
  children,
}: {
  isFounder: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const onCloseRef = useRef<(() => void) | null>(null);
  const { data, refetch } = useWalletBalance();

  const doOpen = useCallback<OpenFn>((onClose) => {
    onCloseRef.current = onClose ?? null;
    setOpen(true);
  }, []);

  const handleOpenChange = useCallback(
    (v: boolean) => {
      setOpen(v);
      if (!v) {
        const cb = onCloseRef.current;
        onCloseRef.current = null;
        if (cb) cb();
      }
    },
    [],
  );

  const value = useMemo(() => ({ open: doOpen, isOpen: open }), [doOpen, open]);

  return (
    <HibernationDrawerContext.Provider value={value}>
      {children}
      <WalletTopUpDrawer
        open={open}
        onOpenChange={handleOpenChange}
        fishBalance={data?.fishBalance ?? 0}
        isFounder={isFounder}
        onGranted={() => {
          refetch();
        }}
      />
    </HibernationDrawerContext.Provider>
  );
}

export function useHibernationDrawer() {
  const ctx = useContext(HibernationDrawerContext);
  if (!ctx) {
    // Fallback no-op — allows components to render outside the admin
    // shell (e.g. tests, /elija) without crashing. Real production
    // callers are always under the provider.
    return { open: (() => {}) as OpenFn, isOpen: false };
  }
  return ctx;
}
