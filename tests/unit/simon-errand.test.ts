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
