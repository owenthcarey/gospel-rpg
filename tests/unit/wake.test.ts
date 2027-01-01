import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Wake, strokeAt } from '../../src/scene/environment/wake';

describe('the wake of a boat', () => {
  let engine: NullEngine, scene: Scene, wake: Wake;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
    wake = new Wake(scene, 0);
  });
  afterEach(() => engine.dispose());
  const at = () => {
    const { matrices } = wake as unknown as { matrices: Float32Array };
    return Array.from({ length: wake.mesh.thinInstanceCount }, (_, i) =>
      Vector3.FromArray(matrices, i * 16 + 12),
    );
  };
  /** Rowed so many meters a second toward +z for so long. */
  const row = (pace: number, seconds: number, from = 0, heading = 0) => {
    for (let t = 1; t <= Math.round(seconds * 60); t++)
      wake.tick({ x: 0, z: from + (pace * t) / 60 }, heading, 1 / 60);
    return from + pace * seconds;
  };

  it('parts to either side behind the stern, stays where the boat passed, and fades', () => {
    const bow = row(3, 2);
    const strokes = at();
    expect(strokes.length).toBeGreaterThan(10);
    expect(strokes.filter(({ x }) => x < 0)).toHaveLength(strokes.length / 2);
    for (const { x, z } of strokes) {
      expect(Math.abs(x)).toBeGreaterThan(0.5);
      expect(z).toBeLessThan(bow - 1.2);
    }
    // The farther back, the wider they have parted.
    const [oldest, newest] = [strokes[1]!, strokes.at(-1)!];
    expect(oldest.z).toBeLessThan(newest.z);
    expect(oldest.x).toBeGreaterThan(newest.x + 0.2);
    // The boat lies still, and they do not come after it.
    const lay = at().at(-1)!;
    wake.tick({ x: 0, z: bow }, 0, 1 / 60);
    expect(Vector3.Distance(at().at(-1)!, lay)).toBeLessThan(0.02);
    for (let i = 0; i < 200; i++) wake.tick({ x: 0, z: bow }, 0, 1 / 60);
    expect(wake.mesh.thinInstanceCount).toBe(0);
    expect(wake.mesh.isEnabled()).toBe(false);
  });

  it('thins away without a leap from one frame to the next', () => {
    let last = strokeAt(0);
    expect(last.width).toBe(0);
    for (let age = 1 / 60; age < 3; age += 1 / 60) {
      const now = strokeAt(age);
      expect(Math.abs(now.width - last.width)).toBeLessThan(0.012);
      expect(now.aside).toBeGreaterThan(last.aside);
      last = now;
    }
    expect(last.width).toBe(0);
  });

  it('leaves none behind a boat that drifts, comes round or is set down elsewhere', () => {
    row(0.3, 4);
    expect(wake.mesh.thinInstanceCount).toBe(0);
    for (let i = 0; i < 60; i++) wake.tick({ x: 0, z: 1.2 }, i / 10, 1 / 60);
    expect(wake.mesh.thinInstanceCount).toBe(0);
    row(3, 1, 1.2);
    expect(wake.mesh.thinInstanceCount).toBeGreaterThan(0);
    wake.tick({ x: 20, z: -9 }, 0, 1 / 60);
    expect(wake.mesh.thinInstanceCount).toBe(0);
  });

  it('follows the bow of a boat going astern', () => {
    const stern = row(3, 1, 0, Math.PI);
    for (const { z } of at()) expect(z).toBeLessThan(stern - 1.2);
  });
});
