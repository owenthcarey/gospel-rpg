import { afterEach, expect, it, vi } from 'vitest';
import { Interface } from '../../src/ui/interface';

afterEach(() => vi.unstubAllGlobals());

/** One neighbor's remark, placed frame by frame over a name 24px tall. */
function remark() {
  const span = {
    className: '',
    textContent: '',
    hidden: false,
    offsetWidth: 120,
    offsetHeight: 14,
    classList: { toggle: () => false },
    style: { transform: '' },
  };
  vi.stubGlobal('document', { createElement: () => span });
  const ui = Object.assign(Object.create(Interface.prototype), {
    root: { clientWidth: 800 },
    remarkLines: [{ id: 'neri', text: 'A long road is shorter in company.' }],
    // Hidden, as it was last frame: it has no box of its own yet.
    labelNodes: new Map([['neri', { offsetHeight: 0 }]]),
    nameHeights: new Map([['neri', 24]]),
    overhead: { append: () => undefined },
    overheadNodes: new Map(),
    overheadSizes: new WeakMap(),
    remarkBoxes: new Map(),
    remarkCrossed: new WeakMap(),
  }) as { placeRemarks(placed: object[], reserved: object[], still?: () => object[]): void };
  return { span, ui, at: [{ id: 'neri', x: 400, y: 300, visible: true }] };
}

/**
 * A neighbor's name came back into view on the very frame a remark of theirs was due. Its node was
 * still hidden, so it read as having no height, and the remark was written across the name until
 * the next frame, which a slow device holds long enough to read.
 */
it('stands a remark over a name that is only now coming into view', () => {
  const { span, ui, at } = remark();
  ui.placeRemarks(at, []);
  const foot = Number(/translate\([\d.]+px,([\d.]+)px\)/.exec(span.style.transform)![1]);
  // The name is 24px tall with its foot at 300.
  expect(foot).toBeLessThanOrEqual(276);
});

it('leaves a line being read up while a name passes over it, but never over a panel', () => {
  const { span, ui, at } = remark();
  const clock = vi.spyOn(performance, 'now');
  const frame = (now: number, reserved: object[], names: object[]) => {
    clock.mockReturnValue(now);
    ui.placeRemarks(at, reserved, () => names);
    return !span.hidden;
  };
  // No room above the name or below it, nor to either side.
  const everywhere = { left: 0, right: 800, top: 200, bottom: 400 };
  expect(frame(0, [], [])).toBe(true);
  expect(frame(50, [], [everywhere])).toBe(true);
  expect(frame(100, [], [everywhere])).toBe(true);
  expect(frame(150, [], [])).toBe(true);
  // One that stays there takes the line down.
  expect(frame(200, [], [everywhere])).toBe(true);
  expect(frame(650, [], [everywhere])).toBe(false);
  expect(frame(700, [], [everywhere])).toBe(false);
  expect(frame(750, [], [])).toBe(true);
  expect(frame(800, [everywhere], [])).toBe(false);
  clock.mockRestore();
});

it('writes no new line across a name that is there already', () => {
  const { span, ui, at } = remark();
  ui.placeRemarks(at, [], () => [{ left: 0, right: 800, top: 200, bottom: 400 }]);
  expect(span.hidden).toBe(true);
});
