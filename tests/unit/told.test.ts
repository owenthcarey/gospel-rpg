import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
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
  it('tells every damaged save as a save’s fault, never as something to try again', () => {
    // The lake, the landing and the spring threw their complaints bare, and a save damaged
    // there was answered with "Something went wrong. Please try again."
    const fixture = (name: string) =>
      JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'));
    const damaged = (
      change: (state: Record<string, unknown>) => void,
      from = 'v9-afloat',
    ): string => {
      const save = fixture(from);
      change(save.state);
      return JSON.stringify(save);
    };
    const words = (text: string): string => {
      try {
        importSave(text);
      } catch (error) {
        return told(error);
      }
      return 'imported';
    };
    expect(words(damaged((state) => (state.position = { x: 'far', z: null })))).toBe(
      'This save contains invalid progress or a damaged player position.',
    );
    expect(words(damaged((state) => ((state.lake as { boat: unknown }).boat = null)))).toBe(
      'This save contains inconsistent lake travel or Gospel progress.',
    );
    // An older save's landing is made new on the way in; one from a save that has its own is not.
    expect(
      words(damaged((state) => (state.harbor = { stage: 'sunk' }), 'v11-landing-observed')),
    ).toBe('This save contains inconsistent working-landing progress.');
    expect(words(damaged((state) => (state.galilee = 7)))).toBe(
      'This save contains inconsistent spring or resting-place progress.',
    );
    expect(words(damaged((state) => (state.connection = null), 'v10-saved-route'))).toBe(
      'This save contains inconsistent route, replay or homecoming progress.',
    );
    // Whatever part of whichever journey is damaged, and however, the answer is about the file.
    const untold: string[] = [];
    const attempt = (save: unknown, label: string): void => {
      if (words(JSON.stringify(save)) === UNTOLD) untold.push(label);
    };
    const deep = ['v1-arrival', 'v6-living-capernaum', 'v8-channel-prepared', 'v9-afloat'];
    for (const file of readdirSync('tests/fixtures/saves')) {
      const name = file.replace(/\.json$/, '');
      const state = fixture(name).state as Record<string, unknown>;
      // Every journey with each part missing or emptied; one from each stretch of the way
      // with each part, and each piece of each part, turned into something else as well.
      const junk = deep.includes(name)
        ? [null, {}, [], 'x', -1, [null], undefined]
        : [{}, undefined];
      for (const [key, part] of Object.entries(state)) {
        for (const value of junk) {
          const copy = fixture(name);
          if (value === undefined) delete copy.state[key];
          else copy.state[key] = value;
          attempt(copy, `${name} ${key} ${JSON.stringify(value)}`);
        }
        if (!deep.includes(name) || typeof part !== 'object' || part === null) continue;
        if (Array.isArray(part)) continue;
        for (const inner of Object.keys(part))
          for (const value of [null, {}, 'x', -1, undefined]) {
            const copy = fixture(name);
            if (value === undefined) delete copy.state[key][inner];
            else copy.state[key][inner] = value;
            attempt(copy, `${name} ${key}.${inner} ${JSON.stringify(value)}`);
          }
      }
    }
    expect(untold).toEqual([]);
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
