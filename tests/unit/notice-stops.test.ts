import { describe, expect, it } from 'vitest';
import { noticeFor } from '../../src/content/notices';
import { transition } from '../../src/game/quest';
import { newGame, type GameEvent } from '../../src/game/types';

describe('the first morning’s notices', () => {
  it('each end as a sentence does, as every other notice in the game ends', () => {
    // "Chapter begun · A place by the water" stood alone without its stop.
    const events: GameEvent[] = [
      { type: 'accept-quest' },
      { type: 'collect', item: 'net' },
      { type: 'collect', item: 'bread' },
      { type: 'deliver' },
      { type: 'listen' },
    ];
    let state = newGame();
    const said: string[] = [];
    for (const event of events) {
      const next = transition(state, event);
      const notice = noticeFor(event, state, next);
      if (notice) said.push(notice);
      state = next;
    }
    expect(said).toContain('Chapter begun · A place by the water.');
    for (const notice of said) expect(notice).toMatch(/[.?!]$/);
  });
});
