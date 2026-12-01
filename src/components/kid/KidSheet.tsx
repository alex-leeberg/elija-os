/**
 * KidSheet — drop-in replacement for the Vaul drawer inside the Kid View.
 *
 * Same API (`Drawer`, `DrawerContent`, `DrawerTitle`) and same look, but it
 * opens to the full visual viewport and the surface never moves under the
 * child's fingers: only the grab handle at the top drags (and closes past a
 * threshold). Everything else scrolls vertically or does nothing — a child
 * with the iPad on his lap can no longer wobble the board by accident.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useVisualViewportBox } from "@/hooks/useVisualViewportBox";
import { cn } from "@/lib/utils";

type Ctx = { open: boolean; close: () => void; titleId: string };
const SheetCtx = createContext<Ctx | null>(null);

export function Drawer({
  open = false,
  onOpenChange,
  children,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  shouldScaleBackground?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const changeRef = useRef(onOpenChange);
  changeRef.current = onOpenChange;
  const close = useCallback(() => changeRef.current?.(false), []);
  return <SheetCtx.Provider value={{ open, close, titleId }}>{children}</SheetCtx.Provider>;
}

const CLOSE_DRAG_PX = 80;
let lockCount = 0;
let prevOverflow: [string, string] = ["", ""];

export function DrawerContent({
  className,
  overlayClassName,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { overlayClassName?: string }) {
  const ctx = useContext(SheetCtx);
  const open = ctx?.open ?? false;
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const startY = useRef<number | null>(null);
  const box = useVisualViewportBox(mounted);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setDrag(0);
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), 260);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") ctx?.close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, ctx]);

  // Lock the page behind while any sheet is open (stack-safe counter).
  useEffect(() => {
    if (!mounted) return;
    lockCount += 1;
    if (lockCount === 1) {
      prevOverflow = [document.documentElement.style.overflow, document.body.style.overflow];
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }
    return () => {
      lockCount -= 1;
      if (lockCount === 0) {
        document.documentElement.style.overflow = prevOverflow[0];
        document.body.style.overflow = prevOverflow[1];
      }
    };
  }, [mounted]);

  if (!mounted || typeof document === "undefined") return null;

  const keyboard =
    box.height > 0 && window.innerHeight - box.height - box.top > 80;
  const translate = shown ? `translateY(${drag}px)` : "translateY(100%)";
  return createPortal(
    <>
      <div
        aria-hidden
        className={cn(
          "fixed inset-0 z-50 bg-black/80 transition-opacity duration-200 motion-reduce:transition-none",
          shown ? "opacity-100" : "opacity-0",
          overlayClassName,
        )}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={ctx?.titleId}
        {...rest}
        className={cn(
          "kid-sheet fixed inset-x-0 z-50 flex flex-col overflow-hidden rounded-t-[10px] border",
          className,
          "!h-auto !max-h-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
        )}
        style={{
          top: keyboard ? box.top : 0,
          bottom: keyboard ? "auto" : 0,
          height: keyboard ? box.height : undefined,
          transform: translate,
          transition: startY.current === null ? "transform 260ms cubic-bezier(0.32,0.72,0,1)" : "none",
        }}
      >
        <div
          className="flex h-8 w-full shrink-0 cursor-grab touch-none items-center justify-center"
          onPointerDown={(e) => {
            startY.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (startY.current === null) return;
            setDrag(Math.max(0, e.clientY - startY.current));
          }}
          onPointerUp={() => {
            const past = drag > CLOSE_DRAG_PX;
            startY.current = null;
            setDrag(0);
            if (past) ctx?.close();
          }}
          onPointerCancel={() => {
            startY.current = null;
            setDrag(0);
          }}
          aria-hidden
        >
          <span className="mt-2 h-2 w-[100px] rounded-full bg-muted" />
        </div>
        {children}
      </div>
    </>,
    document.body,
  );
}

export function DrawerTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  const ctx = useContext(SheetCtx);
  return (
    <h2
      id={ctx?.titleId}
      className={cn("text-lg font-semibold leading-snug tracking-tight", className)}
      {...props}
    />
  );
}
