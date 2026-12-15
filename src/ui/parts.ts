/**
 * A line of parts joined by " · " (a place, a role, a time) is kept part by part: when it wraps,
 * each part moves to the next line whole, its separator staying at the end of the part before,
 * rather than the last word of a phrase falling to a line of its own. A part longer than the
 * line still wraps within itself. The line is HTML already escaped.
 */
export function wholeParts(html: string): string {
  const parts = html.split(' · ');
  if (parts.length < 2) return html;
  return parts
    .map((part, i) => `<span class="whole-part">${part}${i < parts.length - 1 ? ' ·' : ''}</span>`)
    .join(' ');
}
