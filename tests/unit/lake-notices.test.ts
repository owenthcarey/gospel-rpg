import { describe, expect, it } from 'vitest';
import { noticeFor } from '../../src/content/notices';
import { transition } from '../../src/game/quest';
import { STORM_SCENES } from '../../src/game/lake/types';
import type { GameEvent, GameState } from '../../src/game/types';
import { lakeAction, lakeStart, sail, stormStart } from '../helpers/lake';

const say = (state: GameState, event: GameEvent) => {
  const next = transition(state, event);
  return { next, notice: noticeFor(event, state, next) };
};

describe('the lake’s milestones in the chatbox', () => {
  it('announces a reading that fits both clues, and stays quiet on a wrong one', () => {
    let s = sail(lakeAction(lakeStart(), 'accept', 'joel'));
    for (const id of ['reeds', 'split-rock']) s = lakeAction(s, 'evidence-' + id, 'lake-' + id);
    const wrong = say(s, { type: 'lake-interpret', id: 'exposed' });
    expect(wrong.next.lake.trail.interpretation).toBe('exposed');
    expect(wrong.notice).toBeUndefined();
    const right = say(wrong.next, { type: 'lake-interpret', id: 'sheltered' });
    expect(right.next.lake.trail.stage).toBe('interpreted');
    expect(right.notice).toBe(
      'Both clues point to the sheltered cove. Pass the headland and dock there.',
    );
  });
  it('announces the end of Mark’s account only once it is witnessed', () => {
    let s = stormStart();
    for (const checkpoint of STORM_SCENES) {
      const step = say(s, { type: 'storm-next', checkpoint });
      expect(step.notice === undefined).toBe(step.next.lake.chapter.stage === 'witnessing');
      s = step.next;
    }
    expect(s.lake.chapter.stage).toBe('aftermath');
  });
});
