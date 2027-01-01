/** A line of text as it lies on the screen. */
export interface LineBox {
  top: number;
  bottom: number;
}

/**
 * How far a reading's fold must rise to fall between lines rather than through one: the classic
 * interface's scrolling lists stop on a whole line, so the first line below shows none of itself
 * rather than the tops of its letters. Zero when the fold already falls clear of every line.
 */
export function foldCut(fold: number, lines: readonly LineBox[]): number {
  let top = fold;
  // Words set in columns do not share their lines: a fold clear of one may cross another.
  for (let crossed = true; crossed;) {
    crossed = false;
    for (const line of lines)
      // Half a pixel is forgiven above: a whole one showed the edge of a tag's frame as a stray
      // line along the fold.
      if (line.top < top - 0.5 && line.bottom > top + 1) {
        top = line.top;
        crossed = true;
      }
  }
  return Math.max(0, fold - top);
}

/**
 * The boxes of every line of text inside an element, as the browser has laid them out, leaving
 * out any inside `skip`.
 */
function lineBoxes(root: HTMLElement, skip?: Element | null): LineBox[] {
  const lines: LineBox[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // Text kept for screen readers, or folded in a closed disclosure, has boxes of its own but
    // is never seen.
    const parent = node.parentElement;
    if (
      !node.textContent?.trim() ||
      !parent ||
      parent.closest('.sr-only') ||
      skip?.contains(parent) ||
      parent.checkVisibility?.() === false
    )
      continue;
    // A word in a frame of its own, a clue's Noted, is cut wherever its frame is.
    const frame = parent.closest('.status-pill');
    range.selectNodeContents(node);
    for (const rect of (frame ?? range).getClientRects())
      if (rect.width && rect.height) lines.push({ top: rect.top, bottom: rect.bottom });
  }
  return lines;
}

/**
 * The heads of the framed boxes among some lines, each from its frame down through its first
 * line: a fold between the two showed a bare strip of the frame with nothing in it.
 */
export function frameHeads(frames: readonly LineBox[], lines: readonly LineBox[]): LineBox[] {
  return frames.flatMap((frame) => {
    const within = lines.filter((line) => line.top >= frame.top && line.bottom <= frame.bottom);
    if (!within.length) return [];
    const first = within.reduce((a, b) => (b.top < a.top ? b : a));
    return [{ top: frame.top, bottom: first.bottom }];
  });
}

/**
 * The framed boxes that a reading's fold falls inside: those with a border on every side, and
 * those with one down the left of a ground of their own, as a remembered choice has.
 */
function framesAcross(reading: HTMLElement, fold: number): LineBox[] {
  const all = [...reading.querySelectorAll('section, article, aside, div, details, blockquote, p')];
  const { boxes } = fromTop(
    reading,
    all.map((box) => box.getBoundingClientRect()),
  );
  return boxes.filter((box, i) => {
    if (box.top >= fold || box.bottom <= fold) return false;
    const style = getComputedStyle(all[i]!);
    const grounded =
      style.backgroundImage !== 'none' || !/^rgba\(.*, 0\)$/.test(style.backgroundColor);
    return (
      parseFloat(style.borderLeftWidth) > 0 && (parseFloat(style.borderTopWidth) > 0 || grounded)
    );
  });
}

/**
 * Boxes measured on screen, as layout pixels down from the top of `element`'s border box, as
 * though it were scrolled to its start. A window still scaling in is measured at its scale, so
 * its boxes are unscaled to the heights the stylesheet sets.
 */
function fromTop(
  element: HTMLElement,
  boxes: readonly LineBox[],
): {
  scale: number;
  boxes: LineBox[];
} {
  const box = element.getBoundingClientRect();
  // A whole-pixel offset height against a fractional box is no scale at all.
  const ratio = element.offsetHeight ? box.height / element.offsetHeight : 1;
  const scale = Math.abs(ratio - 1) < 0.005 ? 1 : ratio;
  const scrolled = element.scrollTop;
  return {
    scale,
    boxes: boxes.map((line) => ({
      top: (line.top - box.top) / scale + scrolled,
      bottom: (line.bottom - box.top) / scale + scrolled,
    })),
  };
}

/** Whether a scrolled element shows its last line. */
function atItsFoot(element: HTMLElement): boolean {
  const top = element.scrollTop;
  return top > 0 && top + element.clientHeight >= element.scrollHeight - 1;
}

