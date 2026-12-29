/**
 * Way Pixel draws crisply only on whole pixels. A short line centered in its box starts half a
 * pixel in whenever the two widths differ by an odd number, and on a 1× screen the face then
 * smears into the stone, as "Your satchel" and the emote "Cheer" did. Each single line of the
 * face within the given surfaces is moved onto the pixel grid with a text indent: the smallest
 * shift there is, which moves no box, border or background. A paragraph of several lines set
 * from the left is moved as a whole. A centered one is moved so that most of its lines reach the
 * grid, and each of the others is given a hair of space at its end, which moves its start by half
 * as much.
 */
const INDENTED = 'data-pixel-indent';
const HAIR = 'data-pixel-hair';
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

/** The move that brings most of a centered paragraph's lines onto the grid. */
function paragraphShift(starts: number[]): number {
  let best = 0;
  let most = starts.filter(onGrid).length;
  for (const start of starts) {
    const shift = -offGrid(start);
    const reached = starts.filter((other) => onGrid(other + shift)).length;
    if (reached > most) [best, most] = [shift, reached];
  }
  return best;
}

/** Where the last word of each of a block's lines ends, from the first line down. */
function lineEnds(texts: Text[]): { text: Text; at: number }[] {
  const ends = new Map<number, { text: Text; at: number }>();
  for (const text of texts)
    for (const word of text.data.matchAll(/\S+/g)) {
      const at = word.index + word[0].length;
      const last = document.createRange();
      last.setStart(text, at - 1);
      last.setEnd(text, at);
      ends.set(Math.round(last.getBoundingClientRect().top), { text, at });
    }
  return [...ends].sort(([above], [below]) => above - below).map(([, end]) => end);
}

function removeHair(hair: Element): void {
  const { parentNode } = hair;
  hair.remove();
  // The text it stood in is one again.
  parentNode?.normalize();
}

/**
 * Brings every line of a centered paragraph onto the grid, once it is moved by `shift`. A line
 * already full, which a hair would break elsewhere, is left as it was.
 */
function setHairs(block: HTMLElement, starts: number[], shift: number): void {
  const wants = starts.map((start) => {
    const past = start + shift - Math.floor(start + shift);
    return onGrid(start + shift) ? 0 : 2 * past;
  });
  // From the last line up, so that the ends above stay where they were found.
  for (let line = starts.length - 1; line >= 0; line--) {
    const width = wants[line]!;
    const end = width ? lineEnds(inlineText(block))[line] : undefined;
    if (!end) continue;
    const hair = document.createElement('span');
    hair.setAttribute(HAIR, '');
    hair.setAttribute('aria-hidden', 'true');
    // An empty inline box breaks no line before or after it, as a block set in the line would.
    hair.style.paddingInlineStart = `${width}px`;
    end.text.parentNode!.insertBefore(hair, end.text.splitText(end.at));
    const now = lineStarts(inlineText(block));
    const kept =
      now.length === starts.length &&
      now.every((at, i) => i >= line || Math.abs(at - starts[i]!) < ON_GRID) &&
      onGrid(now[line]! + shift);
    if (!kept) removeHair(hair);
  }
}

/** Whether a box is placed by one it stands in, rather than set where it falls. */
const placed = (node: Element) => /absolute|fixed|sticky/.test(getComputedStyle(node).position);

/** Whether a block lays out what stands in it as boxes in a row or a grid, not as running text. */
const setsBoxes = (block: HTMLElement) => /flex|grid/.test(getComputedStyle(block).display);

/**
 * Meets the first line of a paragraph to the rest, once they are moved by `shift`. A button sets
 * its words as one box; a hair among them made two, and "Track this story" came apart in the
 * middle. An indent adds nothing between them, though it reaches the first line alone. One that
 * would break the lines elsewhere is turned to the pixel on the other side, or given back.
 */
