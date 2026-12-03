import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { explorationAssets } from '../../src/content/inventories';
import { sceneryExamine } from '../../src/content/scenery-examine';
import {
  FLAMES,
  Fire,
  GLOW_REACH,
  flamePose,
  glowStrength,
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

  it('burns in the evening cove, on closed ground with room to walk round it', () => {
    const cove = campaignLayout('sheltered-cove')!;
    const fires = cove.decor.filter((d) => d.asset === 'campfire');
    expect(fires).toHaveLength(1);
    const [fire] = fires;
    // Nobody walks through it: an obstacle sits exactly on it.
    expect(
      cove.obstacles.some(
        (o) => 'width' in o && o.x === fire!.x && o.z === fire!.z && o.width >= 1 && o.width <= 1.6,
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
