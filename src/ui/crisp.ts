/**
 * Way Pixel draws crisply only on whole pixels. A short line centered in its box starts half a
 * pixel in whenever the two widths differ by an odd number, and on a 1× screen the face then
 * smears into the stone, as "Your satchel" and the emote "Cheer" did. Each single line of the
 * face within the given surfaces is moved onto the pixel grid with a text indent: the smallest
 * shift there is, which moves no box, border or background. A paragraph of several lines set
 * from the left is moved as a whole, and a centered one so that its later lines reach the grid,
 * with an indent to bring its first to them.
 */
const INDENTED = 'data-pixel-indent';
const SHIFTED = 'data-pixel-shift';

const isPixelFace = (style: CSSStyleDeclaration) => style.fontFamily.includes('Way Pixel');

/** The text a block sets on its own lines: its text and that of the inline elements in it. */
function inlineText(block: Element): Text[] {
  const found: Text[] = [];
  for (const node of block.childNodes) {
    if (node instanceof Text) {
      if (node.data.trim()) found.push(node);
    } else if (node instanceof HTMLElement && getComputedStyle(node).display === 'inline')
      found.push(...inlineText(node));
  }
  return found;
}

/** Where a block's text starts, when all of it sits on one visible line. */
function lineStart(texts: Text[]): number | undefined {
  const rects = texts.flatMap((text) => {
    const range = document.createRange();
    range.selectNodeContents(text);
    return [...range.getClientRects()].filter((rect) => rect.width > 0);
  });
  const first = rects[0];
  if (!first) return undefined;
  const oneLine = rects.every((rect) => rect.top < first.bottom - 1 && rect.bottom > first.top + 1);
  return oneLine ? Math.min(...rects.map((rect) => rect.left)) : undefined;
}

/**
 * Whether a block can be moved whole without carrying another block's text with it: all its text
 * is its own, set in its lines, though it may hold an icon or other picture.
 */
const movable = (block: HTMLElement) =>
  [...block.children].every(
    (child) => getComputedStyle(child).display === 'inline' || !child.textContent?.trim(),
  );

/** Where each of a block's lines starts, from the first down. */
function lineStarts(texts: Text[]): number[] {
  const lines = new Map<number, number>();
  for (const text of texts) {
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const rect of range.getClientRects()) {
      if (rect.width <= 0) continue;
      const top = Math.round(rect.top);
      lines.set(top, Math.min(lines.get(top) ?? Infinity, rect.left));
    }
  }
  return [...lines].sort(([above], [below]) => above - below).map(([, start]) => start);
}

/**
 * Where a block's lines start, when it holds nothing but text and inline elements and every
 * line is equally far from a whole pixel, whatever its alignment: such a block can be moved as
 * a whole, without disturbing anything set within or around it.
 */
function blockStart(block: HTMLElement, texts: Text[]): number | undefined {
  if (!movable(block)) return undefined;
  const starts = lineStarts(texts);
  const first = starts[0];
  if (first === undefined) return undefined;
  const even = starts.every((start) => Math.abs(offGrid(start) - offGrid(first)) < ON_GRID);
  return even ? first : undefined;
}

const offGrid = (start: number) => start - Math.round(start);
/**
 * Glyphs are placed to a quarter pixel, so a line within a tenth of one is drawn on it. Layout
 * itself moves in steps of a sixty-fourth, which a centered line halves, so exactly whole is not
 * always within reach.
 */
const ON_GRID = 0.1;

const onGrid = (start: number) => Math.abs(offGrid(start)) < ON_GRID;

/** The move that brings most of a centered paragraph's lines after its first onto the grid. */
function paragraphShift(rest: number[]): number {
  let best = 0;
  let most = rest.filter(onGrid).length;
  for (const start of rest) {
    const shift = -offGrid(start);
    const reached = rest.filter((other) => onGrid(other + shift)).length;
    if (reached > most) [best, most] = [shift, reached];
  }
  return best;
}

interface Line {
  block: HTMLElement;
  texts: Text[];
}

function candidates(surfaces: Iterable<Element>): Line[] {
  const found: Line[] = [];
  for (const surface of surfaces)
    for (const block of [surface, ...surface.querySelectorAll('*')]) {
      if (!(block instanceof HTMLElement) || !block.getClientRects().length) continue;
      const display = getComputedStyle(block).display;
      // A text indent moves a block's first line; an inline box's text is its block's to move.
      if (display === 'inline' || display === 'contents') continue;
      const texts = inlineText(block);
      if (texts.some((text) => isPixelFace(getComputedStyle(text.parentElement!))))
        found.push({ block, texts });
    }
  return found;
}

