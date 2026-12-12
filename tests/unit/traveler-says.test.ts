import { describe, expect, it } from 'vitest';
import { dialogueFor, travelerSays } from '../../src/content/story';
import { newGame } from '../../src/game/types';

describe('the traveler’s spoken answer', () => {
  it('is the traveler’s own page that continues to the reply', () => {
    const asked = dialogueFor('simon', newGame()).choices[0]!;
    expect(asked).toMatchObject({ label: 'Of course. What do you need?', say: true });
    const page = travelerSays(asked.label, asked.next!);
    expect(page.speaker).toBe('Traveler');
    expect(page.text).toBe('Of course. What do you need?');
    expect(page.choices).toEqual([{ label: 'Click here to continue', next: 'simon-request' }]);
  });
  it('ends as a sentence when the option reads as a heading', () => {
    expect(travelerSays('Tell me about the teacher', 'x').text).toBe('Tell me about the teacher.');
    expect(travelerSays('About the bread…', 'x').text).toBe('About the bread…');
    expect(travelerSays('What is this place?', 'x').text).toBe('What is this place?');
  });
  it('is not used for leaving or for accepting an errand', () => {
    for (const choice of dialogueFor('simon', newGame()).choices.slice(1))
      if (choice.close) expect(choice.say).toBeUndefined();
  });
});
