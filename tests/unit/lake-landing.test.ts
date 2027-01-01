import { describe, expect, it } from 'vitest';
import { lakeCompositions } from '../../src/content/episode/composition';
import { modelVertices } from '../helpers/glb';

/** The Gospel lake's sand bank runs along x = −12 and dips beneath the water by x = −10.6. */
const DRY = -12,
  SHALLOWS = -10.6;
/** The lake stage widens each hull by 1.35 across its beam. */
const BEAM = 1.35;

/**
 * Luke 5:11 reads "When they had brought their boats to land". The account's last scene left
 * both hulls riding five metres out from the sand, as they had through the calling.
 */
describe('Into the deep at its close', () => {
  it('brings both boats in to the waterline, gunwales over the sand and hulls still afloat', () => {
    const half = Math.max(...modelVertices('boat').map((p) => Math.abs(p.x))) * BEAM;
    const { boat, partner } = lakeCompositions.return;
    for (const [x] of [boat, partner]) {
      // The land-side gunwale overhangs the sloping bank, short of the dry sand.
      expect(x - half).toBeLessThan(SHALLOWS);
      expect(x - half).toBeGreaterThan(DRY);
    }
    // Laid end to end along the shore, not one hull through the other.
    const length = Math.max(...modelVertices('boat').map((p) => Math.abs(p.z))) * 1.25;
    expect(Math.abs(partner[1] - boat[1])).toBeGreaterThan(length * 2);
  });
});
