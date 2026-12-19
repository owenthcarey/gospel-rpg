export interface SideBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Whether an open side panel lies over any part of another piece of the frame. A piece with no
 * box (one not drawn) is under nothing, and a shared edge is not an overlap.
 */
export function liesOver(panel: SideBox | undefined, other: SideBox): boolean {
  if (!panel || panel.right <= panel.left || other.right <= other.left) return false;
  return (
    Math.min(panel.right, other.right) - Math.max(panel.left, other.left) > 1 &&
    Math.min(panel.bottom, other.bottom) - Math.max(panel.top, other.top) > 1
  );
}

/**
 * Where Tab goes next while a side panel is open, when that differs from the page's own order.
 * The panel hangs under its tab but is written elsewhere in the page, so the page's order puts
 * the other tabs, the quest and every name in the world between the two. This reads the panel
 * as standing straight after its tab: Tab from the tab enters it, Tab from its last control
 * goes on to what follows the tab, and both run the same way backwards. Nothing is returned
 * where the page's order already agrees, so the browser moves focus itself.
 */
export function sideTabStop<T>(
  order: readonly T[],
  tab: T,
  inPanel: (stop: T) => boolean,
  active: T,
  back: boolean,
): T | undefined {
  const within = order.filter(inPanel);
  const rest = order.filter((stop) => !inPanel(stop));
  const at = rest.indexOf(tab);
  if (at < 0 || !within.length) return undefined;
  const read = [...rest.slice(0, at + 1), ...within, ...rest.slice(at + 1)];
  const from = read.indexOf(active);
  if (from < 0) return undefined;
  const step = back ? -1 : 1;
  const natural = order[order.indexOf(active) + step];
  // Past either end the page would walk into the panel a second time: go round instead.
  const next = read[from + step] ?? (natural === undefined ? undefined : read.at(back ? -1 : 0));
  return next === natural ? undefined : next;
}
