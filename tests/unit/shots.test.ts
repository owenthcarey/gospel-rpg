import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, describe, expect, it } from 'vitest';
import type { CameraPose } from '../../src/scene/presentation/framing';
import { ShotDirector } from '../../src/scene/presentation/shots';

let engine: NullEngine;
afterEach(() => engine.dispose());

const pose = (x: number, radius = 18): CameraPose => ({
  target: new Vector3(x, 0.6, 1),
  alpha: -0.8,
  beta: 0.85,
  radius,
});
function studio() {
  engine = new NullEngine();
  const camera = new ArcRotateCamera('shots', 0, 1, 10, Vector3.Zero(), new Scene(engine));
  const shots = new ShotDirector(camera);
  const eye = () => {
    const { alpha, beta, radius, target } = camera;
    return target.add(
      new Vector3(
        radius * Math.cos(alpha) * Math.sin(beta),
        radius * Math.cos(beta),
        radius * Math.sin(alpha) * Math.sin(beta),
      ),
    );
  };
  return { camera, shots, eye };
}

/**
 * A held view breathes, and in the storm it is shaken. Each new scene started its move from the
 * view as shaken and shook that again, so the picture hopped as the reader went on.
 */
describe('moving from one framed view to the next', () => {
  it.each([
    ['a calm view', 0],
    ['the storm', 1],
  ])('begins from the very picture that was held: %s', (_, shake) => {
    const { shots, eye } = studio();
    const motion = { running: true, reduced: false, shake };
    shots.shot('one', pose(0));
    // Read on at every stage of the breath.
    for (let turn = 0; turn < 12; turn++) {
      for (let k = 0; k < 130 + turn * 37; k++) shots.tick(1 / 60, motion);
      const held = eye();
      shots.shot('shot ' + turn, pose(turn % 2 ? 0 : 4));
      shots.tick(1 / 60, motion);
      expect(Vector3.Distance(eye(), held), `${turn}`).toBeLessThan(0.02);
    }
  });

  it('comes to a destination moved on the way without a lurch, and lies there exactly', () => {
    const { camera, shots, eye } = studio();
    const motion = { running: true, reduced: false, drift: 0 };
    shots.shot('one', pose(0));
    shots.tick(1 / 60, motion);
    shots.shot('two', pose(4));
    for (let k = 0; k < 90; k++) shots.tick(1 / 60, motion);
    let last = eye();
    shots.tick(1 / 60, motion);
    const pace = Vector3.Distance(eye(), last);
    last = eye();
    // The panel beside it grows a line taller.
    shots.shot('two', pose(4.6, 19));
    shots.tick(1 / 60, motion);
    expect(Vector3.Distance(eye(), last)).toBeLessThan(pace + 0.02);
    for (let k = 0; k < 240; k++) shots.tick(1 / 60, motion);
    expect(camera.target.x).toBeCloseTo(4.6, 2);
    expect(camera.radius).toBeCloseTo(19, 2);
    // Held, it follows a resized panel at once.
    shots.shot('two', pose(5));
    shots.tick(1 / 60, motion);
    expect(camera.target.x).toBeCloseTo(5, 2);
  });
});
