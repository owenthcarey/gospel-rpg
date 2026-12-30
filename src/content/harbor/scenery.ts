import type { AssetId } from '../assets';
import type { Decor } from '../campaign/layouts';
import type { Obstacle } from '../../game/pathfinding';
import { SHELF_BOARDS, TABLE_TOP } from '../surfaces';

const [LOW, MIDDLE, HIGH] = SHELF_BOARDS;
// All tall additions stay against architecture; their small floor footprints are explicit.
const course = (xs: number[], z: number): Decor[] =>
  xs.map((x) => ({ asset: 'wall_footing', x, z }));
export const capernaumScenery: Record<string, readonly Decor[]> = {
  capernaum: [
    { asset: 'net_workbench', x: 0.1, z: -9.05 },
    // An awning's struts meet the wall of the house it shades.
    { asset: 'door_awning', x: -8, z: 6.76 },
    { asset: 'door_awning', x: -7.3, z: -9.24 },
    { asset: 'stone_threshold', x: -7.3, z: -8.75 },
    { asset: 'harbor_bollard', x: 6.3, z: -11.8 },
    { asset: 'harbor_bollard', x: 6.3, z: -14.5 },
    // The shoreline viewpoint is a seat of field stones facing the water, as at the reed
    // landing and the cove lookout, rather than a name over bare sand.
    { asset: 'stone_seat', x: 7.2, z: 5.2, rotation: Math.PI / 2 },
  ],
  'capernaum-lanes': [
    // Both are fixed to the stone frame of the door.
    { asset: 'door_awning', x: -9, z: 6.76, rotation: Math.PI },
    { asset: 'door_awning', x: 5, z: 10.16, rotation: Math.PI },
    { asset: 'stone_threshold', x: -9, z: 6.8 },
    { asset: 'stone_threshold', x: 5, z: 10.2 },
    // Under the bakehouse's window.
    { asset: 'courtyard_planter', x: -10.6, z: 6.56 },
    // Beside the big house's door, between its threshold and the corner with the outside stair.
    { asset: 'courtyard_planter', x: 6.4, z: 9.75 },
  ],
  'gathering-house': [
    // A threshold at the door only: the benches stand on their rugs, where doorsteps laid
    // under them read as stray steps.
    { asset: 'stone_threshold', x: 0, z: -5.9 },
    { asset: 'shelf', x: -2.7, z: 5.4 },
    { asset: 'jug', x: -3.2, z: 5.4, y: LOW, scale: 0.65 },
    { asset: 'jug', x: -2.2, z: 5.4, y: LOW, scale: 0.65, rotation: Math.PI },
    { asset: 'jug', x: -2.7, z: 5.4, y: MIDDLE, scale: 0.65 },
    { asset: 'mat_rolled', x: -2.7, z: 5.4, y: HIGH + 0.13, scale: 0.7 },
    { asset: 'basket_empty', x: -4.9, z: -3.3, scale: 0.9 },
    { asset: 'mat_rolled', x: -4.9, z: -4.3, y: 0.15, scale: 0.8 },
    // Stores in the bare north-east corner, where a household keeps its oil, grain and water;
    // the east wall's run stays clear to walk along.
    { asset: 'amphora', x: 5.05, z: 4.75, scale: 0.9 },
    { asset: 'amphora', x: 5.1, z: 4, scale: 0.75, rotation: 1.1 },
    { asset: 'basket_empty', x: 4.8, z: -4.65, scale: 0.85, rotation: 0.4 },
    { asset: 'jug', x: 4.95, z: -3.95, scale: 0.6, rotation: 2.2 },
    { asset: 'jug', x: -5, z: -1.3, scale: 0.65, rotation: 0.6 },
  ],
  bakehouse: [
    { asset: 'stone_threshold', x: 0, z: -5.9 },
    { asset: 'worktable', x: 2.8, z: 4.5 },
    { asset: 'bread_board', x: 2.8, z: 4.25, y: TABLE_TOP },
    { asset: 'courtyard_planter', x: 4.9, z: 4.8 },
    { asset: 'jug', x: -4.7, z: -0.5, y: LOW, scale: 0.65, rotation: Math.PI / 2 },
    { asset: 'jug', x: -4.7, z: 0.5, y: LOW, scale: 0.65, rotation: Math.PI / 2 },
    // Between the bowls and the jars that stand on that board, and beside the bowl on the
    // lowest: the top board's middle is the jug's, which stood in the mat when both were there.
    { asset: 'basket_empty', x: 4.7, z: 0.98, y: MIDDLE, scale: 0.6 },
    { asset: 'mat_rolled', x: 4.7, z: 1.44, y: LOW + 0.11, scale: 0.6, rotation: Math.PI / 2 },
    ...course([-4.2, -2.6, -1], 5.7),
  ],
};
export function villageAssets(region: string): AssetId[] {
  return [
    ...new Set([
      ...(capernaumScenery[region] ?? []).map((p) => p.asset),
      ...(region === 'capernaum' ? (['quay_stones', 'crossing_plank'] as const) : []),
      ...(region === 'gathering-house' ? (['villager'] as const) : []),
    ]),
  ];
}
export const villageObstacles: Record<string, readonly Obstacle[]> = {
  capernaum: [
    { x: 0.1, z: -9.05, width: 1.5, depth: 0.8 },
    { x: 7.2, z: 5.2, width: 0.7, depth: 1.7 },
  ],
  'capernaum-lanes': [
    // The original upright lane amphora is solid; thresholds and low clutter stay traversable.
    { x: -6, z: 6, width: 0.64, depth: 0.64 },
    { x: -10.6, z: 6.56, width: 1, depth: 0.8 },
    { x: 6.4, z: 9.75, width: 1, depth: 0.8 },
  ],
  'gathering-house': [
    { x: -2.7, z: 5.4, width: 1.9, depth: 0.8 },
    { x: -4.9, z: -3.3, width: 0.9, depth: 0.9 },
    { x: -4.9, z: -4.3, width: 0.9, depth: 0.5 },
    { x: 5.05, z: 4.4, width: 0.7, depth: 1.3 },
    { x: 4.8, z: -4.3, width: 0.9, depth: 1.4 },
    { x: -5, z: -1.3, width: 0.4, depth: 0.4 },
  ],
  bakehouse: [
    { x: 4.9, z: 4.8, width: 1, depth: 0.8 },
    { x: 2.8, z: 4.5, width: 2.2, depth: 1.2 },
  ],
};
/** Small dry patches break up broad surfaces without covering paths or introducing collision. */
export const villagePatches: Record<string, readonly [number, number, number, number][]> = {
  capernaum: [
    [-8, 1.9, 4, 1.6],
    [-7.3, -8.1, 4, 1.2],
    [0, -9, 3, 2],
    [4, -13.1, 6, 5],
    [-2, 5, 4, 3],
  ],
  'capernaum-lanes': [
    [-9, 5, 4, 2],
    [5, 9.6, 5, 1.5],
    [-11, -3, 4, 3],
    [6, 3, 5, 4],
  ],
  'gathering-house': [[0, 0, 7, 8]],
  bakehouse: [
    [-3, 4, 4, 2],
    [0, 2, 4, 3],
  ],
};
