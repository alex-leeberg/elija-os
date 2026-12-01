import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useVisualViewportBox } from "@/hooks/useVisualViewportBox";
import { layerClass } from "@elija-os/core/ui/layers";

/**
 * Full-screen Pro search. Anchored to the *visual* viewport so the on-screen
 * keyboard can never cover the field or the results (a bottom drawer cannot
 * guarantee that on iOS).
 */
export function KidSearchOverlay({
  query,
  onQueryChange,
  onClose,
  placeholder,
  label,
  closeLabel,
  layerClassName,
  children,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  onClose: () => void;
  placeholder: string;
  label: string;
  closeLabel: string;
  layerClassName?: string;
  children: ReactNode;
}) {
  const box = useVisualViewportBox(true);
  /* Stable ref: a new `onClose` per keystroke must never re-run the lock —
     toggling body overflow on every letter made iOS drop the field's focus. */
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className={`fixed inset-x-0 ${layerClassName ?? layerClass("kidSearch", "content")} flex flex-col border-2 border-elija-adult bg-elija-void text-elija-foreground`}
      style={{ top: box.top, height: box.height > 0 ? box.height : "100dvh" }}
    >
      <div className="flex items-center gap-3 px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          enterKeyHint="search"
          placeholder={placeholder}
          aria-label={label}
          className="h-14 min-w-0 flex-1 rounded-full border-2 border-elija-adult bg-elija-panel px-5 text-lg text-elija-foreground placeholder:text-elija-foreground/60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-adult/50"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-elija-line bg-elija-panel text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"
        >
          <X className="h-9 w-9" strokeWidth={2.75} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10 pt-4">{children}</div>
    </div>,
    document.body,
  );
}
