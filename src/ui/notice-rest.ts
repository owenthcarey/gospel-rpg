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

/** Marks a window that keeps the room of a notice that has left it. */
const ROOM = 'notice-room';
/** The pages holding that room as blank of their own, apart from any a reader's place needs. */
const padded = new WeakSet<HTMLElement>();

/**
 * A window no taller than its words grows by a notice's row and would shrink again without it:
 * one along the foot of the page let its speech and its answers down by the row, under the
 * reader's eye and pointer. Call this once the notice is gone, with the window's height as it
 * was, and that room stays, blank at the foot of the page, until the window is drawn again,
 * another notice takes it, or the screen changes size.
 */
export function keepNoticeRoom(panel: HTMLElement, height: number): void {
  const body = panel.querySelector<HTMLElement>(':scope > .panel-body');
  if (!body) return;
  panel.classList.add(ROOM);
  // A long speech stops on a whole line above the notice. It is let out before the window is
  // measured, and fitted again as it grows: while more waits below, the room is the speech's.
  body.style.removeProperty('max-height');
  if (body.scrollHeight > body.clientHeight + 1) return;
  const left = height - panel.offsetHeight;
  if (left < 1) return;
  const padding = parseFloat(getComputedStyle(body).paddingBottom) || 0;
  body.style.paddingBottom = `${padding + left}px`;
  padded.add(body);
}
/** Gives the room back, to a notice about to stand there or to a page laid out afresh. */
export function takeNoticeRoom(panel: HTMLElement | null | undefined): void {
  if (!panel?.classList.contains(ROOM)) return;
  panel.classList.remove(ROOM);
  const body = panel.querySelector<HTMLElement>(':scope > .panel-body');
  if (body && padded.delete(body)) body.style.paddingBottom = '';
}

/** Marks a window whose page would be read whole but for the notice in it. */
const SPARED = 'notice-spares-bar';

/**
 * A notice takes its row from the page, and a page that only just fitted grew a scrollbar for as
 * long as the notice stood. As it left, the bar went and everything beside it moved across by its
 * width, out from under the pointer. Such a page goes without its bar; it still scrolls.
 */
export function spareBar(panel: HTMLElement, notice: HTMLElement): void {
  const body = panel.querySelector<HTMLElement>(':scope > .panel-body');
  panel.classList.remove(SPARED);
  if (!body || notice.hidden || body.scrollHeight <= body.clientHeight) return;
  const { marginTop, marginBottom } = getComputedStyle(notice);
  const row = notice.offsetHeight + parseFloat(marginTop) + parseFloat(marginBottom);
  // Measured as wide as the page is without a bar.
  panel.classList.add(SPARED);
  if (body.scrollHeight > body.clientHeight + row) panel.classList.remove(SPARED);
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
