import { afterEach, describe, expect, it } from 'vitest';
import { exportName } from '../../src/persistence/export-name';

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe('the name of an exported journey', () => {
  it('is dated by the player’s own calendar, west of Greenwich and east of it', () => {
    // Half past nine in the evening of the 18th in Chicago is already the 19th in Greenwich.
    process.env.TZ = 'America/Chicago';
    expect(exportName(new Date('2026-12-19T03:30:00Z'))).toBe('the-way-journey-2026-12-18.json');
    // Half past eight in the morning of the 19th in Sydney is still the 18th in Greenwich.
    process.env.TZ = 'Australia/Sydney';
    expect(exportName(new Date('2026-12-18T21:30:00Z'))).toBe('the-way-journey-2026-12-19.json');
  });
  it('writes a single-figure month and day with two figures', () => {
    expect(exportName(new Date(2027, 2, 5, 12))).toBe('the-way-journey-2027-03-05.json');
  });
});
