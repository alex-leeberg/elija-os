/**
 * useAnyOverlayOpen — is any drawer, sheet or modal currently open?
 *
 * Floating pills must never cover an open surface, but there is no global
 * drawer registry in this app: drawers are opened locally, all over the tree.
 * Rather than thread state through every feature, we observe what Radix/Vaul
 * already put in the DOM — an open overlay always renders a portal element
 * carrying `data-state="open"` on a dialog role.
 *
 * Read-only observation, no state ownership, so it cannot desync from what
 * the user actually sees.
 */
import { useEffect, useState } from "react";

const OPEN_SELECTOR = '[data-state="open"][role="dialog"], [vaul-drawer][data-state="open"]';

export function useAnyOverlayOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const check = () => setOpen(document.querySelector(OPEN_SELECTOR) !== null);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-state"],
    });
    return () => observer.disconnect();
  }, []);

  return open;
}
