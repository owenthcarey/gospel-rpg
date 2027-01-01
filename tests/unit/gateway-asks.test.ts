import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gatewayAsks } from '../../src/game/connection/routes';
import { completedEpisode, district } from '../helpers/campaign';
import { roadStart } from '../helpers/road';
import { completedJourney } from '../helpers/connection';

/**
 * In the classic games a door or a road out of a place is simply walked through. Only the ways
 * with something to say or offer stop on their panel before the traveler goes on.
 */
describe('Which gateways ask before they are passed', () => {
  it('walks straight through ordinary doors and roads', () => {
    const s = district();
    for (const id of ['to-house', 'house-exit', 'to-bakehouse', 'bakehouse-exit', 'to-shore'])
      expect(gatewayAsks(s, id), id).toBe(false);
    for (const id of ['to-road', 'to-farm', 'farm-exit', 'to-nain', 'nain-exit', 'road-to-lanes'])
      expect(gatewayAsks(roadStart(), id), id).toBe(false);
    expect(gatewayAsks(district(), 'to-lanes')).toBe(false);
  });

  it('asks before the first walk up into the lanes, which opens a new chapter', () => {
    expect(gatewayAsks(completedEpisode(), 'to-lanes')).toBe(true);
  });

  it('asks before boarding or leaving a boat', () => {
    const s = completedJourney();
    for (const id of ['board-capernaum', 'dock-capernaum', 'board-sheltered-cove'])
      expect(gatewayAsks(s, id), id).toBe(true);
  });

  it('asks while walking with Neri, whose place on the walk the panel tells', () => {
    const s = roadStart();
    s.road.company.stage = 'walking';
    expect(gatewayAsks(s, 'to-farm')).toBe(true);
  });

  it('is what the game follows when a gateway is reached', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/if \(gatewayAsks\(current, id\)\) return false;/);
    expect(main).toMatch(/if \(walksThrough\(id\)\) await handleAction\('journey', id\);/);
  });
});
