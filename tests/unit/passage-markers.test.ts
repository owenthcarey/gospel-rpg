import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { passageMarkers, passageObstacles } from '../../src/content/connection/presentation';
import { gateways } from '../../src/content/campaign/places';
import { parseSave } from '../../src/persistence/schema';
import type { GameState } from '../../src/game/types';

const fixture = (name: string): GameState =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;
const lanes = fixture('v6-living-capernaum');

describe('Signposts at the passages', () => {
  it('stand by the ways out along the road, and not at a house door', () => {
    expect(lanes.region).toBe('capernaum-lanes');
    const ids = passageMarkers(lanes).map((p) => p.id);
    expect(ids).toContain('to-shore');
    // The two doors off the lanes are marked by their doorways, awnings and thresholds.
    expect(ids).not.toContain('to-house');
    expect(ids).not.toContain('to-bakehouse');
    expect(passageMarkers(fixture('v9-across-the-lake-complete')).map((p) => p.id)).toContain(
      'to-lanes',
    );
  });

  it('are none inside a room, where one stood in the doorway’s jamb', () => {
    for (const room of ['gathering-house', 'bakehouse'] as const) {
      expect(gateways.some((g) => g.from === room)).toBe(true);
      const inside = { ...lanes, region: room } as GameState;
      expect(passageMarkers(inside), room).toEqual([]);
      expect(passageObstacles(inside), room).toEqual([]);
    }
  });
});
