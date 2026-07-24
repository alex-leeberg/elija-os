/**
 * iOS/WebKit setDragImage hotfix.
 *
 * Safari renders `dataTransfer.setDragImage(element, ...)` with BLACK
 * corners whenever the element has rounded corners + transparent
 * background (because WebKit fills the alpha channel with black during
 * the snapshot). The proven fix is to clone the element, force an
 * opaque background, position it offscreen, snapshot it, then schedule
 * removal on the next tick (after the browser has captured the image).
 *
 * This is the industry-standard mitigation for this bug — see
 * https://stackoverflow.com/q/12977619 and friends.
 */
export function setOpaqueDragImage(
  event: React.DragEvent<HTMLElement>,
  opts: { backgroundColor?: string } = {},
): void {
  try {
    const node = event.currentTarget;
    const rect = node.getBoundingClientRect();
    const clone = node.cloneNode(true) as HTMLElement;
    clone.style.position = "fixed";
    clone.style.top = "-10000px";
    clone.style.left = "-10000px";
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    clone.style.pointerEvents = "none";
    clone.style.opacity = "1";
    // Force an opaque backdrop behind the rounded corners — this is
    // what kills the black-corner artefact on iOS Safari.
    clone.style.backgroundColor = opts.backgroundColor ?? "#ffffff";
    clone.style.transform = "none";
    clone.style.transition = "none";
    document.body.appendChild(clone);
    event.dataTransfer.setDragImage(clone, rect.width / 2, rect.height / 2);
    // Defer removal so the browser has time to snapshot the node.
    setTimeout(() => {
      try {
        document.body.removeChild(clone);
      } catch {
        /* already removed */
      }
    }, 0);
  } catch {
    /* setDragImage not supported — fall back to default */
  }
}
