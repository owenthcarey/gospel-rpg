import { describe, expect, it } from 'vitest';
import { dialogueFor } from '../../src/content/story';
import { newGame } from '../../src/game/types';

function gathering(inventory: ('net' | 'bread')[]) {
  return { ...newGame(), quest: 'gathering' as const, inventory };
}

describe('Simon follows the errand as it is gathered', () => {
  it('names both places before either is found', () => {
    expect(dialogueFor('simon', gathering([])).text).toContain(
      'When you have both the net and the bread',
    );
  });
  it('names only what is still missing', () => {
    const net = dialogueFor('simon', gathering(['net'])).text;
    expect(net).toContain('You have the mended net. Miriam has bread');
    expect(net).not.toContain('drying rack');
    const bread = dialogueFor('simon', gathering(['bread'])).text;
    expect(bread).toContain('You have Miriam’s bread. The mended net is still on the drying rack');
  });
});

describe('Ezra names only the places still to remember', () => {
  const exploring = (discoveries: ('well' | 'olive' | 'shore')[]) => ({
    ...newGame(),
    villageStory: 'exploring' as const,
    discoveries,
  });
  it('lists all three before any is found', () => {
    expect(dialogueFor('ezra', exploring([])).text).toContain(
      'Visit the well, rest beneath the olive trees, and look out over the lake.',
    );
  });
  it('drops the places already remembered', () => {
    expect(dialogueFor('ezra', exploring(['well'])).text).toContain(
      'There is no hurry. Rest beneath the olive trees and look out over the lake. Come back',
    );
    expect(dialogueFor('ezra', exploring(['well', 'shore'])).text).toContain(
      'There is no hurry. Rest beneath the olive trees. Come back',
    );
  });
});
