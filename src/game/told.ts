/**
 * An error whose message was written for the player: it says what happened in the game's own
 * words, and what to do. Only these are shown as they are. Anything else that is thrown (a
 * browser's own error, a broken assumption in the code) is logged for the developer and the
 * player is told plainly that something went wrong.
 */
export class ToldError extends Error {
  override name = 'ToldError';
}

/** What the player is told when something was thrown that was not written for them. */
export const UNTOLD = 'Something went wrong. Please try again.';

export const told = (error: unknown): string =>
  error instanceof ToldError ? error.message : UNTOLD;

/**
 * Why a part of the world could not be fetched. A browser that says it has no connection is
 * believed; one that says it has may still be wrong, so the plain advice covers both.
 */
export function unloaded(online: boolean = globalThis.navigator?.onLine !== false): string {
  return online
    ? 'This part of Galilee could not load. Check your connection, then try again.'
    : 'There is no connection, and this part of Galilee could not load without one. Connect, then try again.';
}
