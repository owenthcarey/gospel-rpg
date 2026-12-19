import { describe, expect, it } from 'vitest';
import { ToldError, UNTOLD, told, unloaded } from '../../src/game/told';
import { SaveError, importSave } from '../../src/persistence/schema';
import { toastKind } from '../../src/ui/hud';

describe('what the player is told when something fails', () => {
  it('shows a message written for the player as it is', () => {
    expect(
      told(new ToldError('The save could not be written. Try exporting a file instead.')),
    ).toBe('The save could not be written. Try exporting a file instead.');
  });
  it('shows a save file’s fault as it is', () => {
    let thrown: unknown;
    try {
      importSave('not a save');
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(SaveError);
    expect(told(thrown)).toBe('The file is not readable JSON. Choose an exported journey file.');
  });
  it('keeps the code’s own words for the developer', () => {
    expect(told(new TypeError("Cannot read properties of undefined (reading 'position')"))).toBe(
      UNTOLD,
    );
    expect(told(new Error('Missing region asset: boat'))).toBe(UNTOLD);
    expect(told(new DOMException('The operation failed.', 'UnknownError'))).toBe(UNTOLD);
    expect(told('a string')).toBe(UNTOLD);
    expect(told(undefined)).toBe(UNTOLD);
  });
  it('says why a place could not load, by whether there is a connection', () => {
    expect(unloaded(true)).toBe(
      'This part of Galilee could not load. Check your connection, then try again.',
    );
    expect(unloaded(false)).toBe(
      'There is no connection, and this part of Galilee could not load without one. Connect, then try again.',
    );
    // Either way it is a warning, and the journeys that test a failed load find its words.
    for (const online of [true, false]) {
      expect(toastKind(unloaded(online))).toBe('warning');
      expect(unloaded(online)).toContain('could not load');
    }
    expect(toastKind(UNTOLD)).toBe('warning');
  });
});
