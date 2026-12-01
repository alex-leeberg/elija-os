/**
 * Remembers whether the sticky planner toolbox is collapsed, per surface
 * (Live vs. Plan). Parents who only want to *read* the day collapse it; the
 * choice must survive navigation and reloads.
 *
 * SSR-safe: Plan degrades to expanded. Live deliberately starts collapsed so
 * a first visit opens on the day rather than on planning machinery.
 */
export type ToolboxScope = "live" | "plan";

export function toolboxCollapseKey(scope: ToolboxScope): string {
  return `elija.toolbox.collapsed.${scope}`;
}

export function readToolboxCollapsed(scope: ToolboxScope): boolean {
  const defaultValue = scope === "live";
  if (typeof window === "undefined") return defaultValue;
  try {
    const stored = window.localStorage.getItem(toolboxCollapseKey(scope));
    if (stored === "1") return true;
    if (stored === "0") return false;
    return defaultValue;
  } catch {
    return defaultValue;
  }
}

export function writeToolboxCollapsed(scope: ToolboxScope, collapsed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(toolboxCollapseKey(scope), collapsed ? "1" : "0");
  } catch {
    /* storage disabled — the toggle still works for this session */
  }
}

/**
 * Nearest scrollable ancestor, or `null` when the document itself scrolls.
 * Collapsing shrinks the sticky bar, so the rows below jump up by exactly that
 * delta unless we subtract it from whichever box is actually scrolling.
 */
export function scrollParentOf(el: HTMLElement | null): HTMLElement | null {
  let node: HTMLElement | null = el?.parentElement ?? null;
  while (node) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const scrollable = overflowY === "auto" || overflowY === "scroll";
    if (scrollable && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return null;
}
