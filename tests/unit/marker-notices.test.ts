import { describe, expect, it } from 'vitest';
import { noticeFor } from '../../src/content/notices';
import { transition } from '../../src/game/quest';
import { trailHint } from '../../src/game/road/objectives';
import { lakeGoal } from '../../src/game/lake/objectives';
import { trailEvidenceView } from '../../src/ui/views/road';
import type { GameEvent, GameState } from '../../src/game/types';
import { lakeAt, lakeStart, lakeAction, sail } from '../helpers/lake';
import { roadAction, roadAt, roadStart } from '../helpers/road';

const say = (state: GameState, event: GameEvent) => {
  const next = transition(state, event);
  return { next, notice: noticeFor(event, state, next) };
};

describe('recording a marker says what is left', () => {
  for (const [first, second, remains] of [
    ['spring', 'terrace', 'the paired stones on the eastern rise'],
    ['terrace', 'spring', 'the spring west of the fork'],
  ] as const)
    it(`names the road marker still to find after the ${first}`, () => {
      let s = roadAction(roadStart(), 'trail-accept');
      s = transition(s, { type: 'road-hint' });
      s = transition(s, { type: 'road-hint' });
      const one = say(roadAt(s, 'road-' + first), { type: 'road-evidence', id: first });
      expect(one.notice).toBe(`You note the marker. One remains: ${remains}.`);
      expect(trailHint(one.next)).toContain('One marker remains');
      expect(trailEvidenceView(one.next)).not.toContain('either marker first');
      const both = say(roadAt(one.next, 'road-' + second), { type: 'road-evidence', id: second });
      expect(both.notice).toBe('Both markers found. Return to Tamar to compare them.');
      expect(trailHint(both.next)).toContain('Return to Tamar');
      expect(trailEvidenceView(both.next)).not.toContain('Show a more specific hint');
      expect(trailEvidenceView(both.next)).toContain('Compare with Tamar');
    });
  it('names the lake landmark still to find, then sends the player to compare', () => {
    const s = sail(lakeAction(lakeStart(), 'accept', 'joel'));
    const one = say(lakeAt(s, 'lake-reeds'), { type: 'lake-action', id: 'evidence-reeds' });
    expect(one.notice).toBe('You note the landmark. One remains: the split rock at the turn.');
    expect(lakeGoal({ ...one.next, tracking: 'crossing' })?.text).toBe(
      'Study the remaining landmark: the split rock at the turn.',
    );
    const both = say(lakeAt(one.next, 'lake-split-rock'), {
      type: 'lake-action',
      id: 'evidence-split-rock',
    });
    expect(both.notice).toBe(
      'Both landmarks found. Compare your clues in A sheltered way in the journal.',
    );
    // The arrow leads to Joel, who hears the answer too, and the card named the journal alone.
    const goal = lakeGoal({ ...both.next, tracking: 'crossing' })!;
    expect(goal.target).toBe('joel');
    expect(goal.text).toBe('Compare the two landmarks in the journal or with Joel.');
  });
});
