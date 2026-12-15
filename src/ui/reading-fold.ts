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
  for (const line of lines)
    if (line.top < fold - 1 && line.bottom > fold + 1) top = Math.min(top, line.top);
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
    range.selectNodeContents(node);
    for (const rect of range.getClientRects())
      if (rect.width && rect.height) lines.push({ top: rect.top, bottom: rect.bottom });
  }
  return lines;
}

/**
 * Shortens a scrolling reading that runs below its fold so the fold falls between two lines, as
 * the reading stands at its start; scrolled, its lines are measured as though it were not. A
 * `cover` pinned to the reading's foot, as a conversation's answers are, is its fold instead.
 */
export function fitReadingFold(
  reading: HTMLElement,
  minimum = 60,
  cover?: HTMLElement | null,
): void {
  reading.style.removeProperty('max-height');
  if (reading.scrollHeight <= reading.clientHeight + 1) return;
  const box = reading.getBoundingClientRect();
  const fold = Math.min(
    box.top + reading.clientTop + reading.clientHeight,
    cover ? cover.getBoundingClientRect().top : Infinity,
  );
  const scrolled = reading.scrollTop;
  const lines = lineBoxes(reading, cover).map((line) => ({
    top: line.top + scrolled,
    bottom: line.bottom + scrolled,
  }));
  const cut = foldCut(fold, lines);
  if (cut > 0 && box.height - cut >= minimum)
    reading.style.maxHeight = `${Math.floor((box.height - cut) * 100) / 100}px`;
}
