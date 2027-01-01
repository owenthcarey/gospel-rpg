import { describe, expect, it } from 'vitest';
import { FRESH_RUN, RUN_SPEED, runNotice, tickRun, toggleRun } from '../../src/game/run';

describe('running', () => {
  it('starts walking with a full store and toggles on and off', () => {
    expect(FRESH_RUN).toEqual({ on: false, energy: 100 });
    const on = toggleRun(FRESH_RUN);
    expect(on.on).toBe(true);
    expect(toggleRun(on).on).toBe(false);
    expect(RUN_SPEED).toBeGreaterThan(1);
  });

  it('spends energy only on distance actually run and stops when empty', () => {
    let s = toggleRun(FRESH_RUN);
    s = tickRun(s, 1, 0);
    expect(s.energy).toBe(100);
    s = tickRun(s, 1, 10);
    expect(s.energy).toBeCloseTo(94);
    s = tickRun(s, 1, 1_000);
    expect(s).toEqual({ on: false, energy: 0 });
    expect(toggleRun(s).on).toBe(false);
  });

  it('recovers while walking or standing, up to full', () => {
    let s = { on: false, energy: 10 };
    s = tickRun(s, 10, 0);
    expect(s.energy).toBeCloseTo(19);
    s = tickRun(s, 1_000, 0);
    expect(s.energy).toBe(100);
    expect(tickRun(s, -5, 0).energy).toBe(100);
  });
  it('says why a press of the orb changes nothing to be seen', () => {
    const off = FRESH_RUN;
    const on = toggleRun(off);
    // Ashore and rested, running and stopping both show for themselves.
    expect(runNotice(off, on)).toBeUndefined();
    expect(runNotice(on, toggleRun(on))).toBeUndefined();
    // An empty store will not turn the orb at all.
    const spent = { on: false, energy: 0.4 };
    expect(toggleRun(spent).on).toBe(false);
    expect(runNotice(spent, toggleRun(spent))).toBe('You are too tired to run just yet.');
    // Afloat or in company the orb turns, and the pace stays another's.
    expect(runNotice(off, on, 'boat')).toMatch(/boat keeps its own pace/);
    expect(runNotice(off, on, 'company')).toMatch(/companion’s pace/);
    // Turning it off again there needs no telling.
    expect(runNotice(on, toggleRun(on), 'boat')).toBeUndefined();
    expect(runNotice(on, toggleRun(on), 'company')).toBeUndefined();
  });
});
