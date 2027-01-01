import { expect, test } from 'vitest';
import { wholeParts } from '../../src/ui/parts';

test('a line joined by “·” is kept part by part, each separator ending the part before', () => {
  expect(wholeParts('Tamar’s resting place · Company for the road')).toBe(
    '<span class="whole-part">Tamar’s resting place&nbsp;·</span> <span class="whole-part">Company for the road</span>',
  );
  expect(wholeParts('The lanes, house and shore')).toBe('The lanes, house and shore');
});

test('lets a long phrase run on from the part before it, rather than leave that part alone', () => {
  expect(wholeParts('Inspect · Water and a carved branch')).toBe(
    '<span class="whole-part">Inspect&nbsp;·</span> Water and a carved branch',
  );
  // Its length is that of its words, not of the markup round them.
  expect(wholeParts('The lanes · <span class="slot-time">Dec 22, 6:54 AM</span>')).toBe(
    '<span class="whole-part">The lanes&nbsp;·</span> <span class="whole-part"><span class="slot-time">Dec 22, 6:54 AM</span></span>',
  );
});

test('a long phrase keeps the separator after it, which never starts a line', () => {
  expect(wholeParts('Where the mended net hung · Simon has it now')).toBe(
    'Where the mended net hung&nbsp;· <span class="whole-part">Simon has it now</span>',
  );
});
