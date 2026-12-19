import { describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Viewport } from '@babylonjs/core/Maths/math.viewport';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Atmosphere, DROP_SPAN, dropScale } from '../../src/scene/environment/atmosphere';
import { environmentFor, stormProfile } from '../../src/content/environment';
import { Ray } from '@babylonjs/core/Culling/ray';
import { examinable } from '../../src/scene/interaction';
import { SPARROW_EXAMINE, sceneryExaminations } from '../../src/content/scenery-examine';

function studio(width = 1280, height = 720, completeRawSprite = false) {
  const engine = new NullEngine({
    renderWidth: width,
    renderHeight: height,
    textureSize: 256,
    deterministicLockstep: false,
    lockstepMaxSteps: 4,
  });
  if (completeRawSprite) {
    const createRawTexture = engine.createRawTexture.bind(engine);
    engine.createRawTexture = (...args: Parameters<NullEngine['createRawTexture']>) => {
      expect(args[0]).toBeInstanceOf(Uint8Array);
      expect(args[0]?.byteLength).toBe(1024);
      expect(args.slice(1, 5)).toEqual([16, 16, 5, false]);
      const texture = createRawTexture(...args);
      expect([texture.width, texture.height, texture.format]).toEqual([16, 16, 5]);
      // NullEngine omits the raw upload completion recorded by the WebGL factory.
      texture.isReady = true;
      return texture;
    };
  }
  const scene = new Scene(engine);
  const camera = new ArcRotateCamera('flock-test', 0, 0.78, 33, Vector3.Zero(), scene);
  camera.fov = 0.7;
  camera.minZ = 0.2;
  const atmosphere = new Atmosphere(scene, environmentFor('capernaum'));
  atmosphere.setFocus(Vector3.Zero());
  atmosphere.tick(0, true);
  scene.render();
  const flock = scene.getMeshByName('flock-gulls')!;
  return { engine, scene, camera, atmosphere, flock };
}

async function withParticles(
  region: 'galilean-road' | 'nain-gate' | 'gathering-house' | 'bakehouse',
  smoke: boolean,
  review: (view: {
    scene: Scene;
    atmosphere: Atmosphere;
    systems: ParticleSystem[];
    draw: (frames: number, running?: boolean) => void;
  }) => void,
) {
  const { engine, scene, atmosphere } = studio(1280, 720, true);
  try {
    // This public Scene option fixes its animation ratio without changing particle state.
    scene.useConstantAnimationDeltaTime = true;
    atmosphere.setProfile(environmentFor(region));
    if (smoke) atmosphere.addSmoke(new Vector3(-3, 1.25, 4.7), 0.7);
    await scene.whenReadyAsync();
    const systems = scene.particleSystems.filter(
      (system): system is ParticleSystem =>
        system instanceof ParticleSystem &&
        (system.name.startsWith('ambient-') || system.name === 'hearth-smoke'),
    );
    expect(systems.map((system) => system.name).sort()).toEqual(
      [
        region === 'galilean-road' || region === 'nain-gate' ? 'ambient-insects' : 'ambient-motes',
        ...(smoke ? ['hearth-smoke'] : []),
      ].sort(),
    );
    const draw = (frames: number, running = true) => {
      for (let frame = 0; frame < frames; frame++) {
        atmosphere.tick(0.016, running);
        scene.render();
      }
    };
    draw(1);
    for (const system of systems) {
      expect(system.isReady()).toBe(true);
      expect(
        system.getActiveCount(),
        system.name + ': real live particles before Settings',
      ).toBeGreaterThan(0);
    }
    const owned = [...scene.particleSystems];
    review({ scene, atmosphere, systems, draw });
    expect(scene.particleSystems.length).toBe(owned.length);
    expect(scene.particleSystems.every((system, i) => system === owned[i])).toBe(true);
  } finally {
    atmosphere.dispose();
    engine.dispose();
  }
}

