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
/** How fast that is just then, 1 being the whole way in the whole time at one pace. */
export function strollPace(t: number, eases = EASES): number {
  return Math.max(Math.min(t / eases, (1 - t) / eases, 1), 0) / (1 - eases);
}
/**
 * How far someone has come, how fast he goes, and in how many seconds he will be there, `since`
 * seconds into a way of `far` meters at `pace` meters a second. He comes to that over `eases`
 * seconds, from standing or from as fast as he was already going, and slows to a stand over as
 * long again at the end.
 */
export function onTheWay(
  since: number,
  far: number,
  pace: number,
  eases: number,
  already = 0,
): { covered: number; pace: number; left: number } {
  const gains = pace / eases,
    risen = (pace - already) / gains,
    reached = ((already + pace) / 2) * risen,
    steady = risen + (far - reached - (pace * eases) / 2) / pace,
    left = steady + eases - since;
  if (since <= 0) return { covered: 0, pace: already, left };
  if (left <= 0) return { covered: far, pace: 0, left: 0 };
  if (since < risen)
    return {
      covered: already * since + (gains * since ** 2) / 2,
      pace: already + gains * since,
      left,
    };
  if (since > steady) return { covered: far - (gains * left ** 2) / 2, pace: gains * left, left };
  return { covered: reached + pace * (since - risen), pace, left };
}

/**
 * How far through the last of a movement something is, 0–1, `t` running from 0 to 1 over it. It
 * comes to rest at the end, and begins as fast as it was going: `already` times that whole way in
 * that whole time, and no faster than leaves it short of going past.
 */
export function settles(t: number, already = 0): number {
  const s = Math.min(Math.max(t, 0), 1);
  return s * s * (3 - 2 * s) + Math.min(already, 3) * s * (1 - s) ** 2;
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

/** Seconds in which someone who stopped on his round comes to his pace again. */
const TAKES_UP = 0.4;
/**
 * Someone stopped on a round that a clock keeps: `waited` is how far behind that clock he is, and
 * `resumes` what is left of taking the round up again.
 */
export interface Stopped {
  waited: number;
  resumes: number;
}
export const stopped = (who: Stopped): void => {
  who.resumes = TAKES_UP;
};
/**
 * Takes a round up again after a stop, and says whether he is only turning to it yet. Greeted
 * from behind he went on at his whole pace from the first frame, backward until he had come round.
 */
export function takesUp(who: Stopped, dt: number, faces: boolean): boolean {
  if (who.resumes <= 0) return false;
  const turning = !faces && who.resumes === TAKES_UP;
  who.waited += turning ? dt : dt * (who.resumes / TAKES_UP);
  if (!turning) who.resumes = Math.max(0, who.resumes - dt);
  return turning;
}

/**
 * Seconds a companion who has stood takes to turn to his way before he goes on, enough for turning
 * right about. It is the same whichever way he stood, so an escort goes as far with motion paused.
 */
export const TURNS_TO_GO = 0.5;
