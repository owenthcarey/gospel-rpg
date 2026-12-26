/** Letters from which a part is a phrase of its own, too long for a narrow line. */
const LONG_PART = 23;
/**
 * A line of parts joined by " · " (a place, a role, a time) is kept part by part: when it wraps,
 * each part moves to the next line whole, its separator staying at the end of the part before,
 * rather than the last word of a phrase falling to a line of its own. A long part, a phrase in
 * itself, runs on from the part before and wraps as words do: kept whole it left "Inspect ·"
 * alone above it. Its separator still never starts a line. The line is HTML already escaped.
 */
export function wholeParts(html: string): string {
  const parts = html.split(' · ');
  if (parts.length < 2) return html;
  return parts
    .map((part, i) => {
      const text = `${part}${i < parts.length - 1 ? '&nbsp;·' : ''}`;
      const long = part.replace(/<[^>]*>/g, '').length >= LONG_PART;
      return long ? text : `<span class="whole-part">${text}</span>`;
    })
    .join(' ');
}