/** Brings every single line of the pixel face in these surfaces onto whole pixels. */
export function snapPixelLines(surfaces: Iterable<Element>): void {
  const shown = [...surfaces];
  for (const surface of shown)
    for (const block of [surface, ...surface.querySelectorAll(`[${INDENTED}]`)])
      if (block instanceof HTMLElement && block.hasAttribute(INDENTED)) {
        block.style.textIndent = '';
        block.removeAttribute(INDENTED);
      }
  for (const surface of shown)
    for (const block of [surface, ...surface.querySelectorAll(`[${SHIFTED}]`)])
      if (block instanceof HTMLElement && block.hasAttribute(SHIFTED)) {
        block.style.translate = '';
        block.removeAttribute(SHIFTED);
      }
  const lines = candidates(shown);
  // How far an indent moves a line depends on how the line is set: a centered line moves half of
  // it, one in a centered flex box less again, as its box grows too. So each off-grid line is
  // measured after a first guess and its indent solved from how far that moved it, a few times
  // at most, with every line set before any is measured again.
  const pending = lines.flatMap((line) => {
    const start = lineStart(line.texts);
    if (start === undefined || Math.abs(offGrid(start)) < ON_GRID) return [];
    return [{ ...line, target: Math.round(start), start, indent: 0, next: -2 * offGrid(start) }];
  });
  let open = pending;
  for (let step = 0; step < 3 && open.length; step++) {
    for (const line of open) {
      line.block.style.textIndent = `${line.next}px`;
      line.block.setAttribute(INDENTED, '');
    }
    open = open.filter((line) => {
      const start = lineStart(line.texts);
      if (start === undefined) return false;
      if (Math.abs(start - line.target) < ON_GRID) return false;
      const moved = (start - line.start) / (line.next - line.indent);
      line.start = start;
      line.indent = line.next;
      if (!Number.isFinite(moved) || Math.abs(moved) < 0.1) return false;
      line.next = line.indent - (start - line.target) / moved;
      return true;
    });
  }
  // A line an indent cannot bring onto the grid, as one set from the right, gives its indent
  // back.
  const unmoved = pending.filter((line) => {
    const start = lineStart(line.texts);
    return start === undefined || Math.abs(start - line.target) >= ON_GRID;
  });
  for (const line of unmoved) {
    line.block.style.textIndent = '';
    line.block.removeAttribute(INDENTED);
  }
  // The lines of a centered paragraph start each at its own fraction, and only the first can be
  // indented. So the paragraph is moved for the rest, and its first line indented to meet them.
  const paragraphs = lines.flatMap(({ block, texts }) => {
    if (getComputedStyle(block).textAlign !== 'center' || !movable(block)) return [];
    const starts = lineStarts(texts);
    const [first, ...rest] = starts;
    if (first === undefined || !rest.length || starts.every(onGrid)) return [];
    const shift = paragraphShift(rest);
    return [{ block, texts, starts, shift, indent: -2 * offGrid(first + shift) }];
  });
  // An indent that broke the lines elsewhere, as in a first line already full, is turned to the
  // pixel on the other side, and given back if that misses too.
  let unset = paragraphs;
  for (const turn of [0, 2, undefined]) {
    for (const { block, indent } of unset) {
      const next = turn === undefined ? undefined : indent - turn * Math.sign(indent);
      block.style.textIndent = next === undefined ? '' : `${next}px`;
      block.toggleAttribute(INDENTED, next !== undefined);
    }
    unset = unset.filter(({ texts, starts, shift }) => {
      const now = lineStarts(texts);
      const kept =
        now.length === starts.length && now.slice(1).every((at, i) => at === starts[i + 1]);
      return !kept || !onGrid(now[0]! + shift);
    });
  }
  const centered = new Set(paragraphs.map(({ block }) => block));
  // Taking those indents back can move lines that had reached the grid, as entries in a row do
  // when one before them narrows, and a block of several lines has no indent to take. So every
  // block is measured once more as it now stands, and any still off the grid is moved whole by
  // its fraction: a translation, which lays nothing out again, all measured before any is moved.
  const shifts: { block: HTMLElement; shift: number }[] = lines.flatMap((line) => {
    if (centered.has(line.block)) return [];
    const start = blockStart(line.block, line.texts);
    return start === undefined || Math.abs(offGrid(start)) < ON_GRID
      ? []
      : [{ block: line.block, shift: -offGrid(start) }];
  });
  for (const { block, shift } of paragraphs) if (shift) shifts.push({ block, shift });
  // A drop-down draws its choice itself, out of a range's reach, a whole number of pixels within
  // its frame. So its frame is brought onto the grid, and the choice with it.
  for (const surface of shown)
    for (const block of surface.querySelectorAll('select')) {
      const { left, width } = block.getBoundingClientRect();
      if (width && Math.abs(offGrid(left)) >= ON_GRID)
        shifts.push({ block, shift: -offGrid(left) });
    }
  for (const { block, shift } of shifts) {
    block.style.translate = `${shift}px 0`;
    block.setAttribute(SHIFTED, '');
  }
}

/**
 * Keeps the given surfaces' lines on the grid as they are drawn, shown, resized and as the
 * face itself arrives. Changes are gathered into one pass a frame.
 */
export function keepPixelLinesCrisp(surfaces: Element[]): () => void {
  let frame = 0;
  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const shown = surfaces.filter((surface) => surface.isConnected);
      // A window still zooming or sliding in would be measured where it will not rest, so the
      // pass waits for every movement that ends; a lasting glow or pulse is no reason to wait.
      const moving = shown
        .flatMap((surface) => surface.getAnimations({ subtree: true }))
        .filter(
          (animation) =>
            animation.playState === 'running' &&
            Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)),
        );
      if (moving.length) {
        void Promise.allSettled(moving.map((animation) => animation.finished)).then(schedule);
        return;
      }
      observer.disconnect();
      snapPixelLines(shown);
      watch();
    });
  };
  const observer = new MutationObserver(schedule);
  const watch = () => {
    for (const surface of surfaces)
      observer.observe(surface, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['hidden', 'class', 'aria-pressed', 'aria-expanded'],
      });
  };
  watch();
  // The reading size is set on the document itself and resizes the face everywhere.
  const reading = new MutationObserver(schedule);
  reading.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-text-size'],
  });
  window.addEventListener('resize', schedule);
  void document.fonts?.ready.then(schedule);
  schedule();
  return () => {
    observer.disconnect();
    reading.disconnect();
    window.removeEventListener('resize', schedule);
    if (frame) cancelAnimationFrame(frame);
  };
}
