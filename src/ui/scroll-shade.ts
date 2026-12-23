/** How far a page is scrolled, in pixels, before the shade at its edge is at its full depth. */
const FULL = 24;

/**
 * Shades the edge of a scrolling page that has more beyond it. Style sheets alone can do it only
 * by painting plain covers over the shades, and a cover hid the grain of the paper and the inner
 * line of the frame along the head of every page not yet scrolled.
 */
export function shadeEdges(page: HTMLElement): void {
  const left = page.scrollHeight - page.clientHeight - page.scrollTop;
  for (const [edge, beyond] of [
    ['--shade-above', page.scrollTop],
    ['--shade-below', left],
  ] as const) {
    // Less than a pixel is rounding, not something left to read.
    const depth = beyond <= 1 ? '0' : Math.min(1, beyond / FULL).toFixed(2);
    if (page.style.getPropertyValue(edge) !== depth) page.style.setProperty(edge, depth);
  }
}
