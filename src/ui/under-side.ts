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

/**
 * How much height an open side panel gives up so that what rises above it stands clear of the
 * minimap's cluster (osrs.css, the classic frame under 1320px). The frame allows for a nearby
 * action of one line; the taller list of what is within reach overran it into the camera's
 * buttons. `frame` is the height the panel would have (osrs.css, --side-frame), and it keeps at
 * least `least`, however much is asked of it. A list too tall to clear the cluster even then
 * steps away whole: the panel makes room only for the `rest` that still stands above it.
 */
export function sideGive(
  viewport: number,
  clusterBottom: number,
  raised: number,
  frame = 346,
  least = 170,
  rest = raised,
): number {
  const panel = Math.min(frame, viewport - 320);
  // What has risen stands 54px plus the panel's height above the screen's foot (8px over the
  // panel), and keeps 8px under the cluster.
  const roomFor = (height: number) => viewport - 54 - height - clusterBottom - 8;
  const room = roomFor(roomFor(raised) + 8 < least ? rest : raised);
  return Math.ceil(Math.max(0, Math.min(panel - least, panel - room)));
}
