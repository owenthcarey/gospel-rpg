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
  BEE_NEAR,
  BEE_RANGE,
  BEE_TURN,
  Bees,
  HIVE_DOORS,
  HIVE_FRONT,
  beePlace,
  beePose,
  turnToward,
} from '../../src/scene/environment/bees';
import { modelVertices } from '../helpers/glb';

const FRAME = 1 / 60;
const bees = [...Array(BEES).keys()];
/** The model that ships, as the game sees it: +Z out from the lids, -X to their right. */
const model = modelVertices('beehive');
/** The thatch where it overhangs the lids, and the mud bench under them. */
const eaves = model.filter((v) => v.z > HIVE_FRONT + 0.02 && v.y > 0.5);
const bench = model.filter((v) => v.z > HIVE_FRONT && v.y < 0.5);
const turn = (angle: number) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

describe('bees about a stack of hives', () => {
  it('keep to the air before the lids, and never pass through the stack', () => {
    for (const i of bees) {
      const least = { out: Infinity, height: Infinity, wing: Infinity };
      const most = { out: 0, across: 0, height: 0 };
      for (let time = 0; time < 600; time += FRAME) {
        const pose = beePose(i, time);
        if (pose.home === 0) least.wing = Math.min(least.wing, pose.out);
        least.out = Math.min(least.out, pose.out);
        least.height = Math.min(least.height, pose.height);
        most.out = Math.max(most.out, pose.out);
        most.across = Math.max(most.across, Math.abs(pose.across));
        most.height = Math.max(most.height, pose.height);
      }
      expect(least.out, `bee ${i}`).toBeGreaterThanOrEqual(HIVE_FRONT);
      expect(least.wing, `bee ${i}`).toBeGreaterThanOrEqual(BEE_NEAR - 1e-9);
      expect(most.out, `bee ${i}`).toBeLessThanOrEqual(BEE_RANGE.out);
      expect(most.across, `bee ${i}`).toBeLessThanOrEqual(BEE_RANGE.across);
      expect(least.height, `bee ${i}`).toBeGreaterThanOrEqual(BEE_RANGE.low);
      expect(most.height, `bee ${i}`).toBeLessThanOrEqual(BEE_RANGE.high);
      // And it uses the air it has: out past arm's length, and to both sides.
      expect(most.out, `bee ${i}`).toBeGreaterThan(1);
      expect(most.across, `bee ${i}`).toBeGreaterThan(0.6);
    }
  });

  it('never cut through the thatch that overhangs the lids, nor the bench under them', () => {
    // Measured from the model: the eaves reach out past the lids from their lowest edge up.
    expect(eaves.length).toBeGreaterThan(10);
    const reach = Math.max(...eaves.map((v) => v.z));
    const low = Math.min(...eaves.map((v) => v.y));
    const top = Math.max(...bench.map((v) => v.y));
    expect(reach).toBeGreaterThan(HIVE_FRONT + 0.05);
    expect(reach).toBeLessThan(BEE_NEAR - 0.03);
    expect(low).toBeGreaterThan(Math.max(...HIVE_DOORS.map(([, height]) => height)) + 0.1);
    for (const i of bees) {
      let under = 0;
      let lowest = Infinity;
      for (let time = 0; time < 600; time += FRAME) {
        const pose = beePose(i, time);
        lowest = Math.min(lowest, pose.height);
        // In under the eaves, coming home or leaving: how high is it there?
        if (pose.out < reach + 0.02) under = Math.max(under, pose.height);
      }
      expect(under, `bee ${i}`).toBeGreaterThan(0.3);
      expect(under, `bee ${i}`).toBeLessThan(low - 0.03);
      expect(lowest, `bee ${i}`).toBeGreaterThan(top + 0.05);
    }
  });

  it('fly without a jump, quickly but not faster than a bee', () => {
    for (const i of bees) {
      let before = beePose(i, 0);
      let fastest = 0;
      for (let time = FRAME; time < 600; time += FRAME) {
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
      expect(fastest, `bee ${i}`).toBeLessThan(5);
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
    // Unturned, the lids face +Z as a house's door does, and their right hand is -X.
    expect(round(beePlace({ x: 2, z: 3 }, pose))).toEqual([1.5, 4]);
    expect(round(beePlace({ x: 2, z: 3, rotation: Math.PI }, pose))).toEqual([2.5, 2]);
    expect(round(beePlace({ x: 2, z: 3, rotation: Math.PI / 2 }, pose))).toEqual([3, 3.5]);
    expect(round(beePlace({ x: 0, z: 0, scale: 2 }, pose))).toEqual([-1, 2]);
  });

  it('turn the short way round, and no faster than they are let', () => {
    expect(turnToward(0, 1, 0.25)).toBeCloseTo(0.25, 12);
    expect(turnToward(0, -1, 0.25)).toBeCloseTo(-0.25, 12);
    expect(turnToward(0.2, 0.3, 0.25)).toBe(0.3);
    // Across the back, where a heading wraps: three radians to minus three is a short turn.
    expect(turnToward(3, -3, 0.1)).toBeCloseTo(3.1, 12);
    expect(turnToward(-3, 3, 0.1)).toBeCloseTo(-3.1, 12);
    expect(turnToward(3, -3, 1)).toBe(-3);
    expect(turnToward(1, 2, Infinity)).toBe(2);
    // Coming home a bee faces its door, and gets there by the nearer way: its heading
    // never sweeps more than half a turn between the wing and the lid.
    for (const i of bees) {
      let before = beePose(i, 0);
      let swept = 0;
      let most = 0;
      for (let time = FRAME; time < 300; time += FRAME) {
        const pose = beePose(i, time);
        if (pose.home > 0.02 && pose.home < 1 && pose.home > before.home) {
          swept += turn(pose.heading - before.heading);
        } else {
          most = Math.max(most, Math.abs(swept));
          swept = 0;
        }
        if (pose.home === 1) expect(Math.abs(turn(pose.heading - Math.PI))).toBeLessThan(1e-9);
        before = pose;
      }
      expect(most, `bee ${i}`).toBeGreaterThan(0);
    }
  });

  it('keeps every door where the model has one, on the side the model has it', () => {
    // The doors are the model's only near-black faces: five small quads, one in each lid.
    const dark = model.filter((v) => Math.max(...v.color) < 0.2);
    expect(dark).toHaveLength(HIVE_DOORS.length * 4);
    const doors = HIVE_DOORS.map((_, k) => {
      const quad = dark.slice(k * 4, k * 4 + 4);
      const mean = (pick: (v: (typeof quad)[number]) => number) =>
        quad.reduce((sum, v) => sum + pick(v), 0) / quad.length;
      return { x: mean((v) => v.x), y: mean((v) => v.y), z: mean((v) => v.z) };
    });
    expect(Math.min(...model.map((v) => v.y))).toBeCloseTo(0, 2);
    for (const [across, height] of HIVE_DOORS) {
      // Where a pose at this door stands, for a stack at the origin and unturned.
      const at = beePlace({ x: 0, z: 0 }, { across, out: HIVE_FRONT });
      const door = doors.reduce((a, b) =>
        Math.hypot(a.x - at.x, a.y - height) < Math.hypot(b.x - at.x, b.y - height) ? a : b,
      );
      // To the half centimeter: the two upper doors are a centimeter off the middle line,
      // so a stack mirrored left for right would fail here.
      expect(Math.abs(door.x - at.x), `${across}`).toBeLessThan(0.006);
      expect(Math.abs(door.y - height), `${across}`).toBeLessThan(0.006);
      expect(Math.abs(door.z - at.z), `${across}`).toBeLessThan(0.012);
    }
    // No two constants claim one door.
    expect(new Set(HIVE_DOORS.map(([across, height]) => `${across} ${height}`)).size).toBe(5);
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
  /** Which way each body's long axis points in the world. */
  const yaws = (swarm: Bees) =>
    bees.map((i) => Math.atan2(swarm.matrices[i * 16 + 8]!, swarm.matrices[i * 16 + 10]!));

  it('draws one small body for each bee in a single mesh, where its pose puts it', () => {
    const hive = { x: 9.8, z: -7.9, rotation: Math.PI };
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

  it("brings each body about at a bee's pace, never in a single frame", () => {
    const hive = { x: 9.8, z: -7.9, rotation: Math.PI };
    const swarm = new Bees(scene, hive, 0);
    // The course a pose gives does reverse in a frame, where a flight slows to nothing.
    let sharpest = 0;
    for (const i of bees)
      for (let time = FRAME; time < 120; time += FRAME)
        sharpest = Math.max(
          sharpest,
          Math.abs(turn(beePose(i, time).heading - beePose(i, time - FRAME).heading)),
        );
    expect(sharpest).toBeGreaterThan(1);
    // What is drawn does not.
    let before = yaws(swarm);
    let most = 0;
    let off = 0;
    let frames = 0;
    for (let frame = 1; frame < 60 * 300; frame++) {
      const time = frame * FRAME;
      swarm.tick(time, false);
      const now = yaws(swarm);
      for (const i of bees) {
        most = Math.max(most, Math.abs(turn(now[i]! - before[i]!)));
        // And it is where its course says most of the time: along the way it is going.
        const course = turn(Math.PI - beePose(i, time).heading);
        if (Math.abs(turn(now[i]! - course)) > 0.3) off++;
        frames++;
      }
      before = now;
    }
    expect(most).toBeLessThanOrEqual(BEE_TURN * FRAME + 1e-4);
    expect(most).toBeGreaterThan(BEE_TURN * FRAME * 0.9);
    expect(off / frames).toBeLessThan(0.15);
    // After a pause the bodies are put straight where they belong, and under Reduce
    // motion each faces its door: in toward the lids, a little to one side.
    swarm.tick(900, false);
    for (const [i, yaw] of yaws(swarm).entries())
      expect(Math.abs(turn(yaw - (Math.PI - beePose(i, 900).heading)))).toBeLessThan(1e-5);
    swarm.tick(900.5, true);
    for (const [i, yaw] of yaws(swarm).entries()) {
      expect(Math.abs(turn(yaw - (Math.PI - beePose(i, 0, true).heading)))).toBeLessThan(1e-5);
      // The lids face south, so a bee looking in at them looks north, give or take.
      expect(Math.abs(turn(yaw))).toBeLessThan(0.6);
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

  it('closes the ground the stack stands on from end to end, where a save still loads', () => {
    const hive = hives[0]!;
    expect(decorFootprints(farm.decor)).toContainEqual({
      x: hive.x,
      z: hive.z,
      width: 1.4,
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
    expect(closed).toEqual(['9,-8', '10,-8']);
    // Every part of the model that stands on the ground is on one of them: the mud bench
    // from end to end, measured from the GLB and turned as the stack is.
    const feet = model.filter((v) => v.y < 0.03);
    expect(feet.length).toBeGreaterThanOrEqual(4);
    for (const foot of feet) {
      const at = beePlace(hive, { across: -foot.x, out: foot.z });
      expect(grid.walkable({ x: Math.round(at.x), z: Math.round(at.z) })).toBe(false);
    }
    expect(Math.max(...feet.map((v) => Math.abs(v.x)))).toBeGreaterThan(0.6);
    // And the whole stack, thatch and all, is within the length of the wall behind it.
    const wall = farm.obstacles.find((o) => Math.abs(o.x - hive.x) < 1.5 && o.z === -7)!;
    for (const v of model) {
      const at = beePlace(hive, { across: -v.x, out: v.z });
      expect(Math.abs(at.x - wall.x)).toBeLessThanOrEqual(wall.width / 2 + 0.02);
    }
    // Judged without the hives, as a save is, each cell is open ground.
    const own = new WalkGrid(farm.obstacles, farm.terrain, farm.bounds.min, farm.bounds.max);
    for (const x of [9, 10]) expect(own.walkable({ x, z: -8 }), `${x}`).toBe(true);
  });

  it('keeps its bees south of the wall, and beyond where the goats wander', () => {
    const hive = hives[0]!;
    const goats = regionWildlife('roadside-farm').filter((c) => c.asset === 'goat');
    expect(goats.length).toBeGreaterThan(1);
    const air = { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity };
    for (const i of bees)
      for (let time = 0; time < 300; time += 0.05) {
        const at = beePlace(hive, beePose(i, time));
        air.west = Math.min(air.west, at.x);
        air.east = Math.max(air.east, at.x);
        air.south = Math.min(air.south, at.z);
        air.north = Math.max(air.north, at.z);
      }
    expect(air.north).toBeLessThanOrEqual(hive.z - HIVE_FRONT + 1e-9);
    expect(air.south).toBeGreaterThanOrEqual(hive.z - BEE_RANGE.out);
    expect(hive.x - air.west).toBeLessThanOrEqual(BEE_RANGE.across);
    expect(air.east - hive.x).toBeLessThanOrEqual(BEE_RANGE.across);
    // A goat grazes anywhere within `roam` of where it is placed: none of that ground is
    // under the bees, with a goat's own half-length to spare.
    for (const goat of goats) {
      const nearest = Math.hypot(
        goat.x - Math.max(air.west, Math.min(air.east, goat.x)),
        goat.z - Math.max(air.south, Math.min(air.north, goat.z)),
      );
      expect(nearest - (goat.roam ?? 0), goat.id).toBeGreaterThan(0.2);
    }
  });

  it('answers Examine, and no other region has hives yet', () => {
    expect(sceneryExamine('beehive')).toEqual({
      name: 'Beehives',
      text: 'Clay hives under thatch. The bees take no notice of you.',
    });
    for (const region of EXPLORATION_REGIONS) {
      const decor = campaignLayout(region)?.decor ?? [];
      expect(decor.filter((d) => d.asset === 'beehive').length, region).toBe(
        region === 'roadside-farm' ? 1 : 0,
      );
    }
  });
});