describe('ambient bird silhouettes', () => {
  it.each([
    [1280, 720],
    [607, 740],
    [390, 844],
  ])('keeps nearby birds small across camera angles and zoom at %i × %i', (width, height) => {
    const { engine, scene, camera, atmosphere, flock } = studio(width, height);
    try {
      const viewport = new Viewport(0, 0, width, height);
      const scale = Math.max(1, 0.9 / (width / height));
      let largest = 0;
      let visible = 0;
      for (const radius of [16, 33, 46]) {
        camera.radius = radius * scale;
        for (const beta of [0.42, 0.78, 1.32]) {
          camera.beta = beta;
          for (let sample = 0; sample < 120; sample++) {
            for (let angle = 0; angle < 12; angle++) {
              camera.alpha = (angle * Math.PI) / 6;
              atmosphere.tick(angle === 0 ? 0.5 : 0, true);
              scene.render();
              const view = camera.getViewMatrix(true);
              const transform = view.multiply(camera.getProjectionMatrix(true));
              const positions = flock.getVerticesData('position')!;
              for (let bird = 0; bird < 7; bird++) {
                const points = Array.from({ length: 5 }, (_, vertex) => {
                  const point = Vector3.FromArray(positions, (bird * 5 + vertex) * 3);
                  return {
                    screen: Vector3.Project(point, Matrix.IdentityReadOnly, transform, viewport),
                    depth: Vector3.TransformCoordinates(point, view).z,
                  };
                });
                const center = points[4]!;
                if (
                  center.depth <= camera.minZ ||
                  center.screen.x < 0 ||
                  center.screen.x > width ||
                  center.screen.y < 0 ||
                  center.screen.y > height
                )
                  continue;
                visible++;
                const xs = points.map((point) => point.screen.x);
                const ys = points.map((point) => point.screen.y);
                const span = Math.max(
                  Math.max(...xs) - Math.min(...xs),
                  Math.max(...ys) - Math.min(...ys),
                );
                largest = Math.max(largest, span / Math.min(width, height));
              }
            }
          }
        }
      }
      expect(visible).toBeGreaterThan(100);
      expect(largest).toBeLessThanOrEqual(0.035);
      expect(flock.getTotalVertices()).toBe(35);
      expect(flock.getTotalIndices()).toBe(84);
      expect(flock.isPickable).toBe(false);
    } finally {
      atmosphere.dispose();
      engine.dispose();
    }
  });

  it.each([
    [1280, 720],
    [607, 740],
    [390, 844],
  ])('keeps the silhouette limit after queued camera motion at %i × %i', (width, height) => {
    const { engine, scene, camera, atmosphere, flock } = studio(width, height);
    try {
      camera.inertia = 0.72;
      camera.lowerBetaLimit = 0.42;
      camera.upperBetaLimit = 1.32;
      const scale = Math.max(1, 0.9 / (width / height));
      camera.lowerRadiusLimit = 16 * scale;
      camera.upperRadiusLimit = 46 * scale;
      const viewport = new Viewport(0, 0, width, height);
      let largest = 0;
      let visible = 0;
      for (let sample = 0; sample < 90; sample++) {
        for (const radius of [16, 24, 33, 46]) {
          for (const beta of [0.42, 0.78, 1.32]) {
            for (let angle = 0; angle < 24; angle++) {
              const alpha = (angle * Math.PI) / 12;
              camera.alpha = alpha;
              camera.beta = beta;
              camera.radius = radius * scale;
              const rotation = (sample % 2 ? 1 : -1) * 0.2;
              camera.inertialAlphaOffset = rotation;
              camera.inertialBetaOffset = (sample % 3 ? 1 : -1) * 0.08;
              camera.inertialRadiusOffset = (sample % 2 ? 1 : -1) * 3 * scale;
              atmosphere.tick(angle === 0 && beta === 0.42 && radius === 16 ? 0.5 : 0, true);
              // World advances cosmetic time before Scene.render consumes the queued input.
              scene.render();
              expect(camera.alpha).toBeCloseTo(alpha + rotation, 12);
              const view = camera.getViewMatrix(true);
              const transform = view.multiply(camera.getProjectionMatrix(true));
              const positions = flock.getVerticesData('position')!;
              for (let bird = 0; bird < 7; bird++) {
                const points = Array.from({ length: 5 }, (_, vertex) => {
                  const point = Vector3.FromArray(positions, (bird * 5 + vertex) * 3);
                  return {
                    screen: Vector3.Project(point, Matrix.IdentityReadOnly, transform, viewport),
                    depth: Vector3.TransformCoordinates(point, view).z,
                  };
                });
                const center = points[4]!;
                if (
                  center.depth <= camera.minZ ||
                  center.screen.x < 0 ||
                  center.screen.x > width ||
                  center.screen.y < 0 ||
                  center.screen.y > height
                )
                  continue;
                visible++;
                const xs = points.map((point) => point.screen.x);
                const ys = points.map((point) => point.screen.y);
                largest = Math.max(
                  largest,
                  Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) /
                    Math.min(width, height),
                );
              }
            }
          }
        }
      }
      expect(visible).toBeGreaterThan(100);
      expect(largest).toBeLessThanOrEqual(0.035);
    } finally {
      atmosphere.dispose();
      engine.dispose();
    }
  });

  it('lets a bird on the wing answer Examine through an undrawn target around it', () => {
    const { engine, scene, camera, atmosphere, flock } = studio();
    try {
      const targets = () => scene.meshes.filter((mesh) => mesh.name.startsWith('flock-target-'));
      const gulls = targets();
      expect(gulls).toHaveLength(7);
      const positions = flock.getVerticesData('position')!;
      gulls.forEach((target, bird) => {
        expect([target.visibility, target.isPickable]).toEqual([0, false]);
        expect(examinable(target)).toBe(sceneryExaminations.gull);
        // The target is centred on the bird and reaches past its nose, tail and wing tips.
        const centre = target.getAbsolutePosition();
        for (let k = 0; k < 4; k++) {
          const vertex = Vector3.FromArray(positions, (bird * 5 + k) * 3);
          expect(Vector3.Distance(vertex, centre)).toBeLessThan(target.scaling.x * 0.4);
        }
        // A right-click's look along the view finds it; an ordinary click passes through.
        const from = camera.globalPosition;
        const ray = new Ray(from, centre.subtract(from).normalize(), 400);
        expect(scene.pickWithRay(ray, (mesh) => Boolean(examinable(mesh)))?.pickedMesh).toBe(
          target,
        );
        expect(scene.pickWithRay(ray)?.pickedMesh ?? null).toBeNull();
      });
      // Reduce motion takes the birds out of the sky, and what would answer for them too.
      atmosphere.applySettings(true, true);
      expect(gulls.map((target) => examinable(target))).toEqual(gulls.map(() => undefined));
      atmosphere.applySettings(true, false);
      atmosphere.setProfile(environmentFor('capernaum-lanes'));
      expect(gulls.every((target) => target.isDisposed())).toBe(true);
      const sparrows = targets();
      expect(sparrows).toHaveLength(9);
      atmosphere.tick(0.5, true);
      scene.render();
      for (const target of sparrows) {
        expect(examinable(target)).toBe(SPARROW_EXAMINE);
        expect(target.scaling.x).toBeGreaterThan(0);
      }
      atmosphere.setProfile(environmentFor('gathering-house'));
      expect(targets()).toHaveLength(0);
    } finally {
      atmosphere.dispose();
      engine.dispose();
    }
  });

  it('freezes flight during reading, hides reduced motion and resumes the same flock', () => {
    const { engine, scene, atmosphere, flock } = studio();
    try {
      const before = Array.from(flock.getVerticesData('position')!);
      atmosphere.tick(10, false);
      scene.render();
      expect(Array.from(flock.getVerticesData('position')!)).toEqual(before);
      atmosphere.applySettings(true, true);
      atmosphere.tick(10, true);
      scene.render();
      expect(flock.isEnabled()).toBe(false);
      expect(Array.from(flock.getVerticesData('position')!)).toEqual(before);
      atmosphere.applySettings(true, false);
      atmosphere.tick(0.5, true);
      scene.render();
      expect(flock.isEnabled()).toBe(true);
      expect(Array.from(flock.getVerticesData('position')!)).not.toEqual(before);
      expect(flock.getTotalVertices()).toBe(35);
    } finally {
      atmosphere.dispose();
      engine.dispose();
    }
  });

  it('poses once per rendered frame and releases its observer with the atmosphere', () => {
    const { engine, scene, atmosphere, flock } = studio();
    try {
      const update = vi.spyOn(flock, 'updateVerticesData');
      atmosphere.tick(0.5, true);
      expect(update).not.toHaveBeenCalled();
      scene.render();
      expect(update).toHaveBeenCalledTimes(1);
      atmosphere.tick(0.5, true);
      scene.render();
      expect(update).toHaveBeenCalledTimes(2);
      expect(scene.onBeforeRenderObservable.hasObservers()).toBe(true);
      atmosphere.dispose();
      expect(scene.onBeforeRenderObservable.hasObservers()).toBe(false);
      scene.render();
      expect(update).toHaveBeenCalledTimes(2);
    } finally {
      engine.dispose();
    }
  });

  it('disposes old flock resources on profile changes and leaves indoor views bird free', () => {
    const { engine, scene, atmosphere, flock } = studio();
    try {
      const originalMaterial = flock.material!;
      atmosphere.setProfile(environmentFor('capernaum-lanes'));
      expect(flock.isDisposed()).toBe(true);
      expect(scene.materials).not.toContain(originalMaterial);
      const sparrows = scene.getMeshByName('flock-sparrows')!;
      expect(sparrows.getTotalVertices()).toBe(45);
      expect(sparrows.isPickable).toBe(false);
      atmosphere.setProfile(environmentFor('gathering-house'));
      expect(sparrows.isDisposed()).toBe(true);
      expect(scene.meshes.filter((mesh) => mesh.name.startsWith('flock-'))).toHaveLength(0);
    } finally {
      atmosphere.dispose();
      engine.dispose();
    }
  });

  it.each(['galilean-road', 'nain-gate', 'gathering-house'] as const)(
    'removes already emitted %s particles when Reduce motion is enabled',
    async (region) => {
      await withParticles(region, false, ({ atmosphere, systems, draw }) => {
        atmosphere.applySettings(false, true);
        for (const system of systems) expect(system.getActiveCount(), system.name).toBe(0);
        draw(12);
        for (const system of systems) expect(system.getActiveCount(), system.name).toBe(0);
      });
    },
  );

  it.each([0, 12])(
    'emits fresh motes and oven smoke after Reduce motion with %i intervening draws',
    async (reducedDraws) => {
      await withParticles('bakehouse', true, ({ atmosphere, systems, draw }) => {
        const previous = systems.map((system) => new Set(system.particles));
        atmosphere.applySettings(true, true);
        draw(reducedDraws);
        atmosphere.applySettings(true, false);
        draw(80);
        for (const [i, system] of systems.entries()) {
          expect(system.getActiveCount(), system.name + ': live after resume').toBeGreaterThan(0);
          expect(
            system.particles.some((particle) => !previous[i]!.has(particle) && particle.age > 0),
            system.name + ': naturally emitted and advanced fresh particle',
          ).toBe(true);
        }
      });
    },
  );

  it('preserves live particle phase on quality changes and freezes ordinary paused draws', async () => {
    await withParticles('bakehouse', true, ({ atmosphere, systems, draw }) => {
      const particles = systems.map((system) => [...system.particles]);
      const values = () =>
        systems.map((system) =>
          system.particles.map((particle) => [particle.age, ...particle.position.asArray()]),
        );
      const original = values();
      const rates = systems.map((system) => system.emitRate);
      let restarted = 0;
      for (const system of systems) system.onStartedObservable.add(() => restarted++);

      atmosphere.applySettings(true, false);
      expect(restarted).toBe(0);
      expect(values()).toEqual(original);
      for (const [i, system] of systems.entries()) {
        expect(system.particles.length).toBe(particles[i]!.length);
        expect(system.particles.every((particle, j) => particle === particles[i]![j])).toBe(true);
        expect(system.emitRate).toBeLessThan(rates[i]!);
      }
      draw(12, false);
      expect(values()).toEqual(original);
      expect(restarted).toBe(0);

      atmosphere.applySettings(false, false);
      expect(values()).toEqual(original);
      expect(restarted).toBe(0);
      for (const [i, system] of systems.entries()) expect(system.emitRate).toBe(rates[i]);
      draw(1);
      for (const [i, system] of systems.entries()) {
        expect(system.particles[0] === particles[i]![0]).toBe(true);
        expect(system.particles[0]!.age).toBeGreaterThan(original[i]![0]![0]!);
      }
      expect(restarted).toBe(0);
    });
  });

  it('holds story fireworks through a paused conversation and skips them under Reduce motion', async () => {
    await withParticles('galilean-road', false, ({ scene, atmosphere, draw }) => {
      const sparks = scene.particleSystems.find((s) => s.name === 'celebration-sparks')!;
      const live = () => sparks.getActiveCount();
      draw(1, false);
      atmosphere.fireworks(new Vector3(0, 1.9, 0));
      draw(6, false);
      expect(live(), 'no burst while the world is paused').toBe(0);
      draw(2);
      expect(live()).toBeGreaterThan(40);
      draw(220);
      expect(live(), 'the burst leaves on its own').toBe(0);

      atmosphere.applySettings(true, false);
      atmosphere.fireworks(new Vector3(0, 1.9, 0));
      draw(2);
      expect(live()).toBeGreaterThan(0);
      expect(live()).toBeLessThanOrEqual(40);
      draw(220);

      atmosphere.applySettings(false, true);
      atmosphere.fireworks(new Vector3(0, 1.9, 0));
      draw(4);
      expect(live()).toBe(0);
      atmosphere.applySettings(false, false);
    });
  });
});

