import { expect, it } from 'vitest';
import { gameKey, keyCap, learnKeyCaps } from '../../src/game/keys';

const press = (key: string, code?: string, shiftKey = false) => gameKey({ key, code, shiftKey });

it('an English keyboard answers as it always did', () => {
  for (const letter of ['w', 'a', 's', 'd', 'q', 'e', 'r', 'j', 'i', 'm'])
    expect(press(letter, `Key${letter.toUpperCase()}`)).toBe(letter);
  // Caps Lock or Shift held changes nothing.
  expect(press('W', 'KeyW', true)).toBe('w');
  expect(press('J', 'KeyJ')).toBe('j');
  expect(press('ArrowUp', 'ArrowUp')).toBe('arrowup');
  expect(press('Escape', 'Escape')).toBe('escape');
  expect(press(' ', 'Space')).toBe(' ');
  expect(press('3', 'Digit3')).toBe('3');
  expect(press('3', 'Numpad3')).toBe('3');
  expect(press('?', 'Slash', true)).toBe('?');
  expect(press('F3', 'F3')).toBe('f3');
});

it('walking keeps to the same four keys on a French keyboard', () => {
  // The cluster under the left hand is printed Z Q S D, with A where Q is.
  expect(press('z', 'KeyW')).toBe('w');
  expect(press('q', 'KeyA')).toBe('a');
  expect(press('s', 'KeyS')).toBe('s');
  expect(press('d', 'KeyD')).toBe('d');
  expect(press('a', 'KeyQ')).toBe('q');
  // W sits on the bottom row there, and is no walking key.
  expect(press('w', 'KeyZ')).toBe('');
  // The lettered shortcuts follow their letters: M is beside L.
  expect(press('m', 'Semicolon')).toBe('m');
  expect(press(',', 'KeyM')).toBe(',');
  expect(press('j', 'KeyJ')).toBe('j');
});

it('the digit row answers numbered replies where it types symbols unshifted', () => {
  expect(press('&', 'Digit1')).toBe('1');
  expect(press('é', 'Digit2')).toBe('2');
  expect(press('1', 'Digit1', true)).toBe('1');
  // A shifted symbol is itself: Shift+6 is the question mark on a Canadian keyboard.
  expect(press('?', 'Digit6', true)).toBe('?');
  expect(press('!', 'Digit1', true)).toBe('!');
});

it('a keyboard with no Latin letters answers by where its keys sit', () => {
  // Russian: Ц Ф Ы В under the left hand, О where J is.
  expect(press('ц', 'KeyW')).toBe('w');
  expect(press('ф', 'KeyA')).toBe('a');
  expect(press('у', 'KeyE')).toBe('e');
  expect(press('о', 'KeyJ')).toBe('j');
  expect(press('ш', 'KeyI')).toBe('i');
  expect(press('ь', 'KeyM')).toBe('m');
  // Greek.
  expect(press('ς', 'KeyW')).toBe('w');
  expect(press('ξ', 'KeyJ')).toBe('j');
});

it('a keyboard laid out differently walks from the same place', () => {
  // Dvorak prints , A O E on the cluster, and W beside the right hand.
  expect(press(',', 'KeyW')).toBe('w');
  expect(press('o', 'KeyS')).toBe('s');
  expect(press('e', 'KeyD')).toBe('d');
  expect(press('.', 'KeyE')).toBe('e');
  expect(press('w', 'Comma')).toBe('');
  expect(press('j', 'KeyC')).toBe('j');
});

it('a press that does not say where its key sits is taken at its letter', () => {
  expect(press('w')).toBe('w');
  expect(press('E', '')).toBe('e');
  expect(press('j', 'Unidentified')).toBe('j');
  expect(press('1')).toBe('1');
});

it('the hints name the walking keys as the keyboard prints them, where the browser says', async () => {
  expect((['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR'] as const).map(keyCap)).toEqual([
    'W',
    'A',
    'S',
    'D',
    'Q',
    'E',
    'R',
  ]);
  // A browser that will not say, or that fails, leaves the English letters.
  expect(await learnKeyCaps(undefined)).toBe(false);
  expect(await learnKeyCaps({})).toBe(false);
  expect(await learnKeyCaps({ getLayoutMap: () => Promise.reject(new Error('denied')) })).toBe(
    false,
  );
  // An English keyboard changes nothing.
  const english = new Map(Object.entries({ KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' }));
  expect(await learnKeyCaps({ getLayoutMap: () => Promise.resolve(english) })).toBe(false);
  expect(keyCap('KeyW')).toBe('W');
  // A French one prints Z Q S D there, with A where Q is; a dead key's name is no key cap.
  const french = new Map(
    Object.entries({
      KeyW: 'z',
      KeyA: 'q',
      KeyS: 's',
      KeyD: 'd',
      KeyQ: 'a',
      KeyE: 'e',
      KeyR: 'Dead',
    }),
  );
  expect(await learnKeyCaps({ getLayoutMap: () => Promise.resolve(french) })).toBe(true);
  expect((['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR'] as const).map(keyCap)).toEqual([
    'Z',
    'Q',
    'S',
    'D',
    'A',
    'E',
    'R',
  ]);
});
