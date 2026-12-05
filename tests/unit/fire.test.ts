import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { campaignLayout, layoutObstacles } from '../../src/content/campaign/layouts';
import { neighborhoodPlaces } from '../../src/content/campaign/places';
import { explorationAssets } from '../../src/content/inventories';
import { sceneryExamine } from '../../src/content/scenery-examine';
import { newGame } from '../../src/game/types';
import { bakehouseLayout, houseLayout } from '../../src/content/campaign/layouts';
import {
  FLAMES,
  Fire,
  GLOW_REACH,
  flamePose,
  glowStrength,
  lampWick,
  mouthOffset,
  ovenMouth,
} from '../../src/scene/environment/fire';

describe('a burning fire', () => {
  it('keeps every tongue alight, within the ring of stones and never still for long', () => {
    for (let i = 0; i < FLAMES; i++) {
      let lowest = Infinity;
      let highest = 0;
      let before = flamePose(i, 0);
      for (let frame = 1; frame <= 60 * 60; frame++) {
        const pose = flamePose(i, frame / 60);
        // Always a flame, never taller than a seated person, and standing over the logs.
        expect(pose.height).toBeGreaterThan(0.2);
        expect(pose.height).toBeLessThan(0.9);
        expect(pose.width).toBeGreaterThan(0.1);
        expect(pose.width).toBeLessThan(0.32);
        expect(Math.hypot(pose.dx, pose.dz)).toBeLessThan(0.2);
        expect(Math.abs(pose.lean)).toBeLessThan(0.2);
        // It licks up and down smoothly: no frame jumps.
        expect(Math.abs(pose.height - before.height)).toBeLessThan(0.03);
        expect(pose.dx).toBe(before.dx);
        expect(pose.dz).toBe(before.dz);
        lowest = Math.min(lowest, pose.height);
        highest = Math.max(highest, pose.height);
        before = pose;
      }
      expect(highest - lowest).toBeGreaterThan(0.12);
    }
    // The yellow heart stands taller and narrower than the orange round it.
    expect(flamePose(4, 0, true).height).toBeGreaterThan(flamePose(0, 0, true).height);
    expect(flamePose(4, 0, true).width).toBeLessThan(flamePose(0, 0, true).width);
    // No two tongues move as one, and the same moment always looks the same.
    expect(flamePose(0, 3.3).height).not.toBeCloseTo(flamePose(1, 3.3).height, 3);
    expect(flamePose(2, 7.7)).toEqual(flamePose(2, 7.7));
  });

  it('holds one pose and one brightness under Reduce motion', () => {
    for (let i = 0; i < FLAMES; i++) {
      expect(flamePose(i, 12.3, true)).toEqual(flamePose(i, 99, true));
      expect(flamePose(i, 5, true).lean).toBe(0);
    }
    expect(glowStrength(4, true)).toBe(glowStrength(40, true));
  });

  it('wavers its light without ever going dark or flashing', () => {
    let before = glowStrength(0);
    let lowest = 1;
    let highest = 0;
    for (let frame = 1; frame <= 60 * 60; frame++) {
      const now = glowStrength(frame / 60);
      expect(now).toBeGreaterThanOrEqual(0.6);
      expect(now).toBeLessThanOrEqual(1);
      expect(Math.abs(now - before)).toBeLessThan(0.05);
      lowest = Math.min(lowest, now);
      highest = Math.max(highest, now);
      before = now;
    }
    expect(highest - lowest).toBeGreaterThan(0.2);
  });
});

