import { expect, test } from 'vitest';
import { wholeParts } from '../../src/ui/parts';

test('a line joined by “·” is kept part by part, each separator ending the part before', () => {
  expect(wholeParts('Tamar’s resting place · Company for the road')).toBe(
    '<span class="whole-part">Tamar’s resting place ·</span> <span class="whole-part">Company for the road</span>',
  );
  expect(wholeParts('The lanes, house and shore')).toBe('The lanes, house and shore');
});
