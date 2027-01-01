import { expect, it } from 'vitest';
import { altered } from '../../src/ui/crisp';

const written = (from: string | null, to: string | null) => ({
  type: 'attributes' as const,
  attributeName: 'hidden',
  oldValue: from,
  target: { getAttribute: () => to } as unknown as Node,
});

it('takes a page for altered by a new value or new words, not by the same value said again', () => {
  expect(altered([written('', ''), written(null, null)])).toBe(false);
  expect(altered([written('', ''), written(null, '')])).toBe(true);
  // Hidden to be measured and shown again in one step: it may have been laid out anew between.
  expect(altered([written(null, null), written('', null)])).toBe(true);
  expect(
    altered([{ ...written(null, null), type: 'childList', attributeName: null, oldValue: null }]),
  ).toBe(true);
});
