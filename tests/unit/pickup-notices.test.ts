import { expect, it } from 'vitest';
import { worldActions } from '../../src/content/campaign/actions';
import { galileeActions } from '../../src/content/galilee/actions';
import { lifeActions } from '../../src/content/life/actions';

// Taking the bread read “Carry the bread to your chosen table.”, an order in the message log
// among lines that each say what was done.
it('says what was picked up, then where it goes', () => {
  const taken = [...worldActions, ...galileeActions, ...lifeActions].filter((a) =>
    /(^|-)take-/.test(a.id),
  );
  expect(taken.length).toBeGreaterThan(7);
  for (const a of taken) expect(a.notice, a.id).toMatch(/^[A-Z][a-z]+ in hand · /);
  // Named for itself: the bench’s cord and its brace were both “Material in hand”.
  const named = new Set(taken.map((a) => a.notice!.split(' ')[0]));
  expect(named.size).toBe(new Set(taken.map((a) => a.id)).size);
});
