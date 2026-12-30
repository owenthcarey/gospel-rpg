import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { Actor } from '../../src/scene/actors/actor';
import { AssetLibrary } from '../../src/scene/assets';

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
 * Setting off at a run, the traveler was tipped into the lean whole in the first frame, before the
 * legs had begun to move, and the hands jumped some seventeen centimeters with it.
 */
it('leans into a run as the legs take it up, and straightens as they stop', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const library = new AssetLibrary(scene);
  await library.load(['traveler'], () => {});
  const actor = new Actor(library.instantiate('traveler', 'runner'), true);
  const head = () =>
    Vector3.TransformCoordinates(
      new Vector3(0, 0.2, 0),
      actor.model.socket('head').computeWorldMatrix(true),
    );
  const frame = 1 / 60;
  for (let i = 0; i < 30; i++) actor.sample('Idle', frame);
  const upright = head();
  let last = upright;
  const film = (clip: 'Idle' | 'Walk', speed: number, frames: number) => {
    let most = 0;
    for (let i = 0; i < frames; i++) {
      actor.setStrideSpeed(speed);
      actor.sample(clip, frame);
      const now = head();
      most = Math.max(most, Vector3.Distance(now, last));
      last = now;
    }
    return most;
  };
  expect(film('Walk', 5.85, 40)).toBeLessThan(0.04);
  // He does lean: his head is well forward of where it was.
  expect(Math.abs(last.z - upright.z)).toBeGreaterThan(0.1);
  expect(film('Idle', 0, 40)).toBeLessThan(0.04);
  expect(Math.abs(last.z - upright.z)).toBeLessThan(0.02);
  engine.dispose();
});
