import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import {
  campaignLayout,
  decorFootprints,
  layoutObstacles,
} from '../../src/content/campaign/layouts';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { regionWildlife } from '../../src/content/wildlife';
import { EXPLORATION_REGIONS } from '../../src/game/campaign/types';
import { WalkGrid } from '../../src/game/pathfinding';
import { parseSave } from '../../src/persistence/schema';
import {
  BEES,
  BEE_RANGE,
  Bees,
  HIVE_DOORS,
  HIVE_FRONT,
  beePlace,
  beePose,
} from '../../src/scene/environment/bees';

const FRAME = 1 / 60;
const bees = [...Array(BEES).keys()];

describe('bees about a stack of hives', () => {
  it('keep to the air before the lids, and never pass through the stack', () => {
    for (const i of bees) {
      const least = { out: Infinity, height: Infinity };
      const most = { out: 0, across: 0, height: 0 };
      for (let time = 0; time < 180; time += FRAME) {
        const pose = beePose(i, time);
        least.out = Math.min(least.out, pose.out);
        least.height = Math.min(least.height, pose.height);
        most.out = Math.max(most.out, pose.out);
        most.across = Math.max(most.across, Math.abs(pose.across));
        most.height = Math.max(most.height, pose.height);
      }
      expect(least.out, `bee ${i}`).toBeGreaterThanOrEqual(HIVE_FRONT);
      expect(most.out, `bee ${i}`).toBeLessThanOrEqual(BEE_RANGE.out);
      expect(most.across, `bee ${i}`).toBeLessThanOrEqual(BEE_RANGE.across);
      expect(least.height, `bee ${i}`).toBeGreaterThanOrEqual(BEE_RANGE.low);
      expect(most.height, `bee ${i}`).toBeLessThanOrEqual(BEE_RANGE.high);
      // And it uses the air it has: out past arm's length, and to both sides.
      expect(most.out, `bee ${i}`).toBeGreaterThan(1);
      expect(most.across, `bee ${i}`).toBeGreaterThan(0.6);
    }
  });

  it('fly without a jump, quickly but not faster than a bee', () => {
    for (const i of bees) {
      let before = beePose(i, 0);
      let fastest = 0;
      for (let time = FRAME; time < 120; time += FRAME) {
        const pose = beePose(i, time);
        const step = Math.hypot(
          pose.across - before.across,
          pose.out - before.out,
          pose.height - before.height,
        );
        fastest = Math.max(fastest, step / FRAME);
        before = pose;
      }
      // A foraging bee flies some six meters a second; about a hive it dawdles.
      expect(fastest, `bee ${i}`).toBeLessThan(4.5);
      expect(fastest, `bee ${i}`).toBeGreaterThan(0.8);
    }
  });

  it('each come in to a door of their own every few seconds, stay a moment and go out again', () => {
    for (const i of bees) {
      let visits = 0;
      let home = false;
      let stayed = 0;
      for (let time = 0; time < 120; time += FRAME) {
        const pose = beePose(i, time);
        if (pose.home > 0.999) {
          stayed += FRAME;
          if (!home) visits++;
          home = true;
          // On the lid, beside one of the five doors and just proud of it.
          const [across, height] = HIVE_DOORS[i % HIVE_DOORS.length]!;
          expect(Math.abs(pose.across - across)).toBeLessThan(0.08);
          expect(pose.height - height).toBeGreaterThan(0);
          expect(pose.height - height).toBeLessThan(0.08);
          expect(pose.out - HIVE_FRONT).toBeLessThan(0.02);
        } else if (pose.home < 0.5) home = false;
      }
      expect(visits, `bee ${i}`).toBeGreaterThanOrEqual(8);
      expect(visits, `bee ${i}`).toBeLessThanOrEqual(18);
      // Home for a moment each time: not a touch, and not most of its day.
      expect(stayed / visits).toBeGreaterThan(0.3);
      expect(stayed / 120).toBeLessThan(0.2);
    }
  });

  it('are never all home at once, nor two in the same place', () => {
    for (let time = 0; time < 120; time += 0.25) {
      const poses = bees.map((i) => beePose(i, time));
      expect(poses.filter((pose) => pose.home > 0.5).length).toBeLessThan(BEES - 2);
      for (const [i, a] of poses.entries())
        for (const b of poses.slice(i + 1))
          expect(
            Math.hypot(a.across - b.across, a.out - b.out, a.height - b.height),
          ).toBeGreaterThan(0.01);
    }
  });

  it('sit on the lids under Reduce motion, each beside a door, and do not move', () => {
    const seats = bees.map((i) => beePose(i, 3.3, true));
    for (const [i, seat] of seats.entries()) {
      expect(beePose(i, 77.7, true)).toEqual(seat);
      expect(seat.home).toBe(1);
      expect(seat.out - HIVE_FRONT).toBeLessThan(0.02);
      for (const other of seats.slice(i + 1))
        expect(Math.hypot(seat.across - other.across, seat.height - other.height)).toBeGreaterThan(
          0.05,
        );
    }
  });

  it('are set out in front of a stack whichever way it is turned', () => {
    const pose = { across: 0.5, out: 1 };
    const round = ({ x, z }: { x: number; z: number }) => [
      Math.round(x * 1e6) / 1e6 + 0,
      Math.round(z * 1e6) / 1e6 + 0,
    ];
    // Unturned, the lids face +Z as a house's door does.
    expect(round(beePlace({ x: 2, z: 3 }, pose))).toEqual([2.5, 4]);
    expect(round(beePlace({ x: 2, z: 3, rotation: Math.PI }, pose))).toEqual([1.5, 2]);
    expect(round(beePlace({ x: 2, z: 3, rotation: Math.PI / 2 }, pose))).toEqual([3, 2.5]);
    expect(round(beePlace({ x: 0, z: 0, scale: 2 }, pose))).toEqual([1, 2]);
  });

  it('keeps every door on the face of the model it was measured from', () => {
    // The GLB's own bounds: x across, y up, z through the stack.
    const file = readFileSync('public/assets/models/beehive.glb');
    const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'));
    const boxes = json.meshes
      .flatMap((mesh: { primitives: { attributes: { POSITION: number } }[] }) => mesh.primitives)
      .map((p: { attributes: { POSITION: number } }) => json.accessors[p.attributes.POSITION]);
    const min = [0, 1, 2].map((k) => Math.min(...boxes.map((b: { min: number[] }) => b.min[k]!)));
    const max = [0, 1, 2].map((k) => Math.max(...boxes.map((b: { max: number[] }) => b.max[k]!)));
    expect(min[1]).toBeCloseTo(0, 2);
    expect(HIVE_DOORS).toHaveLength(5);
    for (const [across, height] of HIVE_DOORS) {
      expect(Math.abs(across)).toBeLessThan(Math.min(-min[0]!, max[0]!) - 0.15);
      expect(height).toBeGreaterThan(0.2);
      expect(height).toBeLessThan(max[1]! - 0.3);
    }
    // The lids stand at the front of the pipes, inside the thatch's eaves.
    const depth = Math.max(-min[2]!, max[2]!);
    expect(HIVE_FRONT).toBeGreaterThan(depth - 0.12);
    expect(HIVE_FRONT).toBeLessThan(depth);
  });
});

