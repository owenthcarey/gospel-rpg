/** How far through the Rise clip a person who lay is on their feet; the rest of it they stand. */
const UP = 2 / 3;
/** How far through getting up someone sits upright where they lay, before standing. */
export const SAT_UP = 0.42;

/** The moment of the Rise clip that is `share` of the way from lying to standing. */
export const risePhase = (share: number) => share * UP;

/**
 * How far someone getting up has drawn their feet in under them, by the curve on which the clip
 * brings the hips forward over the feet. Moved back by as much, they stand where they sat.
 */
export function drawnIn(share: number): number {
  const t = Math.min(Math.max((share - SAT_UP) / (1 - SAT_UP) / 0.72, 0), 1);
  return t * t * (3 - 2 * t);
}
