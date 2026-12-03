import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { Point } from '../../src/game/types';
import {
  BUTTERFLIES,
  Butterflies,
  butterflyHomes,
  butterflyPose,
} from '../../src/scene/environment/butterflies';
import { examinable } from '../../src/scene/interaction';

const meadow: Point[] = [];
for (let x = -20; x <= 20; x += 2.5) for (let z = -20; z <= 20; z += 2.5) meadow.push({ x, z });
const everywhere = () => true;

describe('butterflies', () => {
  it('keep to a few flowers that are in the region and well apart, the same every visit', () => {
    const homes = butterflyHomes(meadow, everywhere);
    expect(homes).toHaveLength(BUTTERFLIES);
    for (const home of homes) {
      expect(meadow).toContainEqual(home);
      for (const other of homes)
        if (other !== home)
          expect(Math.hypot(home.x - other.x, home.z - other.z)).toBeGreaterThanOrEqual(6);
    }
    // The order the scatter happens to list its flowers in makes no difference.
    expect(butterflyHomes([...meadow].reverse(), everywhere)).toEqual(homes);
    const east = butterflyHomes(meadow, (p) => p.x > 10);
    expect(east.length).toBeGreaterThan(0);
    for (const home of east) expect(home.x).toBeGreaterThan(10);
    expect(butterflyHomes(meadow, everywhere, 2)).toHaveLength(2);
    // A crowded patch keeps one; no flowers, or none in reach, keeps none.
    expect(
      butterflyHomes(
        [
          { x: 0, z: 0 },
          { x: 1, z: 1 },
          { x: 2, z: 0 },
        ],
        everywhere,
      ),
    ).toHaveLength(1);
    expect(butterflyHomes([], everywhere)).toEqual([]);
    expect(butterflyHomes(meadow, () => false)).toEqual([]);
  });

  it('wander by their flower, come down to sit on it and lift off again without a jump', () => {
    for (let i = 0; i < BUTTERFLIES; i++) {
      let sat = 0;
      let flew = 0;
      let before = butterflyPose(i, 0);
      for (let frame = 1; frame <= 60 * 60; frame++) {
        const pose = butterflyPose(i, frame / 60);
        expect(Math.hypot(pose.dx, pose.dz)).toBeLessThan(2);
        expect(pose.height).toBeGreaterThanOrEqual(0.2 - 1e-9);
        expect(pose.height).toBeLessThan(0.95);
        expect(pose.lift).toBeGreaterThan(0);
        expect(pose.lift).toBeLessThan(Math.PI / 2);
        expect(pose.settled).toBeGreaterThanOrEqual(0);
        expect(pose.settled).toBeLessThanOrEqual(1);
        // No frame carries it further than a fast flutter could.
        expect(Math.hypot(pose.dx - before.dx, pose.dz - before.dz)).toBeLessThan(0.08);
        expect(Math.abs(pose.height - before.height)).toBeLessThan(0.05);
        if (pose.settled === 1) {
          sat++;
          expect(pose.dx).toBeCloseTo(0, 9);
          expect(pose.dz).toBeCloseTo(0, 9);
          expect(pose.height).toBeCloseTo(0.2, 9);
          // It keeps the heading it came down on, and only basks.
          expect(pose.heading).toBeCloseTo(before.heading, 9);
          expect(pose.lift).toBeGreaterThan(0.3);
          expect(pose.lift).toBeLessThan(1.4);
        }
        if (pose.settled === 0) flew++;
        before = pose;
      }
      // Each minute holds a few seconds of sitting and a good deal more of flying.
      expect(sat).toBeGreaterThan(60 * 4);
      expect(flew).toBeGreaterThan(60 * 30);
    }
    // They do not move as one.
    expect(butterflyPose(0, 5)).not.toEqual(butterflyPose(1, 5));
    expect(butterflyPose(2, 7.5)).toEqual(butterflyPose(2, 7.5));
  });

  it('sit still on their flowers for Reduce motion', () => {
    for (let i = 0; i < BUTTERFLIES; i++) {
      const pose = butterflyPose(i, 3, true);
      expect(pose).toEqual(butterflyPose(i, 40, true));
      expect(pose).toMatchObject({ dx: 0, dz: 0, height: 0.2, settled: 1 });
    }
  });

  describe('in the scene', () => {
    let engine: NullEngine;
    let scene: Scene;
    beforeEach(() => {
      engine = new NullEngine();
      scene = new Scene(engine);
    });
    afterEach(() => engine.dispose());
    it('draws two wings each in one mesh and keeps an undrawn Examine target on every one', () => {
      const homes = [
        { x: 2, z: 3 },
        { x: -8, z: 5 },
        { x: 10, z: -9 },
      ];
      const flock = new Butterflies(scene, homes, (p) => p.x * 0.01);
      expect(flock.count).toBe(3);
      expect(flock.mesh.thinInstanceCount).toBe(6);
      expect(flock.mesh.isPickable).toBe(false);
      expect(flock.mesh.isEnabled()).toBe(true);
      expect(flock.targets).toHaveLength(3);
      for (const target of flock.targets) {
        expect(target.isVisible).toBe(false);
        expect(examinable(target)?.name).toBe('Butterfly');
      }
      flock.tick(4.2, false);
      const aloft = flock.targets.map((target) => target.position.clone());
      homes.forEach((home, i) => {
        const pose = butterflyPose(i, 4.2);
        expect(aloft[i]!.x).toBeCloseTo(home.x + pose.dx, 9);
        expect(aloft[i]!.z).toBeCloseTo(home.z + pose.dz, 9);
        // It rides the ground under where it is, not under its flower.
        expect(aloft[i]!.y).toBeCloseTo((home.x + pose.dx) * 0.01 + pose.height, 9);
      });
      // The two wings of one butterfly share its place and mirror each other.
      const matrices = flock.mesh.thinInstanceGetWorldMatrices();
      expect(matrices[0]!.getTranslation().equalsWithEpsilon(aloft[0]!, 1e-5)).toBe(true);
      expect(matrices[1]!.getTranslation().equalsWithEpsilon(aloft[0]!, 1e-5)).toBe(true);
      expect(matrices[0]!.determinant() * matrices[1]!.determinant()).toBeLessThan(0);
      flock.tick(4.2, true);
      homes.forEach((home, i) => {
        expect(flock.targets[i]!.position.x).toBe(home.x);
        expect(flock.targets[i]!.position.z).toBe(home.z);
        expect(flock.targets[i]!.position.y).toBeCloseTo(home.x * 0.01 + 0.2, 9);
      });
      flock.dispose();
      expect(scene.getMeshByName('butterflies')).toBeNull();
      expect(scene.getMeshByName('butterfly-target-0')).toBeNull();
    });
    it('is simply absent from a region without flowers', () => {
      const none = new Butterflies(scene, [], () => 0);
      expect(none.count).toBe(0);
      expect(none.mesh.isEnabled()).toBe(false);
      none.tick(1, false);
      none.dispose();
    });
  });
});
