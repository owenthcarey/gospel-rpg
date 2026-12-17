/**
 * The storm account's timing in seconds, shared by its staging and its soundscape so the wind is
 * heard to rise and cease with the picture (Mark 4:37–39).
 */
export const STORM_TIMING = {
  /** The squall builds as the crossing moves on into it. */
  squall: 3,
  /** Jesus rises from the stern cushion before he rebukes the wind. */
  rise: 1.2,
  /** At his word the wind ceases and the sea settles. */
  calm: 3,
} as const;
