/**
 * WalletStack — the shared Apple-Wallet card stack.
 *
 * Cards overlap and reserve their own flow height. Each card carries a grip
 * bar: dragging *there* pulls the card forward (`focused`) and, past the
 * threshold, hands off to its fullscreen surface (`open`). Nothing else on the
 * card is a drag target, so horizontal pill rails and page scroll keep their
 * own finger.
 */
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";

import {
  registerStateAfterDrag,
  walletDragTravel,
  walletGripRotation,
  walletStackTones,
  walletToneClass,
  type WalletTone,
} from "@/lib/brain/walletStack";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type WalletStackItem = {
  key: string;
  content: ReactNode | ((expanded: boolean, toggle: () => void) => ReactNode);
  /** Accessible name of the grip for this card. */
  gripLabel?: string;
  className?: string;
  /** The surface this card paints, so neighbours can show it through their corners. */
  tone?: WalletTone;
};

export function WalletStack({
  direction,
  items,
  className,
  label,
  expandedKey,
  onExpandedChange,
}: {
  direction: "upper" | "lower";
  items: readonly WalletStackItem[];
  className?: string;
  label?: string;
  /** Controlled expansion (used by history scroll / filter / year selection). */
  expandedKey?: string | null;
  onExpandedChange?: (key: string | null) => void;
}) {
  const reducedMotion = useReducedMotion() ?? false;
  const [internalKey, setInternalKey] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ key: string; travel: number } | null>(null);
  const controlled = expandedKey !== undefined;
  const activeKey = controlled ? expandedKey ?? null : internalKey;
  const setActiveKey = (next: string | null) => {
    if (!controlled) setInternalKey(next);
    onExpandedChange?.(next);
  };

  const tones = walletStackTones(items.map((item) => item.tone ?? "canvas"), direction);

  return (
    <div
      className={cn("wallet-stack", `wallet-stack-${direction}`, className)}
      data-wallet-direction={direction}
      data-wallet-expanded-key={activeKey ?? undefined}
      aria-label={label}
      style={{ "--wallet-active-progress": reducedMotion ? 0 : Math.min(1, Math.abs(drag?.travel ?? 0) / 120) } as CSSProperties}
    >
      {items.map((item, index) => {
        const expanded = activeKey === item.key;
        const travel = drag?.key === item.key ? drag.travel : 0;

        const style = {
          "--wallet-stack-index": index,
          "--wallet-stack-layer": direction === "upper" ? items.length - index : index + 1,
          "--register-drag": reducedMotion ? "0px" : `${travel}px`,
          "--register-progress": reducedMotion ? 0 : Math.min(1, Math.abs(travel) / 120),
          "--register-reveal": reducedMotion ? "0px" : `${Math.abs(travel)}px`,
          // The card's OWN surface, so sticky children can paint an opaque band.
          "--wallet-card-tone": `var(--wallet-surface-${item.tone ?? "canvas"})`,
        } as CSSProperties;

        const finish = (offsetY: number, velocityY: number) => {
          const next = registerStateAfterDrag(
            offsetY,
            velocityY,
            direction,
            expanded ? "expanded" : "collapsed",
          );
          setDrag(null);
          setActiveKey(next === "expanded" ? item.key : null);
        };

        const toggle = () => setActiveKey(activeKey === item.key ? null : item.key);

        const grip = (
          <WalletGrip
            label={item.gripLabel}
            expanded={expanded}
            direction={direction}
            onTravel={(travelPx) => setDrag({ key: item.key, travel: travelPx })}
            onFinish={finish}
            onToggle={toggle}
          />
        );

        const card = (
          <div
            key={item.key}
            data-wallet-slot-key={item.key}
            data-wallet-key={item.key}
            data-wallet-state={expanded ? "expanded" : "collapsed"}
            data-wallet-dragging={drag?.key === item.key ? "true" : undefined}
            data-wallet-active={activeKey ? (expanded ? "self" : "neighbour") : "none"}
            style={style}
            className={cn("wallet-stack-card", item.className)}
          >
            {direction === "lower" && activeKey === "past" && !expanded ? (
              <Button
                type="button"
                variant="ghost"
                className="wallet-neighbour-activator focus-ring"
                aria-label={item.gripLabel}
                onClick={(event) => {
                  event.stopPropagation();
                  setActiveKey(item.key);
                }}
              />
            ) : null}
            {direction === "lower" ? grip : null}
            {typeof item.content === "function" ? item.content(expanded, toggle) : item.content}
            {direction === "upper" ? grip : null}
          </div>
        );

        // Every card sits in a slot whose surface belongs to the register that
        // actually continues behind its rounded corners — never the page.
        return (
          <div
            key={item.key}
            data-wallet-slot-key={item.key}
            className={cn("wallet-stack-slot", walletToneClass(tones.underlays[index] ?? "canvas"))}
            style={{
              "--wallet-stack-index": index,
              "--wallet-stack-layer": direction === "upper" ? items.length - index : index + 1,
            } as CSSProperties}
          >
            {card}
          </div>
        );
      })}
      {direction === "lower" && items.length > 0 ? (
        <span className={cn("wallet-stack-tail", walletToneClass(tones.tail))} aria-hidden />
      ) : null}
    </div>
  );
}


function WalletGrip({
  label,
  expanded,
  direction,
  onTravel,
  onFinish,
  onToggle,
}: {
  label?: string;
  expanded: boolean;
  direction: "upper" | "lower";
  onTravel: (travelPx: number) => void;
  onFinish: (offsetY: number, velocityY: number) => void;
  onToggle: () => void;
}) {
  const gesture = useRef<{ startX: number; startY: number; startTime: number; offsetY: number; dragging: boolean } | null>(
    null,
  );
  const suppressClick = useRef(false);

  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      className="wallet-grip focus-ring"
      style={{ touchAction: "pan-y" }}
      onPointerDown={(event) => {
        gesture.current = {
          startX: event.clientX,
          startY: event.clientY,
          startTime: event.timeStamp,
          offsetY: 0,
          dragging: false,
        };
      }}
      onPointerMove={(event) => {
        const active = gesture.current;
        if (!active) return;
        const offsetX = event.clientX - active.startX;
        const offsetY = event.clientY - active.startY;
        if (!active.dragging) {
          if (Math.abs(offsetY) < 8 || Math.abs(offsetY) <= Math.abs(offsetX)) return;
          active.dragging = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        active.offsetY = offsetY;
        onTravel(walletDragTravel(offsetY, direction));
      }}
      onPointerUp={(event) => {
        const active = gesture.current;
        gesture.current = null;
        if (!active) return;
        if (!active.dragging) {
          onTravel(0);
          return;
        }
        suppressClick.current = true;
        const seconds = Math.max(0.016, (event.timeStamp - active.startTime) / 1000);
        onFinish(active.offsetY, active.offsetY / seconds);
      }}
      onPointerCancel={() => {
        gesture.current = null;
        suppressClick.current = false;
        onTravel(0);
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        onToggle();
      }}
    >
      <ChevronDown
        className="wallet-grip-chevron"
        style={{ "--wallet-grip-rotation": `${walletGripRotation(direction, expanded)}deg` } as CSSProperties}
        aria-hidden
      />

    </button>
  );
}
