/**
 * The name an exported journey is saved under, dated by the player's own calendar.
 *
 * The date was read from the universal clock, so a journey exported on the evening of the 18th
 * in Chicago was named for the 19th, and one exported early on the 19th in Sydney for the 18th.
 */
export function exportName(now = new Date()): string {
  const two = (value: number): string => String(value).padStart(2, '0');
  return `the-way-journey-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}
