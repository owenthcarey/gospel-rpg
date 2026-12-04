import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { neighborhoodMap } from '../../src/ui/views/campaign';
import { campaignLayout, decorFootprints } from '../../src/content/campaign/layouts';
import {
  builtObstacles,
  coastCell,
  coastLayer,
  sceneryLayer,
  naturalScenery,
} from '../../src/ui/layout-map';
import { CROSSING_LAND, coastDistance } from '../../src/content/lake/coast';

const fixture = (name: string) =>
  parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;
const frameOf = (region: string) => {
  const { min, max } = campaignLayout(region as never)!.bounds;
  return { min, max, scale: 192 / (max - min) };
};

/**
 * The local maps of the lake's places showed the sheltered cove as all grass, with no water
 * round it, and the open lake as a plain blue square with its islet, its headland and the
 * shore's rocks drawn as the walled brown blocks of buildings.
 */
describe('The local maps of the lake', () => {
  it('draw the water where the water shader puts it, with sand along its edge', () => {
    for (const region of ['reed-landing', 'sheltered-cove']) {
      // The landing's ground, the lake before it, and the sand between.
      expect(coastCell(region, { x: 0, z: 0 })).toBeUndefined();
      expect(coastCell(region, { x: 0, z: -14 })).toBe('water');
      expect(coastCell(region, { x: -15.5, z: -4 })).toBe('water');
      let sand = 0;
      for (let z = -6; z > -12; z -= 0.05) if (coastCell(region, { x: 0, z }) === 'sand') sand++;
      expect(sand).toBeGreaterThan(5);
      expect(coastLayer(region, frameOf(region))).toContain('class="map-water"');
    }
    // Afloat, both banks and the islet are land; the water between them is lake.
    expect(coastCell('galilee-water', { x: 0, z: 0 })).toBe('water');
    expect(coastCell('galilee-water', { x: -5, z: 3 })).toBeUndefined();
    expect(coastCell('galilee-water', { x: -24.5, z: 0 })).toBeUndefined();
    expect(coastCell('galilee-water', { x: 24.5, z: 0 })).toBeUndefined();
    expect(CROSSING_LAND).toHaveLength(3);
    // Other places have no lake.
    expect(coastDistance('roadside-farm', { x: 0, z: 0 })).toBeUndefined();
    expect(coastLayer('roadside-farm', frameOf('roadside-farm'))).toBe('');
  });

  it('draw trees and rocks as themselves, and keep the walled blocks for what is built', () => {
    const lake = campaignLayout('galilee-water')!;
    // The islet's and the headland's footprints are rocks, not buildings.
    expect(builtObstacles(lake.obstacles, lake.decor)).toEqual([]);
    const cove = campaignLayout('sheltered-cove')!;
    const built = builtObstacles([...cove.obstacles, ...decorFootprints(cove.decor)], cove.decor);
    // The fisherman's shelter, the bench and the fire's ring stay; the olive, the shore rock
    // and the headland go to their glyphs.
    expect(built.some((o) => o.x === -6 && o.z === 10)).toBe(true);
    expect(built.some((o) => o.x === -5 && o.z === 7)).toBe(true);
    for (const [x, z] of [
      [-9, 6],
      [9, 9],
      [11, -2],
    ])
      expect(built.some((o) => o.x === x && o.z === z)).toBe(false);
    const glyphs = sceneryLayer(cove.decor, frameOf('sheltered-cove'));
    expect(glyphs.match(/class="map-tree"/g)).toHaveLength(1);
    expect(glyphs.match(/class="map-rock"/g)).toHaveLength(2);
    // And the boat's landing stage runs out into the water.
    expect(glyphs.match(/class="map-pier"/g)).toHaveLength(1);
    expect(coastCell('sheltered-cove', { x: 0, z: -7 - 1 })).not.toBeUndefined();
    expect(naturalScenery('house')).toBe(false);
    expect(naturalScenery('cove_headland')).toBe(true);
  });

  it('show it all on the maps themselves, minimap and local', () => {
    for (const large of [false, true]) {
      const afloat = neighborhoodMap(fixture('v9-afloat'), large)!;
      expect(afloat).toContain('class="map-water"');
      // The lake's ground is its banks and islet with water drawn over, no blue square.
      expect(afloat).toContain('<rect width="192" height="192" fill="#6c8a41"/>');
      expect(afloat).toContain('data-map-scenery="split_rock"');
      const cove = neighborhoodMap(fixture('v9-cove-berthed'), large)!;
      expect(cove).toContain('class="map-water"');
      expect(cove).toContain('data-map-scenery="cove_headland"');
      const farm = neighborhoodMap(fixture('v10-return-visits'), large)!;
      expect(farm).not.toContain('map-water');
      expect(farm.match(/class="map-tree"/g)!.length).toBeGreaterThanOrEqual(8);
    }
  });
});