/** Where each refitted element's reader last left it: its scroll, its length, and its foot. */
const places = new WeakMap<HTMLElement, { top: number; length: number; foot: boolean }>();

function notePlace(element: HTMLElement, foot = atItsFoot(element)): void {
  places.set(element, { top: element.scrollTop, length: element.scrollHeight, foot });
}

/** Notes, as the reader scrolls an element, whether they have come to its foot. */
function followReader(element: HTMLElement): void {
  if (places.has(element)) return;
  notePlace(element);
  element.addEventListener(
    'scroll',
    () => {
      // A box resized under the reader moves nothing; only a scroll says where they went.
      if (element.scrollTop !== places.get(element)?.top) notePlace(element);
    },
    { passive: true },
  );
}

/**
 * Refits a scrolling element without losing the reader's place. Freeing its height to measure
 * lets the browser clamp the scroll to the taller box, and shortening it again left a reader who
 * had come to the foot a few pixels above it, still told that more waited below. A window grown
 * shorter has already taken the foot from view before the refit, so a reader is still at the foot
 * when they last scrolled there and have not moved up since, over the same speech: a focused
 * answer brought into view can already have moved it down a little.
 */
function keepingPlace(element: HTMLElement, fit: () => void): void {
  followReader(element);
  const top = element.scrollTop;
  const last = places.get(element);
  const atFoot =
    atItsFoot(element) ||
    (top > 0 && !!last?.foot && top >= last.top && last.length === element.scrollHeight);
  fit();
  const place = atFoot ? element.scrollHeight - element.clientHeight : top;
  if (Math.abs(element.scrollTop - place) >= 1) element.scrollTop = place;
  notePlace(element, atFoot && element.scrollTop > 0);
}

/** Whether answers pinned in a reading are at its foot, with none of it in sight beneath them. */
export function atFootOf(answers: HTMLElement, reading: HTMLElement): boolean {
  const beneath = reading.getBoundingClientRect().bottom - answers.getBoundingClientRect().bottom;
  return Math.abs(beneath) < 24;
}

/** Sets an element's height so its fold rises by `cut`, if that leaves it `minimum` tall. */
function shorten(element: HTMLElement, cut: number, minimum: number): void {
  const height = element.offsetHeight - cut;
  if (cut > 0 && height >= minimum) element.style.maxHeight = `${Math.floor(height * 100) / 100}px`;
}

/**
 * Shortens a scrolling reading that runs below its fold so the fold falls between two lines, as
 * the reading stands at its start; scrolled, its lines are measured as though it were not. A
 * `cover` pinned to the reading's foot, as a conversation's answers are, is its fold instead,
 * unless there is reading in sight beneath it. A button is left out whole, as a line is.
 */
export function fitReadingFold(
  reading: HTMLElement,
  minimum = 60,
  cover?: HTMLElement | null,
): void {
  keepingPlace(reading, () => {
    reading.style.removeProperty('max-height');
    if (reading.scrollHeight <= reading.clientHeight + 1) return;
    const { scale, boxes: lines } = fromTop(reading, lineBoxes(reading, cover));
    const foot = reading.clientTop + reading.clientHeight;
    const covered =
      cover && atFootOf(cover, reading)
        ? (cover.getBoundingClientRect().top - reading.getBoundingClientRect().top) / scale
        : Infinity;
    const fold = Math.min(foot, covered);
    const buttons = [...reading.querySelectorAll('button')].filter(
      (button) => !cover?.contains(button) && button.checkVisibility?.() !== false,
    );
    lines.push(
      ...fromTop(
        reading,
        buttons.map((button) => {
          const { top, bottom } = button.getBoundingClientRect();
          // The line about it is drawn outside its own box, and showed along the fold.
          return { top: top - 2, bottom };
        }),
      ).boxes,
    );
    const heads = frameHeads(framesAcross(reading, fold), lines);
    const cut = foldCut(fold, [...lines, ...heads]);
    // A low window with no room to leave a whole head out still stops between two lines.
    shorten(reading, reading.offsetHeight - cut >= minimum ? cut : foldCut(fold, lines), minimum);
  });
}

/**
 * Hides the last line in sight of some passages where a fold at `fold` on the screen cuts
 * through it, for a box that cannot be made shorter without moving what stands about it.
 */
