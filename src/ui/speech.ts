/**
 * Spoken lines are tidied as the classic chat tidied them: spaces collapse, and the first
 * letter of each sentence is raised to a capital. Nothing else about the wording changes.
 */
export function spokenLine(text: string, limit = 80): string {
  return (
    text
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, limit)
      // A picture character is two units long; the limit must not leave half of one.
      .replace(/[\ud800-\udbff]$/, '')
      .replace(
        /(^|[.!?]\s+)(\p{Ll})/gu,
        (_, lead: string, letter: string) => lead + letter.toUpperCase(),
      )
  );
}

/** Colours a spoken line may take: plain, or flashing and glowing through a few. */
export const SPEECH_COLOURS = [
  'yellow',
  'red',
  'green',
  'cyan',
  'purple',
  'white',
  'flash1',
  'flash2',
  'flash3',
  'glow1',
  'glow2',
  'glow3',
] as const;
/** Ways a spoken line may move overhead. */
export const SPEECH_MOTIONS = ['wave', 'wave2', 'shake', 'scroll', 'slide'] as const;
export type SpeechColour = (typeof SPEECH_COLOURS)[number];
export type SpeechMotion = (typeof SPEECH_MOTIONS)[number];
export interface Speech {
  line: string;
  colour: SpeechColour;
  motion?: SpeechMotion;
}

/**
 * A line said aloud, read as the classic chat read it. A colour and then a motion may lead it,
 * each ending in a colon, as in `red:wave:hello`. They change only how the line looks overhead,
 * and the words are what reach the chatbox. A prefix with nothing after it is said as typed.
 */
export function spokenEffect(text: string): Speech {
  let rest = text.trimStart();
  const take = <T extends string>(names: readonly T[]): T | undefined => {
    const match = /^([a-z0-9]+):/i.exec(rest);
    const name = match?.[1]!.toLowerCase() as T | undefined;
    if (!name || !names.includes(name)) return;
    rest = rest.slice(match![0].length);
    return name;
  };
  const colour: SpeechColour = take(SPEECH_COLOURS) ?? 'yellow';
  const motion: SpeechMotion | undefined = take(SPEECH_MOTIONS);
  const line = spokenLine(rest);
  return line ? { line, colour, motion } : { line: spokenLine(text), colour: 'yellow' };
}

/**
 * A neighbor's words as their own conversation shows them. The window already names who is
 * speaking, so a line that is all speech needs no quotation marks; they are kept where the
 * telling shares the line, as in “Here we are,” Amos says.
 */
export function ownWords(text: string): string {
  const line = text.trim();
  return /^(?:“[^“”]*”\s*)+$/.test(line) ? line.replace(/[“”]/g, '') : line;
}
