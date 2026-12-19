/** The blank left at the foot of each page a notice has lately left, and how to close it. */
const rests = new WeakMap<
  HTMLElement,
  { inline: string; padding: number; rest: number; close: () => void }
>();

/**
 * A notice in a window stands above its footer and takes its room from the page. When it leaves,
 * the page grows back downward; a page scrolled to its foot has nothing more to show there, so
 * the browser slides the whole page down by the notice's height, and a click or tap meant for the
 * last button falls on whatever stood above it.
 *
 * Call this once the notice is gone, with the page's scroll as it was before. If the page slid,
 * it is given that much blank at its foot and set back where the reader had it. The blank closes
 * as the reader scrolls up, without anything on the page moving, and `changed` is told each time.
 */
export function restAtFoot(body: HTMLElement, top: number, changed?: () => void): void {
  const lost = top - body.scrollTop;
  if (lost < 1) return;
  let held = rests.get(body);
  if (!held) {
    const kept = {
      inline: body.style.paddingBottom,
      padding: parseFloat(getComputedStyle(body).paddingBottom) || 0,
      rest: 0,
      close: () => {
        // What lies below the fold can go without a line on the page moving.
        const spare = body.scrollHeight - body.clientHeight - body.scrollTop;
        if (spare <= 0) return;
        kept.rest = Math.max(0, kept.rest - spare);
        apply(body, kept);
        changed?.();
      },
    };
    held = kept;
    rests.set(body, held);
    body.addEventListener('scroll', held.close, { passive: true });
  }
  held.rest += lost;
  apply(body, held);
  body.scrollTop = top;
  changed?.();
}

function apply(
  body: HTMLElement,
  held: { inline: string; padding: number; rest: number; close: () => void },
): void {
  if (held.rest >= 1) {
    body.style.paddingBottom = `${held.padding + held.rest}px`;
    return;
  }
  body.style.paddingBottom = held.inline;
  body.removeEventListener('scroll', held.close);
  rests.delete(body);
}
