import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dialogueFor } from '../../src/content/story';
import { newGame, type GameState } from '../../src/game/types';
import { parseSave } from '../../src/persistence/schema';

const saves = 'tests/fixtures/saves/';
const journeys: [string, GameState][] = [
  ['a new journey', newGame()],
  ...readdirSync(saves)
    .filter((name) => name.endsWith('.json'))
    .map((name): [string, GameState] => [
      name,
      parseSave(JSON.parse(readFileSync(saves + name, 'utf8'))).state,
    ]),
];

describe('a question asked aloud', () => {
  // "About the bread…" once brought back Miriam's greeting, and the two went round in a circle.
  it.each(journeys)('is answered with something new, or with something to do: %s', (_, state) => {
    for (const who of ['simon', 'miriam', 'ezra']) {
      const opening = dialogueFor(who, state);
      if (opening.choices.some((choice) => choice.event)) continue;
      const seen = new Set([who]);
      for (const id of seen)
        for (const choice of dialogueFor(id, state).choices) {
          if (!choice.next) continue;
          seen.add(choice.next);
          // Ezra opens on the boats once they have returned, so asking for them is asking again.
          if (choice.say && choice.next !== 'ezra-after')
            expect(dialogueFor(choice.next, state).text, `${who}: ${choice.label}`).not.toBe(
              opening.text,
            );
        }
    }
  });

  it('about the bread is answered to suit where the loaves are', () => {
    const about = (state: GameState) =>
      dialogueFor('miriam-village', state).choices.find((choice) => /bread/.test(choice.label))!
        .next!;
    const fresh = newGame();
    const asked: GameState = { ...fresh, quest: 'gathering' };
    const carrying: GameState = { ...asked, inventory: ['bread'] };
    expect(dialogueFor(about(fresh), fresh).text).toContain('Simon will know who can carry them');
    expect(dialogueFor(about(asked), asked).choices[0]!.label).toBe('Take the bread for Simon');
    expect(dialogueFor(about(carrying), carrying).text).toContain('Keep the linen over them');
  });

  it('of one kind leads on to the other, without starting the talk again', () => {
    expect(dialogueFor('ezra-place', newGame()).choices.map((choice) => choice.next)).toContain(
      'ezra-invitation',
    );
  });
});
