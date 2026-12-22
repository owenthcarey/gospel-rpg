import { afterEach, expect, it, vi } from 'vitest';
import { Interface } from '../../src/ui/interface';

afterEach(() => vi.unstubAllGlobals());

/**
 * A neighbor's name came back into view on the very frame a remark of theirs was due. Its node was
 * still hidden, so it read as having no height, and the remark was written across the name until
 * the next frame, which a slow device holds long enough to read.
 */
it('stands a remark over a name that is only now coming into view', () => {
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
  }) as { placeRemarks(placed: object[], reserved: object[]): void };
  ui.placeRemarks([{ id: 'neri', x: 400, y: 300, visible: true }], []);
  const foot = Number(/translate\([\d.]+px,([\d.]+)px\)/.exec(span.style.transform)![1]);
  // The name is 24px tall with its foot at 300.
  expect(foot).toBeLessThanOrEqual(276);
});