export function hideCutLine(passages: readonly HTMLElement[], fold: number): void {
  for (const passage of passages) {
    const { top, bottom } = passage.getBoundingClientRect();
    const lines = top < fold && bottom > fold ? lineBoxes(passage) : [];
    const cut = foldCut(fold, lines);
    // Nothing of a passage cut in its first line is left, the box beside a step included.
    const first = Math.min(...lines.map((line) => line.top));
    const hidden = fold - cut <= first + 1 ? '100%' : `${(bottom - fold + cut).toFixed(1)}px`;
    const clip = cut > 0 ? `inset(0 0 ${hidden})` : '';
    if (passage.style.clipPath !== clip) passage.style.clipPath = clip;
  }
}

/** Hides each control a fold at `fold` on the screen cuts, or that lies past it, until it is clear. */
export function hidePastFold(controls: readonly HTMLElement[], fold: number): void {
  for (const control of controls) {
    const clip = control.getBoundingClientRect().bottom > fold + 1 ? 'inset(0 0 100%)' : '';
    if (control.style.clipPath !== clip) control.style.clipPath = clip;
  }
}

/**
 * The stretch of a scrolling list to show in a box `height` tall: from its start, or, when the
 * row it should open on lies further down, from the earliest row that leaves that one whole; and
 * as far as the last row that fits whole. Rows of one line and of two do not line up again from
 * a new start, so the end is worked out from there.
 */
export function rowWindow(
  rows: readonly LineBox[],
  height: number,
  next?: LineBox,
): { start: number; end: number } {
  const start =
    !next || next.bottom <= height
      ? 0
      : Math.min(
          next.top,
          ...rows.filter((row) => next.bottom - row.top <= height).map((row) => row.top),
        );
  const fold = start + height;
  const last = Math.max(...rows.map((row) => row.bottom));
  return { start, end: start > 0 && last < fold ? last : fold - foldCut(fold, rows) };
}

/** Where each list was last set to open, until its reader scrolls it. */
const opened = new WeakMap<HTMLElement, number>();

/**
 * Shortens a scrolling list that runs below its fold so the fold falls between two of its rows,
 * never through one, as the classic interface's lists stop on a whole entry. Given the row it
 * should `open` on, it is scrolled to show that row whole, and kept so as its window changes
 * size until the reader scrolls it.
 */
export function fitRowFold(
  list: HTMLElement,
  next?: HTMLElement | null,
  open = false,
  minimum = 60,
): void {
  const before = opened.get(list);
  const unmoved = open || (before !== undefined && Math.abs(list.scrollTop - before) < 1);
  let start = 0;
  keepingPlace(list, () => {
    list.style.removeProperty('max-height');
    if (list.scrollHeight <= list.clientHeight + 1) return;
    const shown = [...list.children].filter((row) => row.getBoundingClientRect().height > 0);
    const { boxes } = fromTop(
      list,
      shown.map((row) => row.getBoundingClientRect()),
    );
    // Measured from the top of its first row's box, as a scroll is.
    const rows = boxes.map(({ top, bottom }) => ({
      top: top - list.clientTop,
      bottom: bottom - list.clientTop,
    }));
    const room = rowWindow(rows, list.clientHeight, next ? rows[shown.indexOf(next)] : undefined);
    start = room.start;
    shorten(list, room.start + list.clientHeight - room.end, minimum);
  });
  if (!unmoved) return;
  if (Math.abs(list.scrollTop - start) >= 1) list.scrollTop = start;
  opened.set(list, list.scrollTop);
}

/**
 * Whether anything of a scrolling reading waits below its fold. A reading may overrun its box by
 * no more than its own bottom padding, every line of it in view: that leaves nothing to read
 * below, and saying "More below" over it sends a reader scrolling a few blank pixels. It is
 * asked as a window opens, still scaling in: the map's key hung nine pixels past the foot of
 * the page, and measured on the smaller screen boxes it was all in view.
 */
export function moreBelow(element: HTMLElement): boolean {
  if (element.clientHeight <= 0) return false;
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 1) return false;
  // Words set straight in the box, outside any element, are measured as the box overruns.
  for (const node of element.childNodes)
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return true;
  const fold = element.scrollTop + element.clientTop + element.clientHeight;
  const boxes = [...element.children]
    .map((child) => child.getBoundingClientRect())
    .filter((box) => box.height > 0);
  return fromTop(element, boxes).boxes.some((box) => box.bottom > fold + 1);
}