function setIndent(block: HTMLElement, starts: number[], shift: number): void {
  const had = block.style.textIndent;
  const more = -2 * offGrid(starts[0]! + shift);
  if (onGrid(starts[0]! + shift)) return;
  for (const indent of [more, more - 2 * Math.sign(more)]) {
    block.style.textIndent = `${(parseFloat(had) || 0) + indent}px`;
    block.setAttribute(INDENTED, '');
    const [first, ...rest] = lineStarts(inlineText(block));
    if (
      rest.length === starts.length - 1 &&
      rest.every((at, i) => Math.abs(at - starts[i + 1]!) < ON_GRID) &&
      onGrid(first! + shift)
    )
      return;
  }
  block.style.textIndent = had;
  block.toggleAttribute(INDENTED, !!had);
}

/**
 * Moves a block whole, by less than a pixel. It is laid out there rather than translated: Firefox
 * still draws a translated line at the fraction it was laid out at, and every volume's value was
 * smeared. A box with a place of its own is moved by the margin on the side it is placed from.
 */
function moveWhole(blocks: { block: HTMLElement; shift: number }[]): void {
  const moves = blocks.map(({ block, shift }) => {
    const { position, left, marginLeft, marginRight } = getComputedStyle(block);
    const flows = position === 'static' || position === 'relative';
    const from = (position === 'relative' && parseFloat(left)) || 0;
    return { block, shift, flows, from, marginLeft, marginRight };
  });
  for (const { block, shift, flows, from, marginLeft, marginRight } of moves) {
    block.setAttribute(SHIFTED, '');
    if (flows) {
      block.style.position = 'relative';
      block.style.left = `${from + shift}px`;
      continue;
    }
    const stood = block.getBoundingClientRect().left;
    const moved = () => Math.abs(block.getBoundingClientRect().left - stood - shift) < ON_GRID;
    block.style.marginLeft = `${parseFloat(marginLeft) + shift}px`;
    if (moved()) continue;
    block.style.marginLeft = '';
    block.style.marginRight = `${parseFloat(marginRight) - shift}px`;
    if (moved()) continue;
    block.style.marginRight = '';
    block.style.translate = `${shift}px 0`;
  }
}

function putBack(block: HTMLElement): void {
  for (const part of ['position', 'left', 'margin-left', 'margin-right', 'translate'])
    block.style.removeProperty(part);
  block.removeAttribute(SHIFTED);
}

/** The boxes stood on whole pixels as they are drawn, which may hold a surface themselves. */
const framed = new Set<HTMLElement>();

/**
 * Stands each box that is drawn through a transform on whole pixels, as one centered on a screen
 * of odd width is not: both where it is laid out and how far it is drawn from there. Firefox sets
 * the lines in such a box by the first alone, so a line brought onto the grid was drawn off it.
 */
function standFrames(lines: Line[]): void {
  const looked = new Set<Element>();
  const frames: HTMLElement[] = [];
  for (const { block } of lines)
    for (let box: HTMLElement | null = block; box && !looked.has(box); box = box.parentElement) {
      looked.add(box);
      const { transform } = getComputedStyle(box);
      if (transform.startsWith('matrix(1, 0, 0, 1,')) frames.push(box);
    }
  // The outer before the inner, which moves with it.
  frames.sort((a, b) => (a.contains(b) ? -1 : b.contains(a) ? 1 : 0));
  for (const frame of frames) {
    const drawn = Number(getComputedStyle(frame).transform.split(',')[4]);
    const laid = frame.getBoundingClientRect().left - drawn;
    if (onGrid(laid) && onGrid(drawn)) continue;
    framed.add(frame);
    if (!onGrid(laid)) moveWhole([{ block: frame, shift: -offGrid(laid) }]);
    if (!onGrid(drawn)) frame.style.translate = `${-offGrid(drawn)}px 0`;
  }
}

interface Line {
  block: HTMLElement;
  texts: Text[];
}

/**
 * Words set loose beside a block with words of its own, as a place's "Visited" is under its name
 * and "Return to your journey" before its key, have no box to move but the one that holds both.
 * It is moved for them, and each block in it is moved that much less.
 */
