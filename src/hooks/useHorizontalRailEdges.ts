import { useCallback, useEffect, useRef, useState } from "react";

export function useHorizontalRailEdges<T extends HTMLElement>(dependencyCount = 0) {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const sync = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    const max = Math.max(0, node.scrollWidth - node.clientWidth);
    setEdges({ left: node.scrollLeft > 2, right: node.scrollLeft < max - 2 });
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(sync);
    window.addEventListener("resize", sync);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", sync);
    };
  }, [dependencyCount, sync]);

  return { ref, edges, sync };
}