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
  reachRect,
  MAP_REACH,
} from '../../src/ui/layout-map';
import { buildings } from '../../src/content/region';
import { capernaumMapScenery } from '../../src/ui/map-scenery';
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
    // Only the olive by the shelter: the trees on the rise beyond the walkable ground frame
    // the view and stay off the map.
    expect(cove.decor.filter((d) => d.z > 18).length).toBeGreaterThan(0);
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
      expect(afloat).toContain(reachRect('#6c8a41'));
      expect(afloat).toContain('data-map-scenery="split_rock"');
      const cove = neighborhoodMap(fixture('v9-cove-berthed'), large)!;
      expect(cove).toContain('class="map-water"');
      expect(cove).toContain('data-map-scenery="cove_headland"');
      const farm = neighborhoodMap(fixture('v10-return-visits'), large)!;
      expect(farm).not.toContain('map-water');
      expect(farm.match(/class="map-tree"/g)!.length).toBeGreaterThanOrEqual(8);
    }
  });

  /**
   * The radar centres on the traveler, so near a layout's edge it showed the map's square
   * ending in a straight seam, flat olive backing beyond it, and the cove's lake cut off.
   */
  it('reach past the layout as far as the radar can see, the lake with it', () => {
    const reach = 192 * MAP_REACH;
    expect(reach).toBe(96);
    expect(reachRect('#6c8a41')).toBe(
      '<rect x="-96" y="-96" width="384" height="384" fill="#6c8a41"/>',
    );
    for (const name of ['v9-cove-berthed', 'v10-return-visits'])
      expect(neighborhoodMap(fixture(name), false)).toContain(reachRect('#6c8a41'));
    // The cove's water runs on south of its layout, to the radar's rim.
    const cove = coastLayer('sheltered-cove', frameOf('sheltered-cove'));
    const water = cove.match(/class="map-water" d="([^"]*)"/)![1]!;
    const rows = [...water.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1]!, +m[2]!]);
    expect(Math.max(...rows.map(([, y]) => y!))).toBeGreaterThan(192 + reach - 4);
    expect(Math.min(...rows.map(([x]) => x!))).toBeLessThan(-reach + 4);
    // Drawn once for each place, not on every refresh of the radar.
    expect(coastLayer('sheltered-cove', frameOf('sheltered-cove'))).toBe(cove);
    // Indoors, the floor ends at the walls' outer faces and nothing lies beyond.
    for (const region of ['bakehouse', 'gathering-house']) {
      const room = neighborhoodMap(
        { ...fixture('v6-interrupted-repair'), region } as never,
        false,
      )!;
      expect(room).toContain(reachRect('#000000'));
      const floor = room.match(/class="map-room" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/)!;
      // 12 m of room and its walls' half thickness each side, on a 16 m map.
      expect(+floor[1]!).toBeCloseTo((8 - 6.15) * 12, 5);
      expect(+floor[3]!).toBeCloseTo(12.3 * 12, 5);
    }
  });
});

/**
 * On Capernaum's map each lane's dark edge crossed the lane it joined, with a sliver of grass
 * where two met at an angle; other places' ways had square ends and no edge. A road out of a
 * place stopped short of the map's rim, though the ground carries it on.
 */
describe('The ways on the local maps', () => {
  const bands = (svg: string) => {
    const layer = svg.match(/<g class="map-ways"[^>]*>.*?<\/g><\/g>/)![0];
    expect(layer).toContain('stroke-linecap="round"');
    return [...layer.matchAll(/<g stroke="([^"]+)">(.*?)<\/g>/g)].map(([, color, ways]) => ({
      color,
      ways: [...ways!.matchAll(/M(\S+),(\S+)L(\S+),(\S+)" stroke-width="([\d.]+)"/g)].map((m) =>
        m.slice(1).map(Number),
      ),
    }));
  };
  it('are drawn with every edge beneath every tread, as the ground paints them', () => {
    for (const svg of [
      `<svg>${capernaumMapScenery()}</svg>`,
      neighborhoodMap(fixture('v7-road-complete'), true)!,
      neighborhoodMap(fixture('v10-return-visits'), true)!,
    ]) {
      const [edge, tread, ...more] = bands(svg);
      expect(more).toEqual([]);
      expect(edge!.color).not.toBe(tread!.color);
      expect(edge!.ways.length).toBeGreaterThan(3);
      expect(edge!.ways.map((way) => way.slice(0, 4))).toEqual(
        tread!.ways.map((way) => way.slice(0, 4)),
      );
      edge!.ways.forEach((way, i) => expect(way[4]).toBeGreaterThan(tread!.ways[i]![4]!));
    }
  });
  it('run on past the map where a road leaves the place', () => {
    const beyond = (svg: string) => {
      const ends = bands(svg)[1]!.ways.flatMap(([ax, ay, bx, by]) => [
        [ax!, ay!],
        [bx!, by!],
      ]);
      return {
        north: ends.some(([, y]) => y! < -90),
        south: ends.some(([, y]) => y! > 282),
      };
    };
    expect(beyond(capernaumMapScenery())).toEqual({ north: true, south: true });
    expect(beyond(neighborhoodMap(fixture('v7-road-complete'), true)!).south).toBe(true);
    expect(beyond(neighborhoodMap(fixture('v7-companion-waiting'), true)!)).toEqual({
      north: true,
      south: true,
    });
  });
});

/** A house set askew stood on the square it closes to walkers, whose corners showed dark behind it. */
describe('The village’s houses on its maps', () => {
  it('are drawn turned as they stand, with nothing square behind them', () => {
    const scenery = capernaumMapScenery();
    const houses = [...scenery.matchAll(/<g class="map-house"[^>]*>(.*?)<\/g><\/g>/g)];
    expect(houses).toHaveLength(buildings.length);
    houses.forEach(([, drawn], i) => {
      const turn = ((buildings[i]!.rotation ?? 0) * 180) / Math.PI;
      expect(drawn!.startsWith(`<g transform="rotate(${turn})">`), drawn).toBe(true);
      expect(drawn!.match(/<rect/g)).toHaveLength(1);
    });
  });
});