describe('bees in the scene', () => {
  let engine: NullEngine;
  let scene: Scene;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => engine.dispose());

  const places = (swarm: Bees) =>
    bees.map((i) => Matrix.FromArray(swarm.matrices, i * 16).getTranslation());

  it('draws one small body for each bee in a single mesh, where its pose puts it', () => {
    const hive = { x: 10, z: -7.9, rotation: Math.PI };
    const swarm = new Bees(scene, hive, 0.4);
    expect(swarm.mesh.thinInstanceCount).toBe(BEES);
    expect(swarm.mesh.isPickable).toBe(false);
    swarm.tick(12.5, false);
    for (const [i, at] of places(swarm).entries()) {
      const pose = beePose(i, 12.5);
      const ground = beePlace(hive, pose);
      expect(at.x).toBeCloseTo(ground.x, 5);
      expect(at.z).toBeCloseTo(ground.z, 5);
      expect(at.y).toBeCloseTo(0.4 + pose.height, 5);
    }
    // A body is a few centimeters long: far smaller than the hive it belongs to.
    const size = swarm.mesh.getBoundingInfo().boundingBox.extendSize;
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(0.06);
    swarm.dispose();
    expect(swarm.mesh.isDisposed()).toBe(true);
  });

  it('moves them from frame to frame, and holds them on the lids under Reduce motion', () => {
    const swarm = new Bees(scene, { x: 0, z: 0 }, 0);
    swarm.tick(4, false);
    const before = places(swarm).map((at: Vector3) => at.clone());
    swarm.tick(4.5, false);
    const after = places(swarm);
    expect(before.some((at: Vector3, i: number) => Vector3.Distance(at, after[i]!) > 0.05)).toBe(
      true,
    );
    swarm.tick(4, true);
    const held = places(swarm).map((at: Vector3) => at.clone());
    swarm.tick(40, true);
    for (const [i, at] of places(swarm).entries()) {
      expect(Vector3.Distance(at, held[i]!)).toBe(0);
      // On the lids, which unturned face +Z.
      expect(at.z).toBeCloseTo(HIVE_FRONT + 0.012, 5);
    }
    swarm.dispose();
  });
});

