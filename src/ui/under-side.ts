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
