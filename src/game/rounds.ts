/** The share of an errand spent turning, before setting off and again at the far end. */
const TURNS = 0.14;
/** The share of each way in which someone comes to their pace, and again in which they ease off. */
const EASES = 0.2;

/**
 * How far along a way someone is who sets off from a standstill and comes to a stop, 0–1, `t`
 * running from 0 to 1 over it, and `eases` the share of that he does each in.
 */
export function stroll(t: number, eases = EASES): number {
  const full = 1 / (1 - eases);
  if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
  if (t < eases) return (full * t * t) / (2 * eases);
  if (t > 1 - eases) return 1 - (full * (1 - t) ** 2) / (2 * eases);
  return full * (t - eases / 2);
}

/**
 * A walk there and back on foot, `t` running from 0 to 1 over it: turning to the way he will go,
 * setting off, stopping at the far end to turn about, and coming home. `far` is how far out he is.
 */
export function thereAndBack(t: number): { far: number; homeward: boolean; walking: boolean } {
  const leg = (1 - 2 * TURNS) / 2;
  if (t < TURNS) return { far: 0, homeward: false, walking: false };
  if (t < TURNS + leg) return { far: stroll((t - TURNS) / leg), homeward: false, walking: true };
  if (t < 2 * TURNS + leg) return { far: 1, homeward: true, walking: false };
  const home = Math.min((t - 2 * TURNS - leg) / leg, 1);
  return { far: 1 - stroll(home), homeward: true, walking: home < 1 };
}