describe('the farm keeps bees', () => {
  const farm = campaignLayout('roadside-farm')!;
  const hives = farm.decor.filter((d) => d.asset === 'beehive');
  const { state } = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8')),
  );
  const grid = new WalkGrid(layoutObstacles(state), farm.terrain, farm.bounds.min, farm.bounds.max);

  it('in one stack against the south side of the pasture wall, lids to the south', () => {
    expect(state.region).toBe('roadside-farm');
    expect(hives).toHaveLength(1);
    const hive = hives[0]!;
    const wall = farm.decor.find((d) => d.asset === 'low_wall' && Math.abs(d.x - hive.x) < 1.5)!;
    expect(wall).toBeDefined();
    // Its back is to the wall, a hand's breadth off it: the model is 0.45 m deep either way.
    expect(wall.z - hive.z).toBeGreaterThan(0.45 + 0.25);
    expect(wall.z - hive.z).toBeLessThan(1.1);
    expect(hive.rotation).toBe(Math.PI);
    // Straight out from the lids is south, away from the wall.
    const out = beePlace(hive, { across: 0, out: 1 });
    expect(out.x).toBeCloseTo(hive.x, 6);
    expect(out.z).toBeCloseTo(hive.z - 1, 6);
  });

  it('closes the one cell the stack stands on, where a save still loads', () => {
    const hive = hives[0]!;
    expect(decorFootprints(farm.decor)).toContainEqual({
      x: hive.x,
      z: hive.z,
      width: 1.1,
      depth: 0.4,
    });
    const without = new WalkGrid(
      layoutObstacles(state).filter((o) => !(o.x === hive.x && o.z === hive.z)),
      farm.terrain,
      farm.bounds.min,
      farm.bounds.max,
    );
    const closed: string[] = [];
    for (let x = -14; x <= 14; x++)
      for (let z = -14; z <= 14; z++)
        if (without.walkable({ x, z }) && !grid.walkable({ x, z })) closed.push(`${x},${z}`);
    expect(closed).toEqual(['10,-8']);
    // Judged without the hives, as a save is, the cell is open ground.
    const own = new WalkGrid(farm.obstacles, farm.terrain, farm.bounds.min, farm.bounds.max);
    expect(own.walkable({ x: 10, z: -8 })).toBe(true);
  });

  it('keeps its bees south of the wall and clear of where the goats are placed', () => {
    const hive = hives[0]!;
    const goats = regionWildlife('roadside-farm').filter((c) => c.asset === 'goat');
    expect(goats.length).toBeGreaterThan(1);
    for (const i of bees)
      for (let time = 0; time < 60; time += 0.1) {
        const at = beePlace(hive, beePose(i, time));
        expect(at.z).toBeLessThanOrEqual(hive.z - HIVE_FRONT + 1e-9);
        expect(Math.abs(at.x - hive.x)).toBeLessThanOrEqual(BEE_RANGE.across + 1e-9);
      }
    for (const goat of goats)
      expect(Math.hypot(goat.x - hive.x, goat.z - hive.z)).toBeGreaterThan(BEE_RANGE.out + 0.5);
  });

  it('answers Examine, and no other region has hives yet', () => {
    expect(sceneryExamine('beehive')).toEqual({
      name: 'Beehives',
      text: 'Clay hives stacked under thatch. The bees are busy, and take no notice of you.',
    });
    for (const region of EXPLORATION_REGIONS) {
      const decor = campaignLayout(region)?.decor ?? [];
      expect(decor.filter((d) => d.asset === 'beehive').length, region).toBe(
        region === 'roadside-farm' ? 1 : 0,
      );
    }
  });
});
