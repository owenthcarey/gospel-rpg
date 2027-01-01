import { describe, expect, it } from 'vitest';
import { foldCut, frameHeads, moreBelow, rowWindow } from '../../src/ui/reading-fold';

const lines = [
  { top: 100, bottom: 120 },
  { top: 124, bottom: 144 },
  { top: 148, bottom: 168 },
];

describe('a reading’s fold', () => {
  it('rises to the top of a line it would cut through', () => {
    expect(foldCut(130, lines)).toBe(6);
    expect(foldCut(166, lines)).toBe(18);
  });
  it('stays where it falls between lines or past them all', () => {
    expect(foldCut(146, lines)).toBe(0);
    expect(foldCut(200, lines)).toBe(0);
  });
  it('leaves a line that only grazes the fold', () => {
    expect(foldCut(120.5, lines)).toBe(0);
    expect(foldCut(124.5, lines)).toBe(0);
  });
  it('rises past the one pixel of a frame that would show as a stray line', () => {
    expect(foldCut(125, lines)).toBe(1);
  });
  it('clears the tallest of lines side by side at the fold', () => {
    expect(foldCut(130, [...lines, { top: 120, bottom: 150 }])).toBe(10);
  });
  it('rises again where clearing one column crosses a line of the next', () => {
    // Past the top of the line at 124, a taller line beside it from 110 to 140 is still cut, and
    // past that the line at 100.
    expect(foldCut(130, [...lines, { top: 110, bottom: 140 }])).toBe(30);
    expect(foldCut(130, [{ top: 110, bottom: 140 }, ...lines])).toBe(30);
  });
});

describe('the head of a framed box', () => {
  const plan = { top: 110, bottom: 200 };
  const inside = [
    { top: 90, bottom: 105 },
    { top: 124, bottom: 144 },
    { top: 148, bottom: 168 },
  ];
  it('runs from its frame through its own first line', () => {
    expect(frameHeads([plan], inside)).toEqual([{ top: 110, bottom: 144 }]);
    expect(frameHeads([{ top: 300, bottom: 340 }], inside)).toEqual([]);
  });
  it('is shown with a line in it or not at all', () => {
    const all = [...inside, ...frameHeads([plan], inside)];
    expect(foldCut(117, inside)).toBe(0);
    expect(foldCut(117, all)).toBe(7);
    // Through its first line, the fold rises past the empty head as well.
    expect(foldCut(130, all)).toBe(20);
    expect(foldCut(146, all)).toBe(0);
  });
});

describe('moreBelow', () => {
  /** A page 669px tall at `scale`, whose last passage ends `past` its fold. */
  const page = (past: number, scale: number, scrolled = 0): HTMLElement => {
    const top = 130 + (1 - scale) * 400,
      foot = (669 + past - scrolled) * scale + top;
    return {
      clientHeight: 669,
      offsetHeight: 669,
      clientTop: 0,
      scrollTop: scrolled,
      scrollHeight: 669 + past + 18,
      childNodes: [],
      children: [{ getBoundingClientRect: () => ({ top: foot - 60, bottom: foot, height: 60 }) }],
      getBoundingClientRect: () => ({ top, bottom: top + 669 * scale, height: 669 * scale }),
    } as unknown as HTMLElement;
  };

  // The map's key hung nine pixels past the page's foot, and the window, measured as it grew
  // into place, said nothing of it.
  it('answers the same for a window still scaling in as for one that has', () => {
    for (const scale of [0.96, 0.98, 1]) {
      expect(moreBelow(page(9, scale)), `${scale}`).toBe(true);
      expect(moreBelow(page(0, scale)), `${scale}`).toBe(false);
      expect(moreBelow(page(30, scale, 20)), `${scale}`).toBe(true);
      expect(moreBelow(page(30, scale, 30)), `${scale}`).toBe(false);
    }
  });
});

describe('rowWindow', () => {
  // Two entries of two lines, then one of one line, then two and two.
  const rows = [0, 80, 160, 220, 300].map((top, i) => ({
    top,
    bottom: [80, 160, 220, 300, 380][i]!,
  }));
  it('shows a list from its start, as far as the last whole entry', () => {
    expect(rowWindow(rows, 200)).toEqual({ start: 0, end: 160 });
    expect(rowWindow(rows, 200, rows[1])).toEqual({ start: 0, end: 160 });
  });
  it('starts on the earliest entry that leaves the next stop whole, and stops on a whole one', () => {
    expect(rowWindow(rows, 200, rows[2])).toEqual({ start: 80, end: 220 });
    expect(rowWindow(rows, 230, rows[3])).toEqual({ start: 80, end: 300 });
  });
  it('comes to rest on the last entry', () => {
    expect(rowWindow(rows, 200, rows[4])).toEqual({ start: 220, end: 380 });
  });
  it('starts on the next stop itself where there is room for no more', () => {
    expect(rowWindow(rows, 50, rows[3])).toMatchObject({ start: 220 });
  });
});
