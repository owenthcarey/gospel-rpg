import { describe, expect, it } from 'vitest';
import { shadeEdges } from '../../src/ui/scroll-shade';

/** A page 100px tall holding 300px, as far as the shading looks at one. */
function page(scrollTop: number, scrollHeight = 300, more = true) {
  const set = new Map<string, string>();
  const style = {
    getPropertyValue: (name: string) => set.get(name) ?? '',
    setProperty: (name: string, value: string) => void set.set(name, value),
  };
  shadeEdges({ scrollTop, scrollHeight, clientHeight: 100, style } as unknown as HTMLElement, more);
  return [set.get('--shade-above'), set.get('--shade-below')];
}

describe('the shade at a scrolling page’s edges', () => {
  it('stands only where there is more to read', () => {
    expect(page(0)).toEqual(['0', '1.00']);
    expect(page(100)).toEqual(['1.00', '1.00']);
    expect(page(200)).toEqual(['1.00', '0']);
    expect(page(0, 100)).toEqual(['0', '0']);
    // Only the page's own blank foot is left below.
    expect(page(0, 116, false)).toEqual(['0', '0']);
  });
  it('deepens over the first of the scroll, and takes rounding for the end', () => {
    expect(page(12)[0]).toBe('0.50');
    expect(page(199.4)[1]).toBe('0');
  });
});
