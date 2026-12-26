import { describe, expect, it } from 'vitest';
import { dialogueFor } from '../../src/content/story';
import { itemSprites } from '../../src/ui/item-art';
import { newGame } from '../../src/game/types';
import { transition } from '../../src/game/quest';

describe('a thing’s narration', () => {
  it('shows the net itself, and names Simon only once he has asked for it', () => {
    const before = dialogueFor('nets', newGame());
    expect(before.art).toBe('net');
    expect(itemSprites[before.art!]).toBeDefined();
    expect(before.text).not.toContain('Simon');
    const asked = dialogueFor('nets', transition(newGame(), { type: 'accept-quest' }));
    expect(asked.text).toContain('This is the net Simon needs.');
  });
});