describe('hearth smoke', () => {
  it('rises in a few solid puffs whose hard bands stay sharp when near', () => {
    const { engine, scene, atmosphere } = studio();
    try {
      atmosphere.addSmoke(new Vector3(-3, 1.25, 4.7), 0.7);
      const smoke = scene.particleSystems.find((system) => system.name === 'hearth-smoke');
      expect(smoke).toBeInstanceOf(ParticleSystem);
      const s = smoke as ParticleSystem;
      // A smeared sprite turns the two bands into a blur; nearest keeps them.
      expect(s.particleTexture?.samplingMode).toBe(Constants.TEXTURE_NEAREST_SAMPLINGMODE);
      // A handful of puffs at once, each solid enough to read as a puff, not a haze of many.
      expect(s.emitRate * s.maxLifeTime).toBeLessThanOrEqual(8);
      // Each puff holds its tone most of the way up before it thins, rather than fading from
      // the moment it leaves the fire into a soft column.
      const tones = s.getColorGradients()!;
      const held = tones.filter((g) => Math.min(g.color1.a, (g.color2 ?? g.color1).a) >= 0.3);
      expect(held[0]?.gradient).toBe(0);
      expect(Math.max(...held.map((g) => g.gradient))).toBeGreaterThanOrEqual(0.6);
      // Puffs rise apart faster than they swell, so each one stays its own shape.
      const rise =
          ((s.minEmitPower + s.maxEmitPower) / 2) * ((s.direction1.y + s.direction2.y) / 2),
        sizes = s.getSizeGradients()!,
        swollen = ((s.minSize + s.maxSize) / 2) * sizes[sizes.length - 1]!.factor1;
      expect(rise / s.emitRate).toBeGreaterThanOrEqual(swollen);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

describe('storm rain', () => {
  it('caps how long a drop may draw, and leaves a distant drop as it is', () => {
    // A 0.6 m drop two metres from a 900-pixel focal camera would draw 270 px long.
    const near = dropScale(0.6, 2, 900, 800);
    expect((900 * 0.6 * near) / 2).toBeCloseTo(DROP_SPAN * 800, 5);
    expect(dropScale(0.6, 40, 900, 800)).toBe(1);
    expect(dropScale(0.6, 0, 900, 800)).toBe(1);
    expect(dropScale(0.6, -3, 900, 800)).toBe(1);
  });

  it('draws a drop falling right past a close camera as a streak, never a long shard', async () => {
    const { engine, scene, camera, atmosphere } = studio(1280, 720, true);
    try {
      scene.useConstantAnimationDeltaTime = true;
      atmosphere.setProfile(stormProfile);
      atmosphere.setIntensity(1);
      await scene.whenReadyAsync();
      // The camera stands inside the downpour, as the storm's close shots do.
      camera.setTarget(new Vector3(0, 9, 0));
      camera.radius = 2.5;
      const rain = scene.particleSystems.find((system) => system.name === 'ambient-rain');
      expect(rain).toBeInstanceOf(ParticleSystem);
      const drops = rain as ParticleSystem;
      let longest = 0,
        seen = 0;
      // Runs after the atmosphere's own check, before the drops are drawn.
      const review = scene.onBeforeRenderObservable.add(() => {
        const view = camera.getViewMatrix().m,
          focal = (720 * Math.abs(camera.getProjectionMatrix().m[5]!)) / 2;
        for (const drop of drops.particles) {
          const { x, y, z } = drop.position;
          const depth = x * view[2]! + y * view[6]! + z * view[10]! + view[14]!;
          if (depth <= camera.minZ) continue;
          seen++;
          longest = Math.max(longest, (focal * drop.size * drop.scale.y) / depth);
        }
      });
      for (let frame = 0; frame < 30; frame++) {
        atmosphere.tick(0.016, true);
        scene.render();
      }
      scene.onBeforeRenderObservable.remove(review);
      expect(seen).toBeGreaterThan(50);
      expect(longest).toBeLessThanOrEqual(DROP_SPAN * 720 + 1e-6);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it('keeps a mote drifting past the lens a speck, and gives no ambient life a size gradient', async () => {
    const { engine, scene, camera, atmosphere } = studio(1280, 720, true);
    try {
      scene.useConstantAnimationDeltaTime = true;
      atmosphere.setProfile(environmentFor('gathering-house'));
      await scene.whenReadyAsync();
      const ambient = scene.particleSystems.filter((system): system is ParticleSystem =>
        system.name.startsWith('ambient-'),
      );
      expect(ambient.map((system) => system.name)).toContain('ambient-motes');
      // A gradient would set each size afresh after the cap, before the frame is drawn.
      for (const system of ambient)
        expect(system.getSizeGradients() ?? [], system.name).toEqual([]);
      // The motes float about the focus; the camera stands among them.
      camera.setTarget(new Vector3(0, 1, 0));
      camera.radius = 0.6;
      const motes = ambient.find((system) => system.name === 'ambient-motes')!;
      let largest = 0;
      const review = scene.onBeforeRenderObservable.add(() => {
        const view = camera.getViewMatrix().m,
          focal = (720 * Math.abs(camera.getProjectionMatrix().m[5]!)) / 2;
        for (const mote of motes.particles) {
          const { x, y, z } = mote.position;
          const depth = x * view[2]! + y * view[6]! + z * view[10]! + view[14]!;
          if (depth > camera.minZ) largest = Math.max(largest, (focal * mote.size) / depth);
        }
      });
      for (let frame = 0; frame < 30; frame++) {
        atmosphere.tick(0.016, true);
        scene.render();
      }
      scene.onBeforeRenderObservable.remove(review);
      expect(largest).toBeGreaterThan(0);
      expect(largest).toBeLessThanOrEqual(DROP_SPAN * 720 + 1e-6);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
