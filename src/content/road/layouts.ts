import type { Point } from '../../game/types';
import { NERI_DESTINATION, type RoadRegion } from '../../game/road/types';
import type { Decor, ExplorationLayout } from '../campaign/layouts';
import { roadShore } from '../lake/coast';
import { TABLE_TOP } from '../surfaces';
const ramp = (n: number) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};
const heights: Record<RoadRegion, (p: Point) => number> = {
  'galilean-road': (p) => {
    const natural =
      0.9 * ramp((p.z + 10) / 20) +
      0.6 * ramp((p.x + 8) / 16) -
      2 * ramp((p.x - 14) / 10) * (1 - ramp((p.z + 3) / 10));
    const terrace =
      ramp((p.x + 6) / 8) * ramp((18 - p.x) / 8) * ramp((p.z + 19) / 8) * ramp((5 - p.z) / 8);
    return roadShore(p, natural * (1 - terrace) + (0.52 - p.x * 0.012) * terrace);
  },
  'roadside-farm': (p) => 0.25 * ramp((p.z + 8) / 16),
  'nain-gate': (p) => 0.8 * ramp((p.z + 12) / 12),
};
const bounds = { min: -16, max: 16 };
const terrain = (p: Point) => Math.abs(p.x) < 14 && Math.abs(p.z) < 14;
const camera = { radius: 31, min: 22, max: 43, beta: 0.78, targetOffset: 1.5 };
const wall = (x: number, z: number, width: number, depth: number) => ({ x, z, width, depth });
/**
 * A plot of vines behind the farmhouse, walled against the hens and the sheep, built out from
 * the length of wall that stood there alone. That one closes its ground as it always has, in
 * the layout's own obstacles. The vines stand just past where the traveler can go, along an
 * alley left open at its east end.
 */