describe('the fire in the scene', () => {
  let engine: NullEngine;
  let scene: Scene;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => engine.dispose());

  it('draws its flames in one submission over the stones and lays its light on the ground', () => {
    const fire = new Fire(scene, { x: -1.5, z: 8.5 }, 0.2);
    expect(fire.flames.thinInstanceCount).toBe(FLAMES);
    expect(fire.flames.isPickable).toBe(false);
    expect(fire.glow.isPickable).toBe(false);
    expect(fire.glow.position.asArray()).toEqual([-1.5, 0.2 + 0.03, 8.5]);
    expect(fire.glow.getBoundingInfo().boundingBox.maximum.x).toBeCloseTo(GLOW_REACH, 6);
    // Unlit, so it burns through the evening instead of dimming with it.
    expect(fire.flames.material).toMatchObject({ disableLighting: true });
    expect(fire.glow.material).toMatchObject({ disableLighting: true, disableDepthWrite: true });
    const read = () =>
      Array.from({ length: FLAMES }, (_, i) => [...fire.matrices.slice(i * 16, i * 16 + 16)]);
    const first = read();
    for (const matrix of first) {
      // Each tongue stands over the hearth, just above the ash.
      expect(Math.hypot(matrix[12]! + 1.5, matrix[14]! - 8.5)).toBeLessThan(0.2);
      expect(matrix[13]).toBeCloseTo(0.27, 6);
    }
    fire.tick(1.7, false);
    expect(read()).not.toEqual(first);
    expect(fire.glow.visibility).toBeCloseTo(glowStrength(1.7), 9);
    fire.tick(1.7, true);
    const held = read();
    fire.tick(9.2, true);
    expect(read()).toEqual(held);
    expect(fire.glow.visibility).toBe(glowStrength(0, true));
    fire.dispose();
    expect(fire.flames.isDisposed()).toBe(true);
    expect(fire.glow.isDisposed()).toBe(true);
  });

  it('paints a small fire flat across the mouth of the bakehouse oven', () => {
    const oven = bakehouseLayout.decor.find((d) => d.asset === 'oven')!;
    const mouth = ovenMouth(oven);
    // The mouth faces the room, on the face of the oven and not inside the clay.
    expect(mouth.x).toBeCloseTo(oven.x, 6);
    expect(mouth.z).toBeLessThan(oven.z - 0.8);
    expect(oven.z - mouth.z).toBeLessThan(0.83);
    expect(ovenMouth({ x: 2, z: 3 })).toEqual({ x: 2, z: 3 + 0.815 });
    expect(ovenMouth({ x: 2, z: 3, rotation: Math.PI / 2 }).x).toBeCloseTo(2.815, 6);
    const facing = oven.rotation!;
    const fire = new Fire(scene, mouth, 0.3, {
      size: 0.55,
      reach: 1,
      floor: 0.14,
      facing,
      thrown: 0.45,
      flat: true,
    });
    // Its light is thrown out of the mouth onto the hearth stone, and none of it up the wall.
    expect(fire.glow.position.x).toBeCloseTo(mouth.x, 6);
    expect(fire.glow.position.y).toBeCloseTo(0.14 + 0.03, 6);
    expect(fire.glow.position.z).toBeCloseTo(mouth.z - 0.45, 6);
    expect(fire.glow.getBoundingInfo().boundingBox.maximum.x).toBeCloseTo(1, 6);
    for (const time of [0, 0.9, 2.3, 7.1]) {
      fire.tick(time, false);
      for (let i = 0; i < FLAMES; i++) {
        const m = fire.matrices.slice(i * 16, i * 16 + 16);
        const pose = flamePose(i, time);
        // Every tongue stands within the dark opening: 0.56 m wide and 0.65 m tall.
        const foot = pose.width * 0.55;
        expect(Math.abs(m[12]! - mouth.x) + foot / 2).toBeLessThan(0.28);
        expect(m[13]).toBeCloseTo(0.3, 6);
        expect(0.3 + pose.height * 0.55).toBeLessThan(0.875);
        // Just proud of the mouth and never inside the room.
        expect(mouth.z - m[14]!).toBeGreaterThan(0);
        expect(mouth.z - m[14]!).toBeLessThan(0.02);
        // Flat: thin from front to back, as tall and broad as the tongue is.
        expect(Math.hypot(m[8]!, m[9]!, m[10]!)).toBeCloseTo(0.004, 9);
        expect(Math.hypot(m[4]!, m[5]!, m[6]!)).toBeCloseTo(pose.height * 0.55, 6);
        expect(Math.hypot(m[0]!, m[1]!, m[2]!)).toBeCloseTo(foot, 6);
        // It sways across the opening, never out of its plane.
        expect(m[6]).toBeCloseTo(0, 9);
      }
    }
    // The yellow stands in front of the orange, so neither flickers through the other.
    expect(mouthOffset(3).out).toBeGreaterThan(mouthOffset(2).out);
    expect(new Set([0, 1, 2, 3, 4].map((i) => mouthOffset(i).out)).size).toBe(5);
    fire.tick(3, true);
    const held = [...fire.matrices];
    fire.tick(8, true);
    expect([...fire.matrices]).toEqual(held);
    expect(sceneryExamine('oven')?.text).toContain('fire');
    fire.dispose();
  });

  it('lights a lamp on its stand by the far wall of the gathering house', () => {
    const lamps = houseLayout.decor.filter((d) => d.asset === 'lampstand');
    expect(lamps).toHaveLength(1);
    const [lamp] = lamps;
    // Against a wall, off the floor people cross, with an obstacle on it.
    expect(houseLayout.terrain(lamp!)).toBe(true);
    expect(Math.min(6 - Math.abs(lamp!.x), 6 - lamp!.z)).toBeLessThan(1.2);
    expect(lamp!.blocks!.width).toBeLessThanOrEqual(0.8);
    expect(
      layoutObstacles({ ...newGame(), region: 'gathering-house' }).some(
        (o) => o.x === lamp!.x && o.z === lamp!.z && o.width === lamp!.blocks!.width,
      ),
    ).toBe(true);
    // The nozzle is turned to the room: the wick is nearer the middle than the stand is.
    const wick = lampWick(lamp!);
    expect(Math.hypot(wick.x - lamp!.x, wick.z - lamp!.z)).toBeCloseTo(0.115, 6);
    expect(Math.hypot(wick.x, wick.z)).toBeLessThan(Math.hypot(lamp!.x, lamp!.z) - 0.1);
    const shape = { size: 0.22, reach: 1.45, floor: 0, facing: lamp!.rotation!, thrown: 0.9 };
    const fire = new Fire(scene, wick, 1.03, shape);
    // One small flame over the wick, no bigger than a hand.
    for (let i = 0; i < FLAMES; i++) {
      const m = fire.matrices.slice(i * 16, i * 16 + 16);
      expect(Math.hypot(m[12]! - wick.x, m[14]! - wick.z)).toBeLessThan(0.04);
      expect(m[13]).toBeGreaterThan(1.03);
      expect(m[13]).toBeLessThan(1.06);
      expect(Math.hypot(m[4]!, m[5]!, m[6]!)).toBeLessThan(0.18);
    }
    // Its light pools on the floor before it and stops at the walls, 5.85 m from the middle.
    const pool = fire.glow.position;
    expect(pool.y).toBeCloseTo(0.03, 6);
    for (const along of [pool.x, pool.z]) expect(Math.abs(along) + shape.reach).toBeLessThan(5.85);
    expect(Math.hypot(pool.x - wick.x, pool.z - wick.z)).toBeCloseTo(0.9, 6);
    expect(explorationAssets('gathering-house')).toContain('lampstand');
    expect(explorationAssets('bakehouse')).not.toContain('lampstand');
    expect(sceneryExamine('lampstand')?.name).toBe('Lamp');
    // A room's camera starts 0.45 rad round from the door. A marker hung as high as the roof
    // beams covers whatever stands up to four meters behind it on screen and takes its
    // clicks, so no place is in front of the lamp and within a meter of its line.
    const view = { x: Math.sin(0.45), z: Math.cos(0.45) };
    for (const place of neighborhoodPlaces['gathering-house']) {
      const behind = (lamp!.x - place.x) * view.x + (lamp!.z - place.z) * view.z;
      const aside = Math.abs((lamp!.x - place.x) * view.z - (lamp!.z - place.z) * view.x);
      expect(behind > 0 && behind < 4 && aside < 1, place.id).toBe(false);
    }
    // The far corner, where the lamp first stood, fails this: it is behind the roof beams.
    const beams = neighborhoodPlaces['gathering-house'].find((p) => p.id === 'beam-note')!;
    expect((5 - beams.x) * view.x + (5 - beams.z) * view.z).toBeLessThan(4);
    expect(Math.abs((5 - beams.x) * view.z - (5 - beams.z) * view.x)).toBeLessThan(1);
    fire.dispose();
  });

  it('burns in the evening cove, on closed ground with room to walk round it', () => {
    const cove = campaignLayout('sheltered-cove')!;
    const fires = cove.decor.filter((d) => d.asset === 'campfire');
    expect(fires).toHaveLength(1);
    const [fire] = fires;
    // Nobody walks through it: an obstacle sits exactly on it.
    expect(fire!.blocks!.width).toBeGreaterThanOrEqual(1);
    expect(fire!.blocks!.width).toBeLessThanOrEqual(1.6);
    expect(
      layoutObstacles({ ...newGame(), region: 'sheltered-cove' }).some(
        (o) => o.x === fire!.x && o.z === fire!.z && o.width === fire!.blocks!.width,
      ),
    ).toBe(true);
    // And it is off every path.
    for (const [a, b, width] of cove.paths) {
      const along = { x: b.x - a.x, z: b.z - a.z };
      const t = Math.max(
        0,
        Math.min(
          1,
          ((fire!.x - a.x) * along.x + (fire!.z - a.z) * along.z) / (along.x ** 2 + along.z ** 2),
        ),
      );
      const gap = Math.hypot(fire!.x - (a.x + along.x * t), fire!.z - (a.z + along.z * t));
      expect(gap).toBeGreaterThan(width / 2 + 1.5);
    }
    expect(explorationAssets('sheltered-cove')).toContain('campfire');
    expect(explorationAssets('reed-landing')).not.toContain('campfire');
    expect(sceneryExamine('campfire')?.name).toBe('Fire');
  });
});
