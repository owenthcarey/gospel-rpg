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
    // A minute of frames for each: the broken ones are gathered and checked once, which keeps
    // the sweep quick when the whole suite shares the machine.
    const broken: string[] = [];
    const check = (ok: boolean, i: number, frame: number, what: string) => {
      if (!ok) broken.push(`${i}@${frame}: ${what}`);
    };
    const near = (a: number, b: number) => Math.abs(a - b) < 5e-10;
    for (let i = 0; i < BUTTERFLIES; i++) {
      let sat = 0;
      let flew = 0;
      let before = butterflyPose(i, 0),
        pace = 0;
      for (let frame = 1; frame <= 60 * 60; frame++) {
        const pose = butterflyPose(i, frame / 60);
        check(Math.hypot(pose.dx, pose.dz) < 2, i, frame, 'strays from its flower');
        check(pose.height >= 0.2 - 1e-9 && pose.height < 0.95, i, frame, 'height');
        check(pose.lift > 0 && pose.lift < Math.PI / 2, i, frame, 'lift');
        check(pose.settled >= 0 && pose.settled <= 1, i, frame, 'settled');
        // No frame carries it further than a fast flutter could.
        check(
          Math.hypot(pose.dx - before.dx, pose.dz - before.dz) < 0.08 &&
            Math.abs(pose.height - before.height) < 0.05,
          i,
          frame,
          'jumps',
        );
        // It flew sideways down to its flower, having stopped dead in the air above it.
        const [x, z] = [pose.dx - before.dx, pose.dz - before.dz],
          goes = Math.hypot(x, z) * 60;
        if (frame > 1) check(Math.abs(goes - pace) < 0.16, i, frame, 'leaps in pace');
        pace = goes;
        if (goes > 0.2)
          check(Math.cos(Math.atan2(x, z) - pose.heading) > 0.9, i, frame, 'flies askew');
        check(Math.cos(pose.heading - before.heading) > 0.95, i, frame, 'snaps round');
        if (pose.settled === 1) {
          sat++;
          check(near(pose.dx, 0) && near(pose.dz, 0) && near(pose.height, 0.2), i, frame, 'sits');
          check(pose.lift > 0.3 && pose.lift < 1.4, i, frame, 'basks');
        }
        if (pose.settled === 0) flew++;
        before = pose;
      }
      // Each minute holds a few seconds of sitting and a good deal more of flying.
      expect(sat).toBeGreaterThan(60 * 4);
      expect(flew).toBeGreaterThan(60 * 30);
    }
    expect(broken.slice(0, 5)).toEqual([]);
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