const vinePlot: Decor[] = [
  { asset: 'low_wall', examine: 'vineyard-wall', x: -10, z: 12 },
  ...(
    [
      // x, z, length, and whether it runs south to north. The north side covers the others' ends.
      [-12.675, 12, 2.35, false],
      [-14.1, 13.25, 3, true],
      [-14.1, 15.9, 2.3, true],
      [-8.6, 15.55, 3, true],
      [-12.85, 17.3, 3, false],
      [-9.85, 17.3, 3, false],
    ] as const
  ).map(([x, z, length, north]) => ({
    asset: 'low_wall' as const,
    examine: 'vineyard-wall' as const,
    x,
    z,
    rotation: north ? Math.PI / 2 : 0,
    // The kit's wall is 3 m long.
    scaleX: length / 3,
    blocks: north ? { width: 0.5, depth: length } : { width: length, depth: 0.5 },
  })),
];
const trees: Decor[] = [-11, -8].flatMap((x) =>
  [5, 10].map((z) => ({ asset: 'olive', x, z, scale: 1.15 })),
);
export const roadLayouts: Record<RoadRegion, ExplorationLayout> = {
  'galilean-road': {
    bounds,
    terrain,
    camera,
    inside: false,
    height: heights['galilean-road'],
    obstacles: [
      wall(-5, 1, 1.4, 1.4),
      wall(-7, -10, 1, 1),
      wall(7, 4, 1.4, 1.4),
      ...trees.map((t) => wall(t.x, t.z, 0.8, 0.8)),
      wall(8, 9, 6, 0.6),
      wall(10, -2, 4, 0.6),
      wall(11, 11, 1.8, 1.4),
      wall(12, 5, 0.8, 0.8),
      wall(-13, -8, 1.4, 1.2),
    ],
    decor: [
      ...trees,
      // Turned about, so the branch carved on each points west to the farm, as its clue says,
      // and the spring's water lies on the near side of its stone.
      {
        asset: 'spring_marker',
        x: -5,
        z: 1,
        rotation: Math.PI,
        interactionId: 'road-spring',
      },
      {
        asset: 'terrace_marker',
        x: 7,
        z: 4,
        rotation: Math.PI,
        interactionId: 'road-terrace',
      },
      { asset: 'terrace_wall', x: 8, z: 9 },
      { asset: 'terrace_wall', x: 10, z: -2, scaleX: 0.65 },
      { asset: 'rock', x: 11, z: 11, scale: 1.2 },
      { asset: 'olive', x: -7, z: -10, scale: 1.25 },
      { asset: 'cypress', x: 12, z: 5 },
      { asset: 'rock', x: -13, z: -8 },
      // East of the road the ground falls to the lake; the trees there stand back from it.
      ...[-18, 18].flatMap((x) =>
        [-15, -5, 6, 18].map((z) => ({
          asset: 'olive' as const,
          x: x > 0 && z < 0 ? 16 : x,
          z,
          scale: 1.4,
        })),
      ),
      // A sheepfold for the flock in the corner of the pasture: dry-stone walls built up
      // to the old olive, with a gap left in the north side to drive the sheep through.
      // The west end of the north side stands on ground the rock beside it already closes,
      // so it needs no footprint, and no other footprint here reaches that ground: a save
      // is judged without these walls, and each cell they close must still load.
      { asset: 'low_wall', examine: 'sheepfold', x: -12.25, z: -9, scaleX: 0.5 },
      {
        asset: 'low_wall',
        examine: 'sheepfold',
        x: -10.7,
        z: -9,
        scaleX: 0.5,
        blocks: { width: 1.5, depth: 0.5 },
      },
      {
        asset: 'low_wall',
        examine: 'sheepfold',
        x: -7.75,
        z: -9,
        scaleX: 0.5,
        blocks: { width: 1.5, depth: 0.5 },
      },
      {
        asset: 'low_wall',
        examine: 'sheepfold',
        x: -13,
        z: -11.5,
        rotation: Math.PI / 2,
        scaleX: 1.5,
        // Its south end is past the edge of the ground, and its north end by the rock.
        blocks: { width: 0.5, depth: 3.2 },
      },
      {
        asset: 'low_wall',
        examine: 'sheepfold',
        x: -7,
        z: -12.125,
        rotation: Math.PI / 2,
        // From the olive down to the south side, which it meets.
        scaleX: 3.25 / 3,
        blocks: { width: 0.5, depth: 3.25 },
      },
      // The south side stands beyond where the traveler can go; the maps draw it all the same.
      ...[-11.5, -8.5].map((x) => ({
        asset: 'low_wall' as const,
        examine: 'sheepfold' as const,
        x,
        z: -14,
        blocks: { width: 3, depth: 0.5 },
      })),
      // A fig where the spring keeps the ground damp, by the road's edge and back from the
      // spring's carved marker, which its crown would otherwise hide from above.
      { asset: 'fig_tree', x: -3, z: 6, scale: 1.1, blocks: { width: 0.8, depth: 0.8 } },
    ],
    paths: [
      [{ x: 0, z: -15 }, { x: 0, z: 14 }, 2.5],
      [{ x: 0, z: -7 }, { x: 9, z: -7 }, 1.5],
      [{ x: 4, z: -11 }, { x: 4, z: -7 }, 1.2],
      // On past the basins to where the lake is looked out on.
      [{ x: 9, z: -7 }, { x: 12, z: -9 }, 1.2],
      [{ x: -14, z: 0 }, { x: 0, z: 0 }, 2.1],
      [{ x: -11, z: 0 }, { x: -8, z: 3 }, 1.2],
      [{ x: -8, z: 3 }, { x: -5, z: 9 }, 1.2],
      [{ x: -5, z: 9 }, { x: 0, z: 12 }, 1.2],
      [{ x: -11, z: 0 }, { x: -6, z: -3 }, 1.2],
      [{ x: -6, z: -3 }, { x: 4, z: 1 }, 1.2],
      [{ x: 4, z: 1 }, { x: 5, z: 8 }, 1.2],
      [{ x: 5, z: 8 }, { x: 0, z: 12 }, 1.2],
      // Ground trodden bare inside the fold and through its gap, its rounded ends short of the
      // walls.
      [{ x: -10.9, z: -11.6 }, { x: -9.1, z: -11.6 }, 2.4],
      [{ x: -9.2, z: -11 }, { x: -9.2, z: -8.4 }, 1],
    ],
    // A vineyard on the terrace its wall holds up: three rows, running on past where the
    // traveler can go, with an alley to walk between each.
    fields: [{ crop: 'vine', x: 12, z: 1, width: 7.4, depth: 4.7 }],
  },
  'roadside-farm': {
    bounds,
    terrain,
    camera,
    inside: false,
    height: heights['roadside-farm'],
    obstacles: [
      wall(-7, 8, 5, 4),
      wall(5, 8, 4.8, 0.5),
      wall(2.6, 6.4, 0.5, 3.2),
      wall(7.4, 6.4, 0.5, 3.2),
      wall(8.5, 6, 1.2, 1.2),
      wall(6, 0, 2.2, 1.2),
      wall(-9, 0, 1, 1),
      wall(-8, -6, 1, 1),
      wall(-4, 4, 2.3, 0.8),
      wall(-5, 5, 0.6, 0.6),
      wall(-8, 5, 0.8, 0.8),
      wall(3.7, 4.2, 0.8, 0.8),
      wall(9, -7, 3, 0.5),
      wall(-10, 12, 3, 0.5),
    ],
    decor: [
      { asset: 'house_large', x: -7, z: 8, rotation: Math.PI },
      // Tamar's landmark is the three together: the shelter, the split olive and the stones.
      { asset: 'farm_shelter', x: 5, z: 6.5, interactionId: 'farm-landmark' },
      { asset: 'split_olive', x: 8.5, z: 6, interactionId: 'farm-landmark' },
      { asset: 'terrace_marker', x: 3.7, z: 4.2, scale: 0.6, interactionId: 'farm-landmark' },
      { asset: 'worktable', x: 6, z: 0 },
      // The farm's table is in use: a jug of water and the day's bread set out on it.
      { asset: 'jug', x: 5.4, z: -0.15, y: TABLE_TOP, scale: 0.65, rotation: 0.4 },
      { asset: 'bread_basket', x: 6.4, z: 0.05, y: TABLE_TOP, scale: 0.6 },
      { asset: 'bench', x: -4, z: 4 },
      { asset: 'olive', x: -9, z: 0 },
      { asset: 'olive', x: -8, z: -6 },
      { asset: 'amphora', x: -5, z: 5 },
      { asset: 'flour_sack', x: -8, z: 5 },
      { asset: 'low_wall', x: 9, z: -7 },
      ...vinePlot,
      // The reaped end of the field, with what was cut bound and stood up to dry.
      { asset: 'sheaf', x: -11.6, z: -9.9, scale: 1.3, blocks: { width: 0.9, depth: 0.9 } },
      {
        asset: 'sheaf',
        x: -10.7,
        z: -12.2,
        rotation: 1.9,
        scale: 1.3,
        blocks: { width: 0.9, depth: 0.9 },
      },
      ...[-17, 17].flatMap((x) =>
        [-10, 0, 10].map((z) => ({ asset: 'olive' as const, x, z, scale: 1.4 })),
      ),
      // The farm's bees, in clay hives stacked against the sunny side of the pasture wall,
      // their lids to the south.
      {
        asset: 'beehive',
        x: 9.8,
        z: -7.9,
        rotation: Math.PI,
        blocks: { width: 1.4, depth: 0.4 },
      },
    ],
    // Wheat beside the road in, as the road to any farm runs through its fields. Clear of
    // the shade where travelers rest, the goats' ground across the road and every path.
    fields: [
      { crop: 'wheat', x: -7.6, z: -11.1, width: 10, depth: 4.6, reaped: 3.2 },
      { crop: 'vine', x: -11.35, z: 15.3, width: 4.6, depth: 2.8 },
    ],
    paths: [
      [{ x: 0, z: -14 }, { x: 0, z: 3 }, 2.4],
      [{ x: -5, z: -6 }, { x: 0, z: -6 }, 1.4],
      [{ x: 0, z: -4 }, { x: 8, z: -4 }, 1.4],
      [{ x: -6, z: 3 }, { x: 5, z: 3 }, 2.3],
      [{ x: 5, z: 3 }, { x: 5, z: 7 }, 1.8],
      // Up from the yard to the farmhouse's doorstep, between the flour sack and the jar.
      [{ x: -6, z: 3 }, { x: -6.9, z: 4.7 }, 1.5],
    ],
  },
  'nain-gate': {
    bounds,
    terrain,
    camera,
    inside: false,
    height: heights['nain-gate'],
    obstacles: [
      wall(-3.4, -0.3, 3.8, 2),
      wall(3.4, -0.3, 3.8, 2),
      wall(-8, 8, 5, 4),
      wall(7, 9, 5, 4),
      wall(NERI_DESTINATION.x, NERI_DESTINATION.z + 1, 2.3, 0.8),
      wall(-10, -5, 1, 1),
      wall(-6, 7, 0.6, 0.6),
      ...[-12, -9, -6, 6, 9, 12].map((x) => wall(x, -0.3, 3, 0.5)),
    ],
    decor: [
      { asset: 'town_gate', x: 0, z: -0.3 },
      { asset: 'house', x: -8, z: 8, rotation: Math.PI },
      { asset: 'house', x: 7, z: 9, rotation: Math.PI },
      { asset: 'bench', x: NERI_DESTINATION.x, z: NERI_DESTINATION.z + 1 },
      { asset: 'olive', x: -10, z: -5, scale: 1.2 },
      { asset: 'amphora', x: -5.72, z: 7 },
      // The town wall runs on out of sight either side of the gate, past the edge of the walkable
      // land, so it never ends loose in the grass.
      ...[-27, -24, -21, -18, -15, -12, -9, -6, 6, 9, 12, 15, 18, 21, 24, 27].map((x) => ({
        asset: 'low_wall' as const,
        x,
        z: -0.3,
      })),
      // At its far ends it turns the corner and runs back along the town's flanks, so a camera
      // pulled all the way out sees a walled town rather than a wall cut off in the field.
      ...[-28.5, 28.5].flatMap((x) =>
        [1.2, 4.2, 7.2, 10.2, 13.2, 16.2, 19.2].map((z) => ({
          asset: 'low_wall' as const,
          x,
          z,
          rotation: Math.PI / 2,
        })),
      ),
      // And behind the far houses it closes, corner to corner: turned about, the camera saw both
      // flanks stop in the open grass.
      ...Array.from({ length: 19 }, (_, i) => ({
        asset: 'low_wall' as const,
        x: -27 + i * 3,
        z: 20.7,
      })),
      // The far houses were built one at a time: two are larger, and none stands quite square
      // to the lane.
      ...(
        [
          ['house', -13, 0.05],
          ['house_large', -5, -0.04],
          ['house', 4, -0.07],
          ['house_large', 13, 0.06],
        ] as const
      ).map(([asset, x, turn]) => ({ asset, x, z: 17, rotation: Math.PI + turn })),
      // Inside the gate it is a town: shade over the two near doors, the quiet courtyard
      // closed by a wall and an olive, and trees standing where the lanes leave room.
      { asset: 'door_awning', x: -8, z: 6.24, rotation: Math.PI },
      { asset: 'door_awning', x: 7, z: 7.24, rotation: Math.PI },
      {
        asset: 'low_wall',
        x: 12,
        z: 4.5,
        rotation: Math.PI / 2,
        blocks: { width: 0.5, depth: 3 },
      },
      // Run on to the town wall, so the courtyard's wall meets it at the corner and does not
      // stand loose in the grass. It closes only the cells the town wall leaves open.
      {
        asset: 'low_wall',
        x: 12,
        z: 1.6,
        rotation: Math.PI / 2,
        blocks: { width: 0.5, depth: 2.3 },
      },
      { asset: 'olive', x: 11, z: 7, scale: 1.1, blocks: { width: 0.8, depth: 0.8 } },
      { asset: 'cypress', x: -12, z: 5, blocks: { width: 0.8, depth: 0.8 } },
      { asset: 'cypress', x: -3, z: 12, scale: 0.9, blocks: { width: 0.8, depth: 0.8 } },
      { asset: 'olive', x: 4, z: 12, blocks: { width: 0.8, depth: 0.8 } },
      // The town's threshing floor, on open ground outside the gate where the wind comes
      // across it: the sledge left on the spread crop, the clean grain heaped at one side
      // and the straw forked out over the kerb. Each is sunk a little into the slope.
      {
        asset: 'threshing_sledge',
        x: 7,
        z: -9,
        y: -0.03,
        rotation: 1.25,
        blocks: { width: 1, depth: 1 },
      },
      {
        asset: 'grain_heap',
        x: 9,
        z: -8,
        y: -0.04,
        rotation: 2.2,
        scale: 1.2,
        blocks: { width: 1, depth: 1 },
      },
      {
        asset: 'straw_heap',
        x: 11,
        z: -10,
        y: -0.05,
        rotation: 0.7,
        scale: 1.15,
        blocks: { width: 1, depth: 1 },
      },
      // A fig beside the road outside the gate, where the flock lies up in its shade.
      {
        asset: 'fig_tree',
        x: -5,
        z: -7,
        rotation: 2.1,
        scale: 1.15,
        blocks: { width: 0.8, depth: 0.8 },
      },
      // The town's well, just inside the gate by the street, where Adina stands and says
      // its water is cold today.
      {
        asset: 'well',
        x: -3.5,
        z: 5.8,
        scale: 0.85,
        rotation: 0.4,
        blocks: { width: 1.6, depth: 1.4 },
      },
    ],
    floors: [{ kind: 'threshing', x: 8, z: -9, radius: 2.6, open: Math.PI }],
    // A courtyard oven between two of the far houses, as behind the homes of Capernaum.
    smoke: [{ x: -9, z: 17.4, y: 0.9, scale: 1.2 }],
    paths: [
      [{ x: 0, z: -15 }, { x: 0, z: 9 }, 2.7],
      [{ x: -6, z: 3 }, { x: 9, z: 3 }, 2.2],
      [{ x: 9, z: 3 }, { x: 9, z: 5 }, 2.15],
      // The street runs on through the town to a lane along the far houses, and a worn
      // way leads from it to each near door.
      [{ x: 0, z: 9 }, { x: 0, z: 14.2 }, 2.2],
      [{ x: -14.5, z: 14.2 }, { x: 14.5, z: 14.2 }, 2],
      [{ x: -8, z: 3 }, { x: -6, z: 3 }, 1.6],
      [{ x: -8, z: 5.7 }, { x: -8, z: 3 }, 1.2],
      [{ x: 7, z: 6.7 }, { x: 7, z: 4 }, 1.2],
    ],
  },
};
