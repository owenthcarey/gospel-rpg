import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { AssetLibrary } from '../../src/scene/assets';
import { Actor } from '../../src/scene/actors/actor';
import { posedVertices } from '../helpers/posed-geometry';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    LoadAssetContainerAsync: (
      source: string,
      scene: import('@babylonjs/core/scene').Scene,
      options?: import('@babylonjs/core/Loading/sceneLoader').LoadAssetContainerOptions,
    ) =>
      actual.LoadAssetContainerAsync(
        new Uint8Array(readFileSync('public/assets/models/' + source.split('/').at(-1))),
        scene,
        { ...options, pluginExtension: '.glb' },
      ),
  };
});

/**
 * Mark 4:39, Mark 2:12 and Luke 7:15: Jesus rises from the cushion, one man from his mat and
 * another from his bier. The first two tipped upright on their heels like planks.
 */
describe('Getting up from where he lay', () => {
  it.each(['jesus', 'healed_man', 'young_man'] as const)(
    '%s sits up, then stands over his feet',
    async (id) => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const library = new AssetLibrary(scene);
      await library.load([id], () => {});
      const actor = new Actor(library.instantiate(id, 'riser'));
      // He is up two-thirds of the way through the clip.
      const at = (share: number) => {
        actor.sampleAt('Rise', share * (2 / 3));
        const middle = (joint: string) => {
          const points = posedVertices(actor.root, joint);
          return {
            y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
            z: points.reduce((sum, p) => sum + p.z, 0) / points.length,
          };
        };
        const shins = [...posedVertices(actor.root, 'leg_left')];
        return {
          head: middle('head'),
          body: middle('body'),
          thigh: actor.model.socket('thigh_left').getAbsolutePosition().clone(),
          sole: Math.min(...shins.map((p) => p.y)),
          foot: middle('leg_left'),
        };
      };
      const lying = at(0);
      expect(Math.abs(lying.head.y - lying.body.y)).toBeLessThan(0.15);
      // Sat up, his hips are where they lay, on the ground, with his head above them.
      const sitting = at(0.42);
      expect(Math.abs(sitting.thigh.z - lying.thigh.z)).toBeLessThan(0.05);
      expect(sitting.thigh.y).toBeLessThan(0.2);
      expect(sitting.head.y - sitting.thigh.y).toBeGreaterThan(0.6);
      expect(Math.abs(sitting.head.z - sitting.thigh.z)).toBeLessThan(0.15);
      // Then crouched over his feet, which have hardly moved.
      const crouched = at(0.78);
      expect(crouched.thigh.y).toBeGreaterThan(0.3);
      expect(crouched.thigh.y).toBeLessThan(0.75);
      const standing = at(1);
      expect(standing.thigh.y).toBeCloseTo(0.85, 1);
      for (const share of [0.42, 0.55, 0.7, 0.85, 1])
        expect(Math.abs(at(share).foot.z - standing.foot.z), `${share}`).toBeLessThan(0.25);
      expect(Math.abs(standing.head.z - standing.foot.z)).toBeLessThan(0.15);
      // No jerk between frames anywhere on the way.
      let last = lying;
      for (let share = 0.025; share <= 1.0001; share += 0.025) {
        const now = at(share);
        expect(
          Math.hypot(now.head.y - last.head.y, now.head.z - last.head.z),
          share.toFixed(3),
        ).toBeLessThan(0.15);
        last = now;
      }
      library.dispose();
      scene.dispose();
      engine.dispose();
    },
  );
});
