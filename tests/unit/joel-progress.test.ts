import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { lakeContext } from '../../src/ui/views/lake';
import type { GameState } from '../../src/game/types';

const base = parseSave(
  JSON.parse(readFileSync('tests/fixtures/saves/v9-ready-to-cross.json', 'utf8')),
).state;
function joel(trail: Partial<GameState['lake']['trail']>) {
  const s = structuredClone(base);
  s.lake.trail = { ...s.lake.trail, ...trail };
  return lakeContext('joel', s)?.body ?? '';
}

describe('Joel follows the crossing instead of asking again', () => {
  it('invites before the story starts', () => {
    expect(joel({ stage: 'not-started', evidence: [] })).toContain('Would you look for it?');
  });
  it('knows when the cove has already been reached another way', () => {
    // After Peace, be still the traveler has berthed in the cove; Joel no longer asks them to
    // look for a place they have been, only whether his landmarks still lead there.
    const s = structuredClone(base);
    s.lake.visited['sheltered-cove'] = { x: 0, z: -6 };
    const body = lakeContext('joel', s)?.body ?? '';
    expect(body).toContain('already been across to the cove');
    expect(body).not.toContain('Would you look for it?');
  });
  it('names what has been seen while exploring', () => {
    expect(joel({ stage: 'exploring', evidence: [] })).toContain(
      'Study the reed bank and the split rock',
    );
    expect(joel({ stage: 'exploring', evidence: ['split-rock'] })).toContain(
      'You have seen the split rock.',
    );
    expect(joel({ stage: 'exploring', evidence: ['reeds', 'split-rock'] })).toContain(
      'You have seen them both now. Which landing was it?',
    );
    expect(joel({ stage: 'exploring', evidence: [] })).not.toContain('Would you look for it?');
  });
  it('sends you across once the landing is chosen', () => {
    expect(joel({ stage: 'interpreted', evidence: ['reeds', 'split-rock'] })).toContain(
      'Behind the headland, then.',
    );
  });
});

describe('the cove shore before and after Joel’s story', () => {
  it('names Joel’s memory only once you have told him which landing it was', () => {
    const shore = (stage: GameState['lake']['trail']['stage']) => {
      const s = structuredClone(base);
      s.region = 'sheltered-cove';
      s.lake.trail = { ...s.lake.trail, stage };
      return lakeContext('cove-shore', s)?.body ?? '';
    };
    expect(shore('not-started')).toContain('visible through its entrance.');
    expect(shore('not-started')).not.toContain('Joel remembered');
    // While he still asks which landing it was, standing at it does not give the answer away.
    expect(shore('exploring')).not.toContain('Joel remembered');
    for (const stage of ['interpreted', 'arrived', 'complete'] as const)
      expect(shore(stage), stage).toContain('This is the sheltered landing Joel remembered.');
  });
});