function carry(
  block: HTMLElement,
  texts: Text[],
  lines: Line[],
  shifts: { block: HTMLElement; shift: number }[],
): void {
  if (!texts.length || movable(block)) return;
  const starts = lineStarts(texts);
  const by = -offGrid(starts[0] ?? 0);
  if (Math.abs(by) < ON_GRID || !starts.every((start) => onGrid(start + by))) return;
  const within = lines.filter((line) => line.block !== block && block.contains(line.block));
  // One held in another would be moved for both, and one placed by a farther box would lose it.
  if (within.some((line) => !movable(line.block))) return;
  if (getComputedStyle(block).position === 'static')
    if ([...block.querySelectorAll('*')].some((node) => placed(node))) return;
  shifts.push({ block, shift: by });
  for (const { block: held } of within) {
    const own = shifts.find((moved) => moved.block === held);
    if (own) own.shift -= by;
    else shifts.push({ block: held, shift: -by });
  }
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
      if (block instanceof HTMLElement && block.hasAttribute(SHIFTED)) putBack(block);
  for (const surface of shown)
    for (const hair of surface.querySelectorAll(`[${HAIR}]`)) removeHair(hair);
  framed.forEach(putBack);
  framed.clear();
  const lines = candidates(shown);
  standFrames(lines);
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
  // The lines of a centered paragraph start each at its own fraction, so no one move suits them
  // all: a speech of five lines was left with two or three of them smeared.
  const paragraphs = lines.flatMap(({ block, texts }) => {
    if (getComputedStyle(block).textAlign !== 'center' || !movable(block)) return [];
    const starts = lineStarts(texts);
    if (starts.length < 2 || starts.every(onGrid)) return [];
    const boxed = setsBoxes(block);
    return [{ block, starts, boxed, shift: paragraphShift(boxed ? starts.slice(1) : starts) }];
  });
  for (const { block, starts, boxed, shift } of paragraphs)
    (boxed ? setIndent : setHairs)(block, starts, shift);
  const centered = new Set(paragraphs.map(({ block }) => block));
  // Taking those indents back can move lines that had reached the grid, as entries in a row do
  // when one before them narrows, and a block of several lines has no indent to take. So every
  // block is measured once more as it now stands, and any still off the grid is moved whole by
  // its fraction, which moves nothing around it, all measured before any is moved.
  const shifts: { block: HTMLElement; shift: number }[] = lines.flatMap((line) => {
    if (centered.has(line.block)) return [];
    const start = blockStart(line.block, line.texts);
    return start === undefined || onGrid(start)
      ? []
      : [{ block: line.block, shift: -offGrid(start) }];
  });
  for (const { block, shift } of paragraphs) if (shift) shifts.push({ block, shift });
  for (const { block, texts } of lines) carry(block, texts, lines, shifts);
  // A drop-down draws its choice itself, out of a range's reach, a whole number of pixels within
  // its frame. So its frame is brought onto the grid, and the choice with it.
  for (const surface of shown)
    for (const block of surface.querySelectorAll('select')) {
      const { left, width } = block.getBoundingClientRect();
      if (width && Math.abs(offGrid(left)) >= ON_GRID)
        shifts.push({ block, shift: -offGrid(left) });
    }
  moveWhole(shifts);
}

/** Whether a movement carries words with it, rather than a picture alone. */
function carriesText({ effect }: Animation): boolean {
  const moved = effect instanceof KeyframeEffect ? effect.target : null;
  return !moved || !!moved.textContent?.trim();
}

/** Whether anything is other than it was: what is hidden is often told to hide again. */
export const altered = (
  records: readonly Pick<MutationRecord, 'type' | 'target' | 'attributeName' | 'oldValue'>[],
) =>
  records.some(
    ({ type, target, attributeName, oldValue }) =>
      type !== 'attributes' || (target as Element).getAttribute(attributeName!) !== oldValue,
  );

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
      // Nor is a picture's own: a speaker's head talks for two seconds, and the speech beside it
      // was smeared all that while and then stirred.
      const moving = shown
        .flatMap((surface) => surface.getAnimations({ subtree: true }))
        .filter(
          (animation) =>
            animation.playState === 'running' &&
            carriesText(animation) &&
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
  // The prompt and the route's line are written afresh many times a second, mostly as they
  // were, and each time every line on the page was measured again.
  const observer = new MutationObserver((records) => {
    if (altered(records)) schedule();
  });
  const watch = () => {
    for (const surface of surfaces)
      observer.observe(surface, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeOldValue: true,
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
