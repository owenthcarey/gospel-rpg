/** A book, chapter and verse, with an optional range: "Mark 4:35–41", "Luke 5:1–11". */
const REFERENCE = /\b(?:[1-3] )?[A-Z][a-z]+ \d+:\d+(?:[–-]\d+(?::\d+)?)?/g;

/**
 * Wraps each scripture reference in already-escaped text so a line never breaks inside it,
 * leaving "41." alone after "Mark 4:35–". The text itself is unchanged.
 */
export const keepReferences = (html: string): string =>
  html.replace(REFERENCE, (reference) => `<span class="scripture-ref">${reference}</span>`);
