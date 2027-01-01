/**
 * The key a press stands for, in the game's own terms.
 *
 * Walking and the camera are worked by where a key sits, as in any game: the W A S D cluster
 * and its neighbours Q, E and R answer from the same place on a French, German or Russian
 * keyboard, whatever letter is printed there. A cluster letter printed somewhere else (W on
 * a French keyboard's bottom row) is then no walking key at all.
 *
 * The lettered shortcuts (J, I, M) answer to the letter printed on the key; where the layout
 * prints no Latin letter there (Cyrillic, Greek, Hebrew…), to where the key sits. The digit
 * row answers a neighbor's numbered replies even where it types symbols unshifted, as a
 * French keyboard does.
 *
 * A press that says nothing of where its key sits (an older browser, a scripted event) is
 * taken at its letter.
 */
export interface KeyPress {
  key: string;
  code?: string;
  shiftKey?: boolean;
}

const CLUSTER: Readonly<Record<string, string>> = {
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyQ: 'q',
  KeyE: 'e',
  KeyR: 'r',
};
const CLUSTER_LETTERS = new Set(Object.values(CLUSTER));

/** A key the game works by where it sits. */
export type PlacedKey = 'KeyW' | 'KeyA' | 'KeyS' | 'KeyD' | 'KeyQ' | 'KeyE' | 'KeyR';

/** The part of the browser's keyboard that says what each key prints, where it has one. */
export interface KeyboardLayout {
  getLayoutMap?: () => Promise<{ get(code: string): string | undefined }>;
}

const printed = new Map<string, string>();

/**
 * What is printed on a key the game works by place, for the hints that name it: the letter
 * the browser reports for this keyboard, else the English one.
 */
export function keyCap(code: PlacedKey): string {
  return printed.get(code) ?? CLUSTER[code]!.toUpperCase();
}

/**
 * Asks the browser what this keyboard prints on the placed keys, so a French keyboard's hints
 * read Z Q S D. Says whether any hint now reads differently. A browser that will not say
 * leaves the English letters, which are right for most keyboards.
 */
export async function learnKeyCaps(keyboard: KeyboardLayout | undefined): Promise<boolean> {
  try {
    const layout = await keyboard?.getLayoutMap?.();
    if (!layout) return false;
    let changed = false;
    for (const code of Object.keys(CLUSTER) as PlacedKey[]) {
      const cap = layout.get(code);
      // One letter or mark fits a key cap; anything longer (a dead key's name) does not.
      if (!cap || [...cap].length !== 1) continue;
      const upper = cap.toUpperCase();
      if (upper !== keyCap(code)) changed = true;
      printed.set(code, upper);
    }
    return changed;
  } catch {
    return false;
  }
}

export function gameKey(press: KeyPress): string {
  const key = press.key.toLowerCase();
  const code = press.code ?? '';
  if (!code || code === 'Unidentified') return key;
  const placed = CLUSTER[code];
  if (placed) return placed;
  if (CLUSTER_LETTERS.has(key)) return '';
  const letter = /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase();
  if (letter && /^\p{L}$/u.test(key) && !/^[a-z]$/.test(key)) return letter;
  const digit = /^Digit([0-9])$/.exec(code)?.[1];
  if (digit && !press.shiftKey && !/^[0-9]$/.test(key)) return digit;
  return key;
}
