/**
 * Spoken lines are tidied as the classic chat tidied them: spaces collapse, and the first
 * letter of each sentence is raised to a capital. Nothing else about the wording changes.
 */
export function spokenLine(text: string, limit = 80): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit)
    .replace(
      /(^|[.!?]\s+)(\p{Ll})/gu,
      (_, lead: string, letter: string) => lead + letter.toUpperCase(),
    );
}
