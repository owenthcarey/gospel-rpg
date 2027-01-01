import type { Obstacle } from '../../src/game/pathfinding';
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
    // Afloat, both banks, the islet and the headland are land; the water between them is lake.
    expect(coastCell('galilee-water', { x: 0, z: 0 })).toBe('water');
    expect(coastCell('galilee-water', { x: -5, z: 3 })).toBeUndefined();
    expect(coastCell('galilee-water', { x: -24.5, z: 0 })).toBeUndefined();
    expect(coastCell('galilee-water', { x: 24.5, z: 0 })).toBeUndefined();
    expect(coastCell('galilee-water', { x: 11, z: 7 })).toBe('sand');
    expect(CROSSING_LAND).toHaveLength(4);
    // Other places have no lake.
    expect(coastDistance('roadside-farm', { x: 0, z: 0 })).toBeUndefined();
    expect(coastLayer('roadside-farm', frameOf('roadside-farm'))).toBe('');
  });

  /** The shore went in little stairs, a square of map at a time, under a turning radar. */
  it('draw the shore as the line the water follows', () => {
    for (const region of ['reed-landing', 'sheltered-cove', 'galilee-water']) {
      const frame = frameOf(region);
      const d = coastLayer(region, frame).match(/class="map-water" d="([^"]*)"/)![1]!;
      let aslant = 0;
      for (const piece of d.match(/M[^z]*/g)!) {
        if (piece.includes('H')) continue;
        const points = piece.slice(1).split('L');
        points.forEach((point, i) => {
          const [x, y] = point.split(' ').map(Number) as [number, number];
          const [u, v] = points[(i + 1) % points.length]!.split(' ').map(Number) as [
            number,
            number,
          ];
          if (Math.abs(x - u) < 0.02 || Math.abs(y - v) < 0.02) return;
          aslant++;
          const at = { x: frame.min + x / frame.scale, z: frame.max - y / frame.scale };
          expect(Math.abs(coastDistance(region, at)!), `${region} ${at.x},${at.z}`).toBeLessThan(
            0.08,
          );
        });
      }
      expect(aslant, region).toBeGreaterThan(60);
    }
  });

  /** It fills the view to the east, and the radar showed grass there. */
  it('show the lake beside the Galilean road and its beach', () => {
    expect(coastCell('galilean-road', { x: 24, z: -8 })).toBe('water');
    expect(coastCell('galilean-road', { x: 24, z: 6 })).toBeUndefined();
    expect(coastCell('galilean-road', { x: 0, z: -8 })).toBeUndefined();
    const road = campaignLayout('galilean-road')!;
    // Nobody walks on it, and no tree stands in it.
    for (let x = road.bounds.min; x <= road.bounds.max; x++)
      for (let z = road.bounds.min; z <= road.bounds.max; z++)
        expect(coastCell('galilean-road', { x, z }), `${x},${z}`).toBeUndefined();
    for (const tree of road.decor.filter((d) => naturalScenery(d.asset)))
      expect(coastCell('galilean-road', tree), `${tree.x},${tree.z}`).toBeUndefined();
    const map = neighborhoodMap(fixture('v8-channel-prepared'), false)!;
    expect(map).toContain('class="map-water"');
    // A beach lies along it, as on the lake's other shores.
    expect(map).toContain('map-sand');
    expect(coastCell('galilean-road', { x: 17.5, z: -12 })).toBe('sand');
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
    // The olive by the shelter, and the trees on the rise beyond the walkable ground, which
    // the radar can see from its edge.
    expect(cove.decor.filter((d) => d.z > 18)).toHaveLength(5);
    expect(glyphs.match(/class="map-tree"/g)).toHaveLength(6);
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

/**
 * Everything past the walkable ground was left off the maps, though the radar shows it from the
 * edge: roads ran out to nothing, and Nain's wall stopped in the open.
 */
describe('Houses and walls past the walkable ground', () => {
  /**
   * The road's fold was drawn from the ground its walls close, with gaps at its corners and a
   * seam in its north side, though the stones meet.
   */
  it('join the sheepfold’s walls at their corners, as the stones do', () => {
    const road = campaignLayout('galilean-road')!;
    const fold = builtObstacles(
      [...road.obstacles, ...decorFootprints(road.decor)],
      road.decor,
    ).filter((o) => o.x < -6 && o.z < -8 && Math.min(o.width, o.depth) < 0.6);
    const [west, east] = [-13, -7].map((x) => fold.find((o) => Math.abs(o.x - x) < 0.01)!);
    const south = fold.find((o) => Math.abs(o.z + 14) < 0.01)!;
    const north = fold.filter((o) => Math.abs(o.z + 9) < 0.01).sort((a, b) => a.x - b.x);
    // The north side is one wall up to its gap, and a length past it.
    expect(north).toHaveLength(2);
    const meet = (a: Obstacle, b: Obstacle) =>
      Math.abs(a.x - b.x) <= (a.width + b.width) / 2 + 0.01 &&
      Math.abs(a.z - b.z) <= (a.depth + b.depth) / 2 + 0.01;
    expect(meet(north[0]!, west!)).toBe(true);
    expect(meet(west!, south)).toBe(true);
    expect(meet(south, east!)).toBe(true);
    // Each outline is laid beneath every fill, so none crosses a wall it meets.
    const map = neighborhoodMap(fixture('v7-companion-waiting'), false)!;
    expect(map.indexOf('class="map-built-edge"')).toBeGreaterThan(0);
    expect(map.indexOf('class="map-built"')).toBeGreaterThan(map.indexOf('class="map-built-edge"'));
  });

  it('are drawn as large as they stand', () => {
    // The lanes' big house is set at 1.3, and its map mark left a gap between it and its stair.
    const lanes = campaignLayout('capernaum-lanes')!;
    const frame = frameOf('capernaum-lanes');
    const houses = lanes.decor.filter((d) => /^house/.test(d.asset));
    const drawn = [
      ...sceneryLayer(lanes.decor, frame).matchAll(
        /class="map-house".*?<rect [^>]*? width="([^"]+)"/g,
      ),
    ].map(([, width]) => Number(width));
    expect(drawn).toHaveLength(houses.length);
    houses.forEach((house, i) =>
      expect(drawn[i]! / frame.scale).toBeCloseTo(
        (house.asset === 'house_large' ? 4.7 : 3.7) * (house.scale ?? 1),
        1,
      ),
    );
  });

  it('are on the maps: the lanes’ outer row, each house drawn once and turned as it stands', () => {
    const lanes = campaignLayout('capernaum-lanes')!;
    const houses = lanes.decor.filter((d) => /^house/.test(d.asset));
    expect(houses.length).toBeGreaterThan(12);
    const map = neighborhoodMap(fixture('v11-lane-amphora-crossing-high'), false)!;
    expect(map.match(/class="map-house"/g)).toHaveLength(houses.length);
    // The glyph stands for the house, with no block of closed ground behind it.
    const built = builtObstacles(lanes.obstacles, lanes.decor);
    for (const house of houses)
      expect(built.some((o) => Math.hypot(o.x - house.x, o.z - house.z) < 1.5)).toBe(false);
  });

  it('run Nain’s wall on to its corners, each side one wall', () => {
    const nain = campaignLayout('nain-gate')!;
    const walls = builtObstacles(
      [...nain.obstacles, ...decorFootprints(nain.decor)],
      nain.decor,
    ).filter((o) => Math.min(o.width, o.depth) < 0.51);
    // One length each side of the gate, and one back along each flank.
    expect(walls.filter((o) => Math.abs(o.x) > 28)).toHaveLength(2);
    const front = walls.filter((o) => Math.abs(o.z + 0.3) < 0.01);
    expect(front).toHaveLength(2);
    for (const side of front) expect(side.z).toBeCloseTo(-0.3, 5);
    expect(Math.min(...front.map((o) => o.x - o.width / 2))).toBeCloseTo(-28.5, 5);
    expect(Math.max(...front.map((o) => o.x + o.width / 2))).toBeCloseTo(28.5, 5);
    // Behind the far houses it closes, from the end of one flank to the end of the other.
    const back = walls.filter((o) => o.z > 20 && o.width > 6);
    expect(back).toHaveLength(1);
    expect(back[0]!.width).toBeCloseTo(57, 5);
    for (const flank of walls.filter((o) => Math.abs(o.x) > 28))
      expect(flank.z + flank.depth / 2).toBeCloseTo(back[0]!.z, 5);
    for (const house of nain.decor.filter((d) => /^house/.test(d.asset) && d.z > 15))
      expect(back[0]!.z - house.z).toBeGreaterThan(3);
  });
});
