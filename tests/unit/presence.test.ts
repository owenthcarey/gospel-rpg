import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { AssetLibrary, type Model } from '../../src/scene/assets';
import { Actor } from '../../src/scene/actors/actor';
import { ConversationPresentation } from '../../src/scene/presentation/conversation';
import { applyCameraPose, frameSubject } from '../../src/scene/presentation/framing';
import { ActionFeedback } from '../../src/scene/presentation/action';
import {
  groundMosaic,
  groundColor,
  paintGround,
  tileShade,
  wornPaths,
} from '../../src/scene/presentation/ground';
import {
  angleDelta,
  compositionArea,
  PresentationClock,
  turnToward,
  waterHeight,
} from '../../src/game/presence';
import { ACTOR_ASSETS } from '../../src/content/assets';
import { OWN_DRESSES } from '../../src/content/crowd-dress';
import { personIdentity } from '../../src/content/presence';
import { lakeCompositions } from '../../src/content/episode/composition';
import { sceneBeats } from '../../src/content/episode/scenes';
import { explorationAssets } from '../../src/content/inventories';
import type { ExplorationRegion } from '../../src/game/campaign/types';
import { posedVertices } from '../helpers/posed-geometry';
import { clearance } from '../../src/scene/regions/courses';
import { LakeRegion } from '../../src/scene/regions/lake';
import { drawnAt } from '../../src/scene/presentation/hold';
import { RoofRegion } from '../../src/scene/regions/roof';
import { onLake } from '../helpers/journey';
import { modelVertices } from '../helpers/glb';
import { action, district } from '../helpers/campaign';
import { transition } from '../../src/game/quest';
import { DEFAULT_SETTINGS } from '../../src/game/types';
import { SCENE_IDS } from '../../src/game/episode/types';
import { ROOF_SCENES } from '../../src/game/campaign/types';

vi.mock('@babylonjs/core/Loading/sceneLoader', async (original) => {
  const actual = await original<typeof import('@babylonjs/core/Loading/sceneLoader')>();
  return {
    ...actual,
    LoadAssetContainerAsync: (
      source: string,
      scene: Scene,
      options?: import('@babylonjs/core/Loading/sceneLoader').LoadAssetContainerOptions,
    ) =>
      actual.LoadAssetContainerAsync(
        new Uint8Array(readFileSync('public/assets/models/' + source.split('/').at(-1))),
        scene,
        { ...options, pluginExtension: '.glb' },
      ),
  };
});
let engine: NullEngine;
afterEach(() => {
  vi.unstubAllGlobals();
  engine?.dispose();
});
function studio(width = 1440, height = 900) {
  engine = new NullEngine({
    renderWidth: width,
    renderHeight: height,
    textureSize: 256,
    deterministicLockstep: false,
    lockstepMaxSteps: 4,
  });
  engine.getCaps().maxVertexUniformVectors = 1024;
  const scene = new Scene(engine),
    camera = new ArcRotateCamera('review', -1.5, 0.85, 28, Vector3.Zero(), scene);
  const canvas = { clientWidth: width, clientHeight: height, dataset: {} } as HTMLCanvasElement;
  return { scene, camera, canvas };
}

describe('scene-owned presence', () => {
  /**
   * Jesus and Simon are framed beside the reading panel in every scene, and so is everyone else
   * the scene speaks of. James once stood under the desktop panel as
   * Simon fell at Jesus' knees.
   */
  it.each([
    [1440, 900],
    [390, 844],
    [844, 390],
  ] as const)(
    'frames the people of each lake scene beside the %i×%i reading panel',
    async (width, height) => {
      const { canvas } = studio(width, height);
      engine.getRenderingCanvas = () => canvas;
      vi.stubGlobal('document', { hidden: false });
      let state = onLake();
      const lake = new LakeRegion(engine, state);
      // The reading panel as the browser lays it out: beside the scene on a desktop, below it on
      // a phone, and across the right on a phone held sideways.
      const panel =
        height < 500
          ? { left: 326, right: width - 12, top: 76, bottom: height - 10 }
          : width > 700
            ? { left: width * 0.54, right: width - 12, top: 80, bottom: height - 12 }
            : { left: 10, right: width - 10, top: height * 0.48, bottom: height - 10 };
      lake.setReadingBounds(panel);
      await lake.load(() => {});
      lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: true });
      const area = compositionArea(width, height, panel);
      for (const id of SCENE_IDS) {
        lake.update(state);
        lake.renderFrame();
        // The crowd he teaches from the boat (Luke 5:3), and the partners beckoned to (5:7),
        // were past the picture's edge.
        const partners = [
          'gathering',
          'teaching',
          'abundance',
          'partners',
          'astonishment',
          'calling',
        ].includes(id);
        const crowd = ['gathering', 'teaching'].includes(id)
          ? lake.scene.transformNodes
              .map((node) => node.name)
              .filter((name) => /^shore-listener-\d+$/.test(name))
          : [];
        if (id === 'teaching') expect(crowd.length).toBeGreaterThan(8);
        // Luke 5:9–10: James and John are amazed too. John stood with his back to them.
        if (['astonishment', 'calling'].includes(id))
          for (const who of ['james', 'john']) {
            const partner = lake.scene.getTransformNodeByName('lake-' + who)!;
            const facing = Vector3.TransformNormal(
              new Vector3(0, 0, -1),
              partner.computeWorldMatrix(true),
            ).normalize();
            const across = lake.scene
              .getTransformNodeByName('lake-jesus')!
              .getAbsolutePosition()
              .subtract(partner.getAbsolutePosition());
            across.y = 0;
            expect(Vector3.Dot(facing, across.normalize()), `${id}: ${who}`).toBeGreaterThan(0.95);
            // On the floor between the thwarts; James stood through the one in the stern.
            const hull = Matrix.Invert(
              lake.scene.getTransformNodeByName('lake-boat-1')!.computeWorldMatrix(true),
            );
            const along = posedVertices(partner)
              .map((v) => Vector3.TransformCoordinates(v, hull))
              .filter((v) => v.y < 0.7)
              .map((v) => v.z);
            expect(Math.min(...along), `${id}: ${who}`).toBeGreaterThan(-0.36);
            expect(Math.max(...along), `${id}: ${who}`).toBeLessThan(0.76);
          }
        for (const who of [
          'lake-jesus',
          'lake-simon',
          ...(partners ? ['lake-james', 'lake-john'] : []),
          ...crowd,
        ]) {
          const node = lake.scene.getTransformNodeByName(who)!;
          for (const rise of [0, 1.6]) {
            const p = Vector3.Project(
              node.getAbsolutePosition().add(new Vector3(0, rise, 0)),
              Matrix.Identity(),
              lake.scene.getTransformMatrix(),
              lake.camera.viewport.toGlobal(width, height),
            );
            const label = `${id}: ${who} at ${rise} m`;
            // The crowd may stand up to the picture's edge.
            expect(p.x, label).toBeGreaterThan(crowd.includes(who) ? 0 : area.left);
            expect(p.x, label).toBeLessThan(area.right);
            expect(p.y, label).toBeGreaterThan(area.top);
            expect(p.y, label).toBeLessThan(area.bottom);
          }
        }
        state = transition(state, { type: 'advance-scene', checkpoint: id });
      }
      lake.dispose();
    },
  );
  it('restores every real lake composition with people facing one another and oars attached to hands', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    await lake.load(() => {});
    lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: true });
    for (const id of SCENE_IDS) {
      lake.update(state);
      lake.renderFrame();
      const simon = lake.scene.getTransformNodeByName('lake-simon')!,
        jesus = lake.scene.getTransformNodeByName('lake-jesus')!;
      for (const boatId of [0, 1]) {
        const boat = lake.scene.getTransformNodeByName('lake-boat-' + boatId)!;
        const inverse = Matrix.Invert(boat.computeWorldMatrix(true));
        const floors = boat
          .getChildMeshes()
          .filter((m) => m.metadata?.assetId === 'boat')
          .flatMap((m) => {
            const data = m.getPositionData() ?? [];
            return Array.from({ length: data.length / 3 }, (_, i) =>
              Vector3.TransformCoordinates(
                Vector3.FromArray(data, i * 3),
                m.computeWorldMatrix(true),
              ),
            );
          })
          .filter((v) => Math.abs(Vector3.TransformCoordinates(v, inverse).y - 0.1) < 0.002);
        expect(floors.length).toBeGreaterThan(4);
        const water = lake.scene.getMeshByName('open-water')!,
          lid = lake.scene.getMeshByName(boat.name + '-hold')!,
          floor = Math.min(...floors.map((v) => v.y)),
          edge = lid.getPositionData()!,
          rail = Math.min(
            ...Array.from(
              { length: edge.length / 3 },
              (_, i) =>
                Vector3.TransformCoordinates(
                  Vector3.FromArray(edge, i * 3),
                  lid.computeWorldMatrix(true),
                ).y,
            ),
          ),
          // The highest wave, the lowest bob and the farthest roll together.
          wash = water.position.y + 0.018 + 0.022 + 0.014;
        // Luke 5:7: filled, they began to sink: down past the floor, never to the rail. They
        // went down by four centimeters, which no one could see.
        const laden = ['partners', 'astonishment', 'calling'].includes(id);
        if (laden) expect(floor, id + ' laden').toBeLessThan(water.position.y - 0.3);
        else expect(floor, id + ' dry hull').toBeGreaterThan(wash);
        expect(rail, id + ' rail').toBeGreaterThan(wash + 0.1);
        // The lake is kept out of the hull by a lid that shows nothing, drawn after everything
        // aboard and before the water.
        expect(lid.isEnabled(), id).toBe(true);
        expect(lid.material!.disableColorWrite, id).toBe(true);
        expect(drawnAt(lid), id).toBeGreaterThan(drawnAt(boat.getChildMeshes()[0]!));
        expect(drawnAt(water), id).toBeGreaterThan(drawnAt(lid));
      }
      if (['answer', 'astonishment', 'calling'].includes(id)) {
        for (const [a, b] of [
          [simon, jesus],
          [jesus, simon],
        ]) {
          const forward = Vector3.TransformNormal(
            new Vector3(0, 0, -1),
            a!.computeWorldMatrix(true),
          ).normalize();
          const toward = b!.getAbsolutePosition().subtract(a!.getAbsolutePosition()).normalize();
          expect(Vector3.Dot(forward, toward), id).toBeGreaterThan(0.85);
        }
      }
      if (id === 'invitation') {
        for (const side of ['left', 'right']) {
          const hand = posedVertices(simon, 'forearm_' + side);
          // He looks toward the bow, his left hand to the hull's right.
          const oar = lake.scene.getTransformNodeByName(
            'boat-0-oar-' + (side === 'left' ? 'right' : 'left'),
          )!;
          const handle = Vector3.TransformCoordinates(
            new Vector3(0, 0, -1.05),
            oar.computeWorldMatrix(true),
          );
          expect(Math.min(...hand.map((v) => Vector3.Distance(v, handle)))).toBeLessThan(0.1);
        }
      }
      if (id === 'answer') {
        const feet = posedVertices(simon, 'leg_left');
        const boat = lake.scene.getTransformNodeByName('lake-boat-0')!;
        expect(Math.abs(Math.min(...feet.map((v) => v.y)) - (boat.position.y + 0.1))).toBeLessThan(
          0.025,
        );
      }
      if (lakeCompositions[id].cargo && id !== 'return') {
        const bounds = (points: Vector3[]) => ({
          min: points.reduce((a, b) => Vector3.Minimize(a, b)),
          max: points.reduce((a, b) => Vector3.Maximize(a, b)),
        });
        const baskets = lake.scene.meshes.filter(
          (m) => m.metadata?.assetId === 'basket_fish' && m.getTotalVertices(),
        );
        for (const actorId of ['simon', 'jesus', 'james', 'john']) {
          const actor = lake.scene.getTransformNodeByName('lake-' + actorId)!;
          for (const side of ['left', 'right']) {
            const leg = posedVertices(actor, 'leg_' + side),
              low = Math.min(...leg.map((v) => v.y));
            const foot = bounds(leg.filter((v) => v.y < low + 0.06));
            for (const basket of baskets) {
              const data = basket.getPositionData()!;
              const cargo = bounds(
                Array.from({ length: data.length / 3 }, (_, i) =>
                  Vector3.TransformCoordinates(
                    Vector3.FromArray(data, i * 3),
                    basket.computeWorldMatrix(true),
                  ),
                ),
              );
              const overlaps = (['x', 'y', 'z'] as const).every(
                (axis) =>
                  foot.min[axis] < cargo.max[axis] - 0.015 &&
                  foot.max[axis] > cargo.min[axis] + 0.015,
              );
              expect(overlaps, `${id}: ${actorId}'s ${side} foot stays out of ${basket.name}`).toBe(
                false,
              );
            }
          }
        }
      }
      // In a boat they sit on the thwart with their feet on the boards and the robe hanging from
      // the knees; it stuck straight out from the lap like a plank, and their feet hung below.
      const cast = (lake as unknown as { actors: Map<string, Actor> }).actors;
      for (const [who, actor] of cast) {
        if (!['Sit', 'Row'].includes(actor.playback.clip)) continue;
        const floor = actor.root.parent as TransformNode;
        const low = (joint: string) =>
          Math.min(...posedVertices(actor.root, joint).map((v) => v.y)) -
          floor.getAbsolutePosition().y;
        for (const side of ['left', 'right'])
          expect(Math.abs(low('leg_' + side) - 0.1), `${id}: ${who}'s feet`).toBeLessThan(0.04);
        expect(low('seat_hem'), `${id}: ${who}'s hem`).toBeLessThan(0.35);
      }
      if (id === 'gathering') {
        // Luke 5:2: washing their nets, on their knees at the water's edge with the net in hand.
        const nets = lake.scene.transformNodes
          .filter((n) => n.name === 'shore-washing-net')
          .map((n) => posedVertices(n));
        expect(nets).toHaveLength(2);
        for (const who of ['simon', 'james', 'john']) {
          expect(cast.get(who)!.playback.clip).toBe('Wash');
          for (const side of ['left', 'right']) {
            const hand = posedVertices(cast.get(who)!.root, 'forearm_' + side);
            const reach = Math.min(
              ...nets.flatMap((net) =>
                net.map((p) => Math.min(...hand.map((v) => Vector3.Distance(v, p)))),
              ),
            );
            expect(reach, `${who}'s ${side} hand`).toBeLessThan(0.12);
          }
        }
      }
      if (id === 'return') {
        expect(simon.parent).toBeNull();
        const feet = posedVertices(simon, 'leg_left');
        expect(Math.abs(Math.min(...feet.map((v) => v.y)))).toBeLessThan(0.05);
      }
      const frozen = canvas.dataset.lakeTime;
      lake.renderFrame();
      expect(canvas.dataset.lakeTime).toBe(frozen);
      state = transition(state, { type: 'advance-scene', checkpoint: id });
    }
    lake.dispose();
    expect(lake.scene.isDisposed).toBe(true);
    // Loads the complete lake presentation and inspects imported skins on the CPU.
  }, 15_000);
  it('keeps the working net ropes attached to the Haul hands actually drawn', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    const visibility = { hidden: false };
    let now = 1000;
    vi.stubGlobal('document', visibility);
    vi.stubGlobal('performance', { now: () => now });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.update(state);
      lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
      lake.setPaused(false);
      const initialized = lake.scene.getFrameId();
      lake.renderFrame();
      expect(lake.scene.getFrameId()).toBeGreaterThan(initialized);
      const actors = (lake as unknown as { actors: Map<string, Actor> }).actors,
        simon = actors.get('simon')!,
        cords = lake.scene.getMeshByName('net-working-cords')!,
        boat = lake.scene.getTransformNodeByName('lake-boat-0')!;
      const originalIndices = Array.from(cords.getIndices()!);
      const meshCount = lake.scene.meshes.length;
      const draw = (milliseconds: number, rendered = true) => {
        now += milliseconds;
        const before = lake.scene.getFrameId();
        lake.renderFrame();
        if (rendered) expect(lake.scene.getFrameId()).toBeGreaterThan(before);
        else expect(lake.scene.getFrameId()).toBe(before);
      };
      // Read the currently sampled exported tip directly, independently of handGrip.
      const grips = () =>
        (['left', 'right'] as const).map((side) =>
          Vector3.TransformCoordinates(
            new Vector3(0, 0.2, 0),
            // Beckoning, he holds both in the left.
            simon.model
              .socket('forearm_' + (simon.playback.clip === 'Signal' ? 'left' : side))
              .computeWorldMatrix(true),
          ),
        );
      const localGrips = () => {
        const inverse = Matrix.Invert(boat.computeWorldMatrix(true));
        return grips().map((point) => Vector3.TransformCoordinates(point, inverse));
      };
      const attached = (id: (typeof SCENE_IDS)[number]) => {
        expect(cords.isEnabled(), id).toBe(true);
        expect(cords.parent).toBe(boat);
        expect(lake.scene.getMeshByName('net-working-cords')).toBe(cords);
        expect(lake.scene.meshes.length).toBe(meshCount);
        expect(Array.from(cords.getIndices()!)).toEqual(originalIndices);
        const data = cords.getVerticesData('position')!;
        expect(data.length).toBe(42);
        const cordWorld = cords.computeWorldMatrix(true),
          boatWorld = boat.computeWorldMatrix(true),
          hand = grips(),
          // The ring of corks, until the laden net has come up in its place.
          shown = lake.scene.getTransformNodeByName('lake-net-cast')!.isEnabled()
            ? 'cast'
            : lakeCompositions[id].net,
          net = lake.scene.getTransformNodeByName('lake-net-' + shown)!;
        for (const side of [0, 1]) {
          const point = (n: number) =>
            Vector3.TransformCoordinates(Vector3.FromArray(data, (side * 3 + n) * 3), cordWorld);
          // The Float32 cord buffer must meet the same current world-space forearm tip.
          expect(
            Vector3.Distance(point(0), hand[side]!),
            id + ': hand ' + side,
          ).toBeLessThanOrEqual(0.000002);
          expect(
            Vector3.Distance(
              point(1),
              Vector3.TransformCoordinates(new Vector3(0.86, 0.66, side ? 0.65 : -0.25), boatWorld),
            ),
          ).toBeLessThanOrEqual(0.000002);
          // Tied to the net's own headrope, out over the water on this hand's side.
          const tied = Vector3.TransformCoordinates(
            point(2),
            Matrix.Invert(net.computeWorldMatrix(true)),
          );
          const headrope = shown === 'cast' ? 1.05 : 0.56;
          expect(Math.hypot(tied.x, tied.z), id).toBeCloseTo(headrope, 1);
          expect(Math.abs(tied.y), id).toBeLessThan(0.06);
          const out = Vector3.TransformCoordinates(point(2), Matrix.Invert(boatWorld));
          expect(out.x, id).toBeGreaterThan(net.position.x);
          expect(Math.sign(out.z - net.position.z), id).toBe(side ? 1 : -1);
        }
        // Luke 5:7: "they beckoned to their partners." No one did. Simon's free hand is up, above
        // his head, on the partners' side, and they look across to him.
        if (id === 'abundance') {
          const up = posedVertices(simon.root, 'forearm_right'),
            head = posedVertices(simon.root, 'head');
          expect(Math.max(...up.map((v) => v.y))).toBeGreaterThan(
            Math.max(...head.map((v) => v.y)) - 0.2,
          );
          const middle = (points: Vector3[]) =>
            points.reduce((sum, v) => sum.add(v), Vector3.Zero()).scale(1 / points.length);
          expect(middle(up).z).toBeGreaterThan(middle(head).z + 0.15);
          for (const who of ['james', 'john']) {
            const partner = actors.get(who)!.root;
            const facing = Vector3.TransformNormal(
              new Vector3(0, 0, -1),
              partner.computeWorldMatrix(true),
            ).normalize();
            const toSimon = simon.root
              .getAbsolutePosition()
              .subtract(partner.getAbsolutePosition());
            toSimon.y = 0;
            expect(Vector3.Dot(facing, toSimon.normalize()), who).toBeGreaterThan(0.85);
          }
        }
        // Luke 5:7: alongside, James and John haul too, turned to the net with a line in both
        // hands; they pulled at the air, one to the bow and one to the stern. Until they come,
        // their lines lie out of sight at the net.
        for (const [i, who] of (['john', 'james'] as const).entries()) {
          const partner = actors.get(who)!;
          const point = (n: number) =>
            Vector3.TransformCoordinates(Vector3.FromArray(data, (6 + i * 4 + n) * 3), cordWorld);
          const tied = Vector3.TransformCoordinates(
            point(3),
            Matrix.Invert(net.computeWorldMatrix(true)),
          );
          expect(Math.abs(tied.y), `${id}: ${who}`).toBeLessThan(0.06);
          if (partner.playback.clip !== 'Haul') {
            expect(Vector3.Distance(point(0), point(3)), `${id}: ${who}`).toBe(0);
            continue;
          }
          for (const [n, side] of (['left', 'right'] as const).entries()) {
            const tip = Vector3.TransformCoordinates(
              new Vector3(0, 0.2, 0),
              partner.model.socket('forearm_' + side).computeWorldMatrix(true),
            );
            expect(Vector3.Distance(point(n), tip), `${id}: ${who}`).toBeLessThan(0.00001);
          }
          const world = partner.root.computeWorldMatrix(true);
          const facing = Vector3.TransformNormal(new Vector3(0, 0, -1), world).normalize();
          const toNet = net.getAbsolutePosition().subtract(partner.root.getAbsolutePosition());
          toNet.y = 0;
          expect(Vector3.Dot(facing, toNet.normalize()), `${id}: ${who}`).toBeGreaterThan(0.7);
        }
      };
      const held = () => ({
        pose: simon.snapshotPose(),
        rig: [simon.root, ...simon.root.getChildTransformNodes()].map((node) => ({
          name: node.name,
          position: node.position.asArray(),
          rotation: node.rotation.asArray(),
          quaternion: node.rotationQuaternion?.asArray(),
          scaling: node.scaling.asArray(),
        })),
        cords: Array.from(cords.getVerticesData('position')!),
        boat: {
          position: boat.position.asArray(),
          rotation: boat.rotation.asArray(),
          scaling: boat.scaling.asArray(),
        },
        time: lake.scene.metadata.lake.time as number,
        label: canvas.dataset.lakeTime,
      });
      const observed: string[] = [];
      for (const id of SCENE_IDS) {
        expect(state.episode.checkpoint).toBe(id);
        const saved = structuredClone(state);
        lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
        lake.update(state);
        lake.setPaused(false);
        draw(0);
        // The net is drawn aboard as Simon falls down at Jesus' knees.
        if (id === 'astonishment') for (let i = 0; i < 11; i++) draw(100);
        if (!['lowering', 'abundance', 'partners'].includes(id)) {
          expect(cords.isEnabled(), id).toBe(false);
        } else {
          observed.push(id);
          expect(simon.playback.clip).toBe(id === 'abundance' ? 'Signal' : 'Haul');
          // Each takes a moment to come to what he does here.
          for (let i = 0; i < 10; i++) draw(100);
          let previous = localGrips();
          for (const milliseconds of [50, 70, 250]) {
            const clock = simon.snapshotPose().elapsed,
              time = lake.scene.metadata.lake.time as number;
            draw(milliseconds);
            expect(simon.snapshotPose().elapsed).toBeGreaterThan(clock);
            expect(lake.scene.metadata.lake.time).toBeGreaterThan(time);
            const current = localGrips();
            expect(
              Math.max(...current.map((point, i) => Vector3.Distance(point, previous[i]!))),
              id + ': genuine changing Haul grip',
            ).toBeGreaterThan(0.000002);
            attached(id);
            previous = current;
          }

          // Paused cadence first records render cost, then reaches its natural due frame.
          const paused = held();
          lake.setPaused(true);
          draw(100, false);
          draw(300);
          attached(id);
          expect(held()).toEqual(paused);

          visibility.hidden = true;
          draw(500, false);
          expect(held()).toEqual(paused);
          visibility.hidden = false;
          // The real GameRuntime foreground path resets this clock before drawing again.
          lake.refreshFrame();
          draw(0);
          attached(id);
          expect(held()).toEqual(paused);

          lake.setPaused(false);
          draw(50);
          attached(id);
          expect(simon.snapshotPose().elapsed).toBeGreaterThan(paused.pose.elapsed);

          // Reduced Settings legitimately changes Haul to frame0; capture that actual draw.
          lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: true });
          draw(50);
          attached(id);
          expect(simon.playback.frame).toBe(0);
          const reduced = held();
          draw(100);
          attached(id);
          expect(held()).toEqual(reduced);
        }
        expect(state).toEqual(saved);
        expect(lake.getPosition()).toEqual(state.position);
        state = transition(state, { type: 'advance-scene', checkpoint: id });
      }
      expect(observed).toEqual(['lowering', 'abundance', 'partners']);
    } finally {
      lake.dispose();
    }
  });
  it.each(['invitation', 'lowering'] as const)(
    'resumes ordinary Lake %s motion from the actual unpaused interval',
    async (checkpoint) => {
      const journey = async (pause: boolean) => {
        let now = 1000;
        vi.stubGlobal('performance', { now: () => now });
        vi.stubGlobal('document', {
          hidden: false,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        });
        const { canvas } = studio();
        const ownedEngine = engine;
        ownedEngine.getRenderingCanvas = () => canvas;
        let state = onLake();
        const lake = new LakeRegion(ownedEngine, state);
        try {
          await lake.load(() => {});
          lake.update(state);
          lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
          lake.setPaused(false);
          const draw = (milliseconds: number, rendered = true) => {
            now += milliseconds;
            const before = lake.scene.getFrameId();
            lake.renderFrame();
            if (rendered) expect(lake.scene.getFrameId()).toBeGreaterThan(before);
            else expect(lake.scene.getFrameId()).toBe(before);
          };
          // Establish genuine display/cover/flock before capturing any invariants.
          draw(0);
          for (const id of SCENE_IDS) {
            if (id === checkpoint) break;
            state = transition(state, { type: 'advance-scene', checkpoint: id });
            lake.update(state);
            draw(50);
          }
          expect(state.episode.checkpoint).toBe(checkpoint);
          const saved = structuredClone(state);
          const actors = (lake as unknown as { actors: Map<string, Actor> }).actors;
          const simon = actors.get('simon')!;
          const boats = [0, 1].map((id) => lake.scene.getTransformNodeByName('lake-boat-' + id)!);
          const oars = [0, 1].flatMap((id) =>
            ['left', 'right'].map((side) =>
              lake.scene.getTransformNodeByName('boat-' + id + '-oar-' + side)!,
            ),
          );
          const nets = ['folded', 'cast', 'full'].map((id) =>
            lake.scene.getTransformNodeByName('lake-net-' + id)!,
          );
          const cords = lake.scene.getMeshByName('net-working-cords')!;
          const locals = (root: Actor['root']) =>
            [root, ...root.getChildTransformNodes()].map((node) => ({
              name: node.name,
              parent: node.parent?.name ?? null,
              position: node.position.asArray(),
              rotation: node.rotation.asArray(),
              quaternion: node.rotationQuaternion?.asArray() ?? null,
              scaling: node.scaling.asArray(),
            }));
          const capture = () => ({
            time: lake.scene.metadata.lake.time as number,
            entrance: lake.scene.metadata.lake.entrance as number,
            camera: [
              lake.camera.alpha,
              lake.camera.beta,
              lake.camera.radius,
              ...lake.camera.target.asArray(),
            ],
            actors: [...actors].map(([id, actor]) => ({
              id,
              pose: actor.snapshotPose(),
              rig: locals(actor.root),
              geometry: posedVertices(actor.root).flatMap((point) => point.asArray()),
            })),
            props: [...boats, ...oars, ...nets].map((root) => ({
              name: root.name,
              enabled: root.isEnabled(),
              rig: locals(root),
              geometry: posedVertices(root).flatMap((point) => point.asArray()),
            })),
            cords: {
              enabled: cords.isEnabled(),
              parent: cords.parent?.name,
              indices: Array.from(cords.getIndices()!),
              positions: Array.from(cords.getVerticesData('position')!),
            },
            meshCount: lake.scene.meshes.length,
          });
          for (const milliseconds of [50, 70, 250]) draw(milliseconds);
          expect(simon.playback.clip).toBe(checkpoint === 'invitation' ? 'Row' : 'Haul');
          expect(simon.playback.frame).toBeGreaterThan(0);
          const held = capture();
          if (pause) {
            now += 10;
            lake.setPaused(true);
            draw(16, false);
            expect(capture()).toEqual(held);
            draw(300);
            expect(capture()).toEqual(held);
            // A naturally skipped cadence callback leaves a gap after the last paused draw.
            draw(96, false);
            expect(capture()).toEqual(held);
            lake.setPaused(false);
          }
          const samples = [];
          for (const milliseconds of [1, 17, 250]) {
            draw(milliseconds);
            samples.push(capture());
          }
          const moving = samples[0]!;
          const last = samples.at(-1)!;
          expect(lake.scene.metadata.lake.time - samples[1]!.time).toBeCloseTo(0.1, 12);
          expect(simon.playback.clip).toBe(
            held.actors.find((actor) => actor.id === 'simon')!.pose.clip,
          );

          // Reduced Settings still owns its new frame0 tableau and retained clock.
          lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: true });
          draw(0);
          expect(lake.scene.metadata.lake.time).toBe(last.time);
          expect(simon.playback.frame).toBe(0);
          const reduced = capture();
          lake.setPaused(true);
          draw(16, false);
          draw(300);
          expect(capture()).toEqual(reduced);
          lake.setPaused(false);
          draw(1);
          expect(capture()).toEqual(reduced);
          expect(state).toEqual(saved);
          expect(lake.getPosition()).toEqual(saved.position);
          return { held, moving, samples };
        } finally {
          lake.dispose();
          ownedEngine.dispose();
        }
      };
      // Complete/dispose the reference before another fixture owns performance.now.
      const reference = await journey(false);
      const actual = await journey(true);
      const maximumVertexDistance = (before: number[], after: number[]) => {
        expect(after.length).toBe(before.length);
        expect(after.length).toBeGreaterThan(0);
        expect(after.length % 3).toBe(0);
        let maximum = 0;
        for (let i = 0; i < after.length; i += 3)
          maximum = Math.max(
            maximum,
            Math.hypot(
              after[i]! - before[i]!,
              after[i + 1]! - before[i + 1]!,
              after[i + 2]! - before[i + 2]!,
            ),
          );
        return maximum;
      };
      for (const [index, expected] of reference.samples.entries()) {
        const observed = actual.samples[index]!;
        for (const [i, actor] of expected.actors.entries()) {
          expect(
            maximumVertexDistance(actor.geometry, observed.actors[i]!.geometry),
          ).toBeLessThanOrEqual(0.000003);
          expect(observed.actors[i]!.rig).toEqual(actor.rig);
          expect(observed.actors[i]!.pose).toEqual(actor.pose);
        }
        for (const [i, prop] of expected.props.entries()) {
          expect(
            maximumVertexDistance(prop.geometry, observed.props[i]!.geometry),
          ).toBeLessThanOrEqual(0.000003);
          expect(observed.props[i]!.rig).toEqual(prop.rig);
          expect(observed.props[i]!.enabled).toBe(prop.enabled);
        }
        expect(observed.time).toBe(expected.time);
        expect(observed.entrance).toBe(expected.entrance);
        expect(observed.camera).toEqual(expected.camera);
        expect(observed.cords).toEqual(expected.cords);
        expect(observed.meshCount).toBe(expected.meshCount);
      }
      expect(actual.moving.time).toBe(actual.held.time + 0.001);
      const before = actual.held.actors.find((actor) => actor.id === 'simon')!.pose;
      const after = actual.moving.actors.find((actor) => actor.id === 'simon')!.pose;
      expect(after.elapsed).toBe(before.elapsed + 0.001);
      expect(after.frame).toBeGreaterThan(before.frame);
    },
  );
  it.each(['from the checkpoint', 'after normal motion'] as const)(
    'holds the reduced Roof rise tableau %s',
    async (entry) => {
      const { canvas } = studio();
      engine.getRenderingCanvas = () => canvas;
      const visibility = { hidden: false };
      let now = 1000;
      vi.stubGlobal('document', visibility);
      vi.stubGlobal('performance', { now: () => now });
      let state = action(district(), 'roof-enter');
      for (const checkpoint of ROOF_SCENES) {
        if (checkpoint === 'rise') break;
        state = transition(state, { type: 'roof-next', checkpoint });
      }
      expect(state.region).toBe('roof-account');
      expect(state.campaign.roof.checkpoint).toBe('rise');
      const saved = structuredClone(state);
      const roof = new RoofRegion(engine, state);
      try {
        await roof.load(() => {});
        roof.update(state);
        roof.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
        roof.setPaused(false);
        const view = roof as unknown as {
          actors: Map<string, Actor>;
          mat: Model;
          rolled: Model;
          time: number;
        };
        const patient = view.actors.get('patient')!;
        const draw = (milliseconds: number, rendered = true) => {
          now += milliseconds;
          const before = roof.scene.getFrameId();
          roof.renderFrame();
          if (rendered) expect(roof.scene.getFrameId()).toBeGreaterThan(before);
          else expect(roof.scene.getFrameId()).toBe(before);
        };
        const locals = (root: Actor['root']) =>
          [root, ...root.getChildTransformNodes()].map((node) => ({
            name: node.name,
            position: node.position.asArray(),
            rotation: node.rotation.asArray(),
            quaternion: node.rotationQuaternion?.asArray() ?? null,
            scaling: node.scaling.asArray(),
          }));
        const held = () => ({
          placement: patient.root.position.asArray(),
          // Roof has no published tableau-time metadata: read its own backing clock.
          time: view.time,
          pose: patient.snapshotPose(),
          rig: locals(patient.root),
          geometry: posedVertices(patient.root).map((point) => point.asArray()),
          carried: posedVertices(view.rolled.root).map((point) => point.asArray()),
          flatEnabled: view.mat.root.isEnabled(),
          rolledEnabled: view.rolled.root.isEnabled(),
        });
        draw(0);
        expect(patient.playback.clip).toBe('Rise');
        // Lying along his mat, his feet to the door.
        expect(patient.root.position.asArray()).toEqual([0, expect.closeTo(0.055, 6), -0.94]);
        expect(view.mat.root.isEnabled()).toBe(true);
        expect(view.rolled.root.isEnabled()).toBe(false);
        expect(view.rolled.root.parent).toBe(patient.model.socket('carry_socket'));

        if (entry === 'after normal motion') {
          for (let frame = 0; frame < 13; frame++) draw(100);
          expect(view.time).toBeLessThan(1.4);
          expect(patient.playback.clip).toBe('Rise');
          expect(patient.playback.frame).toBeGreaterThan(0);
          draw(100);
          draw(100);
          expect(view.time).toBeGreaterThan(1.4);
          expect(view.time).toBeLessThan(2);
          // Mark 2:12: he stoops to take up the mat where it lies.
          expect(patient.playback.clip).toBe('PickUp');
          expect(patient.root.position.z).toBe(-0.94);
          expect(view.mat.root.isEnabled()).toBe(true);
          expect(view.rolled.root.isEnabled()).toBe(false);
          for (let frame = 0; frame < 6; frame++) draw(100);
          expect(view.time).toBeGreaterThan(2);
          expect(view.time).toBeLessThan(2.6);
          // Rolled up in his hands from the lowest point, below the carrying height.
          expect(patient.playback.clip).toBe('PickUp');
          expect(patient.root.position.z).toBe(-0.94);
          expect(view.mat.root.isEnabled()).toBe(false);
          expect(view.rolled.root.isEnabled()).toBe(true);
          const socket = patient.model.socket('carry_socket');
          expect(view.rolled.root.getAbsolutePosition().y).toBeLessThan(
            socket.getAbsolutePosition().y - 0.05,
          );
          for (let frame = 0; frame < 6; frame++) draw(100);
          expect(view.time).toBeGreaterThan(2.6);
          expect(view.rolled.root.getAbsolutePosition().y).toBeCloseTo(
            socket.getAbsolutePosition().y,
            5,
          );
          expect(patient.playback.clip).toBe('MatCarry');
          expect(patient.playback.frame).toBeGreaterThan(0);
          // He turns about to the door before he goes, and goes out facing it.
          expect(patient.root.position.z).toBe(-0.94);
          for (let frame = 0; frame < 6; frame++) draw(100);
          expect(patient.root.position.z).toBeLessThan(-0.94);
          expect(Math.cos(patient.root.rotation.y)).toBeCloseTo(1, 5);
          const moving = held();
          draw(500);
          expect(view.time - moving.time).toBeCloseTo(0.1, 12);
          expect(patient.root.position.z).toBeLessThan(moving.placement[2]!);
          expect(patient.snapshotPose().elapsed).toBeGreaterThan(moving.pose.elapsed);
          const paused = held();
          roof.setPaused(true);
          draw(100, false);
          expect(held()).toEqual(paused);
          draw(300);
          expect(held()).toEqual(paused);
          visibility.hidden = true;
          draw(500, false);
          expect(held()).toEqual(paused);
          visibility.hidden = false;
          roof.refreshFrame();
          draw(0);
          expect(held()).toEqual(paused);
          roof.setPaused(false);
          draw(50);
          expect(view.time).toBeGreaterThan(paused.time);
          expect(patient.root.position.z).toBeLessThan(paused.placement[2]!);
          expect(patient.snapshotPose().elapsed).toBeGreaterThan(paused.pose.elapsed);
        }

        // Settings may legitimately change the clip/rig; measure its actual reduced draw.
        const clock = view.time;
        const placement = patient.root.position.clone();
        roof.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: true });
        draw(0);
        expect(view.time).toBe(clock);
        // He stands where he had got to; only the height he lay at settles to the floor.
        placement.y = 0;
        expect(Vector3.Distance(patient.root.position, placement)).toBe(0);
        expect(patient.playback.clip).toBe('MatCarry');
        expect(patient.playback.frame).toBe(0);
        const reduced = held();
        expect(reduced.geometry.length).toBeGreaterThan(0);
        expect(reduced.carried.length).toBeGreaterThan(0);
        expect(reduced.flatEnabled).toBe(false);
        expect(reduced.rolledEnabled).toBe(true);
        // Each public callback is a real rendered frame; together they cross 2.1 seconds.
        const started = now;
        for (let frame = 0; frame < 30; frame++) draw(100);
        expect(now - started).toBeGreaterThan(2100);
        // Assert the visible root first, rather than stopping at a diagnostic clock mismatch.
        expect(patient.root.position.asArray()).toEqual(reduced.placement);
        expect(held()).toEqual(reduced);

        roof.setPaused(true);
        draw(100, false);
        expect(held()).toEqual(reduced);
        draw(300);
        expect(held()).toEqual(reduced);
        visibility.hidden = true;
        draw(500, false);
        expect(held()).toEqual(reduced);
        visibility.hidden = false;
        roof.refreshFrame();
        draw(0);
        expect(held()).toEqual(reduced);

        // Removing reduced motion does not reset the retained cosmetic clock.
        roof.setPaused(false);
        roof.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
        expect(view.time).toBe(reduced.time);
        const resumed = patient.snapshotPose();
        draw(100);
        expect(view.time - reduced.time).toBeCloseTo(0.1, 12);
        expect(patient.snapshotPose().elapsed).toBeGreaterThan(resumed.elapsed);
        expect(patient.playback.clip).toBe(entry === 'after normal motion' ? 'MatCarry' : 'Rise');
        if (entry === 'after normal motion')
          expect(patient.root.position.z).toBeLessThan(reduced.placement[2]!);
        expect(state).toEqual(saved);
        expect(roof.getPosition()).toEqual(saved.position);
      } finally {
        roof.dispose();
      }
    },
  );
  it('bounds cosmetic time and turns without crossing the long side of a heading wrap', () => {
    const clock = new PresentationClock();
    expect(clock.advance(10, true)).toBe(0.1);
    expect(clock.advance(10, false)).toBe(0.1);
    expect(clock.advance(-2, true)).toBe(0.1);
    expect(clock.advance(Number.NaN, true)).toBe(0.1);
    expect(clock.advance(10, true, true)).toBe(0);
    expect(Math.abs(angleDelta(Math.PI - 0.1, -Math.PI + 0.1))).toBeCloseTo(0.2);
    const turned = turnToward(Math.PI - 0.1, -Math.PI + 0.1, 0.016);
    expect(turned).toBeGreaterThan(Math.PI - 0.1);
    expect(turned).toBeLessThan(Math.PI + 0.1);
    for (let x = -10; x < 10; x += 0.2)
      expect(Math.abs(waterHeight({ x, z: x * 0.7 }, 3, 0.22))).toBeLessThanOrEqual(0.22);
  });
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [844, 390],
    [360, 640],
  ] as const) {
    it(`projects the whole subject above/beside the actual ${width}×${height} reading panel`, () => {
      const { scene, camera } = studio(width, height);
      const panel =
        width > 700
          ? { left: width * 0.54, right: width - 12, top: 80, bottom: height - 12 }
          : { left: 10, right: width - 10, top: height * 0.48, bottom: height - 10 };
      const area = compositionArea(width, height, panel),
        center = new Vector3(5, 1, 3),
        extent = 2;
      applyCameraPose(
        camera,
        frameSubject(camera, width, height, center, extent, -1.3, 1.12, panel),
      );
      scene.render();
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12;
        for (const axis of ['xy', 'xz', 'yz']) {
          const p = center.add(
            new Vector3(
              axis === 'yz' ? 0 : Math.cos(a) * extent,
              axis === 'xz' ? 0 : Math.sin(a) * extent,
              axis === 'xy' ? 0 : (axis === 'yz' ? Math.cos(a) : Math.sin(a)) * extent,
            ),
          );
          const projected = Vector3.Project(
            p,
            Matrix.Identity(),
            scene.getTransformMatrix(),
            camera.viewport.toGlobal(width, height),
          );
          expect(projected.x).toBeGreaterThan(area.left);
          expect(projected.x).toBeLessThan(area.right);
          expect(projected.y).toBeGreaterThan(area.top);
          expect(projected.y).toBeLessThan(area.bottom);
          expect(projected.z).toBeGreaterThan(0);
          expect(projected.z).toBeLessThan(1);
        }
      }
    });
  }
  it('frames two people in one place beside a talk, however long its page is', () => {
    // The strip over a short answer had more square pixels than the ground beside it, so the
    // pair stood there half as tall, and a longer answer swung the shot round to the side.
    for (const [width, height] of [
      [1280, 631],
      [1280, 720],
      [1366, 641],
      [1440, 789],
      [1920, 945],
    ] as const) {
      const right = Math.min(780, width - 340);
      const areas = [220, 260, 300, 340, 400].map((tall) =>
        compositionArea(width, height, { left: 0, top: height - tall, right, bottom: height }),
      );
      for (const area of areas) {
        expect(area, `${width} × ${height}`).toEqual(areas[0]);
        expect(area.left, `${width} × ${height}`).toBeGreaterThan(right);
      }
    }
    // A panel across the whole foot, as on a phone, still leaves them the room above it.
    const phone = compositionArea(390, 664, { left: 0, top: 380, right: 390, bottom: 664 });
    expect(phone.bottom).toBeLessThan(380);
  });
  it('keeps a scene subject above the desktop chatbox and ignores a chatbox off to one side', () => {
    // The storm's nearest disciple once stood behind the chatbox at the frame's lower left.
    const chatbox = { left: 0, top: 588, right: 519, bottom: 720 };
    const panel = { left: 702, top: 137, right: 1253, bottom: 670, chatbox };
    const area = compositionArea(1280, 720, panel);
    expect(area.right).toBeLessThanOrEqual(panel.left);
    expect(area.bottom).toBeLessThanOrEqual(chatbox.top);
    expect(area.bottom - area.top).toBeGreaterThanOrEqual(720 * 0.45);
    // A chatbox beneath only a sliver of the area, or one that would leave too little, is left be.
    expect(compositionArea(1280, 720, { ...panel, chatbox: { ...chatbox, right: 120 } })).toEqual(
      compositionArea(1280, 720, { ...panel, chatbox: undefined }),
    );
    expect(
      compositionArea(1280, 720, { ...panel, chatbox: { ...chatbox, top: 300 } }).bottom,
    ).toBeGreaterThan(300);
  });
  it('animates imported rigs while preserving navigation, supported carrying and an exact camera/pose bookmark', async () => {
    vi.stubGlobal('document', { hidden: false });
    const { scene, camera, canvas } = studio(),
      library = new AssetLibrary(scene);
    await library.load(['simon', 'traveler', 'basket_fish'], () => {});
    const speaker = new Actor(library.instantiate('simon', 'speaker')),
      listener = new Actor(library.instantiate('traveler', 'listener'));
    speaker.root.position.set(1, 0, 1);
    listener.root.position.set(1, 0, -1);
    speaker.sampleAt('Idle', 0.4);
    listener.sampleAt('Carry', 0);
    listener.attach(library.instantiate('basket_fish', 'carried'));
    const positions = [speaker.root.position.clone(), listener.root.position.clone()],
      headings = [speaker.root.rotation.y, listener.root.rotation.y];
    const poses = [speaker.snapshotPose(), listener.snapshotPose()],
      cameraTarget = camera.target.clone(),
      radius = camera.radius;
    camera.lowerRadiusLimit = 16;
    camera.upperRadiusLimit = 46;
    const conversation = new ConversationPresentation(camera, canvas);
    const panel = { left: 300, right: 1100, top: 550, bottom: 880 };
    conversation.select('simon', speaker, listener, panel);
    for (let i = 0; i < 30; i++) conversation.tick(0.016, false);
    expect(speaker.playback.clip).toBe('Greet');
    expect(listener.playback.clip).toBe('Carry');
    expect(listener.playback.frame).toBe(0);
    const initialHand = posedVertices(speaker.root, 'forearm_right').map((p) => p.asArray());
    conversation.tick(0.1, false);
    expect(posedVertices(speaker.root, 'forearm_right').map((p) => p.asArray())).not.toEqual(
      initialHand,
    );
    expect(speaker.root.position.equals(positions[0]!)).toBe(true);
    expect(listener.root.position.equals(positions[1]!)).toBe(true);
    const time = canvas.dataset.conversationTime,
      frame = speaker.playback.frame;
    conversation.setPaused(true);
    conversation.tick(0.1, false);
    expect(canvas.dataset.conversationTime).toBe(time);
    expect(speaker.playback.frame).toBe(frame);
    conversation.select('simon', speaker, listener, { ...panel, top: 430 });
    conversation.tick(0.1, false);
    expect(canvas.dataset.conversationTime).toBe(time);
    conversation.setPaused(false);
    vi.stubGlobal('document', { hidden: true });
    conversation.tick(9, false);
    expect(canvas.dataset.conversationTime).toBe(time);
    vi.stubGlobal('document', { hidden: false });
    conversation.tick(0.1, true);
    expect(canvas.dataset.conversationTime).toBe('0.00');
    expect(speaker.playback.clip).toBe('Listen');
    conversation.clear();
    expect(speaker.snapshotPose()).toEqual(poses[0]);
    expect(listener.snapshotPose()).toEqual(poses[1]);
    expect([speaker.root.rotation.y, listener.root.rotation.y]).toEqual(headings);
    expect(camera.target.equals(cameraTarget)).toBe(true);
    expect(camera.radius).toBe(radius);
    expect(camera.lowerRadiusLimit).toBe(16);
    expect(camera.upperRadiusLimit).toBe(46);
    expect(canvas.dataset.conversation).toBeUndefined();
    conversation.clear();
    library.dispose();
  });
  it('wears a road’s edge in easy waves, where the widest had edges like a saw’s', () => {
    const { scene } = studio();
    for (const width of [1.2, 2.2, 3.4, 4.2]) {
      const path = wornPaths(scene, 'road-' + width, [[{ x: 0, z: 0 }, { x: 0, z: 60 }, width]]);
      const positions = path.getVerticesData('position')!;
      for (const side of [-1, 1]) {
        // How far out the earth reaches on this side, row by row along the way.
        const edge = new Map<string, { z: number; out: number }>();
        for (let i = 0; i < positions.length; i += 3) {
          const z = positions[i + 2]!,
            out = positions[i]! * side;
          if (z < 1 || z > 59) continue;
          const key = z.toFixed(3);
          if (out > (edge.get(key)?.out ?? 0)) edge.set(key, { z, out });
        }
        const rows = [...edge.values()].sort((a, b) => a.z - b.z);
        expect(rows.length).toBeGreaterThan(70);
        const turns = rows
          .slice(2)
          .map(({ out }, i) => Math.abs(out - 2 * rows[i + 1]!.out + rows[i]!.out));
        // It wanders still, and nowhere turns by more than a hand's breadth within a stride.
        const outs = rows.map((r) => r.out);
        expect(Math.max(...outs) - Math.min(...outs), `${width}`).toBeGreaterThan(0.15);
        expect(Math.max(...turns), `${width}`).toBeLessThan(0.3);
      }
    }
  });

  it('keeps painted path faces crisp and above their original sloping ground', () => {
    const { scene } = studio();
    const slope = (p: { x: number; z: number }) => p.x * 0.04 + p.z * 0.12;
    const path = wornPaths(scene, 'painted-slope', [[{ x: 0, z: 0 }, { x: 0, z: 5 }, 2]], slope);
    const positions = path.getVerticesData('position')!,
      colors = path.getVerticesData('color')!,
      indices = path.getIndices()!;
    expect(indices.length).toBeGreaterThan(0);
    for (let i = 0; i < positions.length; i += 3) {
      const lift = positions[i + 1]! - slope({ x: positions[i]!, z: positions[i + 2]! });
      expect(lift).toBeGreaterThan(0);
      expect(lift).toBeLessThan(0.05);
      // Within the way's worn width of its line, ends included.
      const x = positions[i]!,
        z = positions[i + 2]!;
      expect(Math.hypot(x, Math.max(0, -z, z - 5))).toBeLessThan(2 * 0.63 * 1.12 + 0.3);
    }
    // Each end is rounded off: past the end, the tread narrows toward the line.
    for (const end of [-1, 1]) {
      const past = [];
      for (let i = 0; i < positions.length; i += 3) {
        const beyond = end < 0 ? -positions[i + 2]! : positions[i + 2]! - 5;
        if (beyond > 0.01) past.push({ x: positions[i]!, beyond });
      }
      expect(Math.max(...past.map((p) => p.beyond))).toBeGreaterThan(1);
      for (const p of past.filter((p) => p.beyond > 0.9)) expect(Math.abs(p.x)).toBeLessThan(0.9);
    }
    for (let i = 0; i < indices.length; i += 3) {
      const swatches = [0, 1, 2].map((n) =>
        colors.slice(indices[i + n]! * 4, indices[i + n]! * 4 + 4),
      );
      expect(swatches[1]).toEqual(swatches[0]);
      expect(swatches[2]).toEqual(swatches[0]);
    }
  });
  /**
   * The road's and the farm's ground was one flat green under hard-edged discs up to five metres
   * across, while every other place was painted in broad tones blended from tile to tile.
   */
  it('paints a floor in place, corner by corner, meeting the backdrop at the reserve’s edge', () => {
    const { scene } = studio();
    const floor = MeshBuilder.CreateGround(
      'reserved-floor',
      { width: 60, height: 60, subdivisions: 60 },
      scene,
    );
    const source = [...floor.getVerticesData('position')!];
    const indices = [...floor.getIndices()!];
    const count = scene.meshes.length;
    paintGround(floor, 'dry', {
      reserve: { minX: -24, maxX: 24, minZ: -24, maxZ: 24 },
    });
    // The paint is the floor's own: no layer is laid over it.
    expect(scene.meshes.length).toBe(count);
    expect(floor.getVerticesData('position')).toEqual(source);
    expect([...floor.getIndices()!]).toEqual(indices);
    const colors = floor.getVerticesData('color')!;
    const swatch = (x: number, z: number) => {
      const index = source.findIndex((p, i) => i % 3 === 0 && p === x && source[i + 2] === z);
      return [...colors.slice((index / 3) * 4, (index / 3) * 4 + 3)];
    };
    const close = (x: number, z: number, shade: number) => {
      const plain = groundColor({ x, z }, 'dry');
      [plain.r, plain.g, plain.b].forEach((v, i) =>
        expect(swatch(x, z)[i], `${x},${z}`).toBeCloseTo(v * (1 + tileShade(x, z) * shade), 5),
      );
    };
    // Well inside, each corner carries its own small shade; it fades over the last six metres.
    for (const [x, z] of [
      [0, 0],
      [18, 0],
      [-18, 18],
    ] as const)
      close(x, z, 1);
    close(21, 0, 0.5);
    for (const [x, z] of [
      [24, 0],
      [-24, 0],
      [0, 24],
      [0, -24],
      [30, 30],
    ] as const)
      close(x, z, 0);
  });
  it('gives ground patches and path ribbons upward normals without making accents interactive', () => {
    const { scene } = studio();
    const mosaic = groundMosaic(
      scene,
      'test-earth',
      { min: -5, max: 5 },
      () => true,
      () => 0,
    );
    const interior = groundMosaic(
      scene,
      'test-interior-earth',
      { min: -5, max: 5 },
      () => true,
      () => 0,
      true,
    );
    const interiorPositions = interior.getVerticesData('position')!;
    for (let i = 0; i < interiorPositions.length; i += 3) {
      expect(Math.abs(interiorPositions[i]!)).toBeLessThanOrEqual(5);
      expect(Math.abs(interiorPositions[i + 2]!)).toBeLessThanOrEqual(5);
    }
    const path = wornPaths(scene, 'test-path', [
      [{ x: 0, z: 0 }, { x: 0, z: 5 }, 2],
      [{ x: 0, z: 0 }, { x: 0, z: 0 }, 2],
    ]);
    for (const mesh of [mosaic, interior, path]) {
      const p = mesh.getVerticesData('position')!,
        normals = mesh.getVerticesData('normal')!;
      expect(p.every(Number.isFinite)).toBe(true);
      expect(normals.filter((_, i) => i % 3 === 1).every((y) => y > 0.99)).toBe(true);
    }
    expect(mosaic.isPickable).toBe(false);
    const feedback = new ActionFeedback(scene);
    feedback.play('Repair', { x: 1, z: 2 }, 0, false);
    const ring = scene.getMeshByName('accepted-work-accent')!;
    expect(ring.isEnabled()).toBe(true);
    expect(ring.isPickable).toBe(false);
    for (let i = 0; i < 30; i++) feedback.tick(0.1, false, false);
    expect(ring.isEnabled()).toBe(true);
    for (let i = 0; i < 15; i++) feedback.tick(0.1, true, false);
    expect(ring.isEnabled()).toBe(false);
    feedback.play('Use', { x: 0, z: 0 }, 0, true);
    expect(ring.isEnabled()).toBe(false);
    feedback.dispose();
    expect(scene.getMeshByName('accepted-work-accent')).toBeNull();
  });
  it('keeps ten complete tableaux, with an answer separate from the rowing invitation', () => {
    expect(Object.keys(lakeCompositions)).toEqual(sceneBeats.map((b) => b.id));
    expect(lakeCompositions.answer.simon).toBe('Respond');
    expect(lakeCompositions.invitation.simon).toBe('Row');
    expect(lakeCompositions.answer.target).not.toEqual(lakeCompositions.invitation.target);
    expect(personIdentity('Original narration')).toBeUndefined();
    expect(personIdentity('Miriam')?.asset).toBe('miriam');
    expect(personIdentity('home-farm')?.asset).toBe('leah');
  });
  it('delivers every identity portrait within 384 KiB and every region within the RFC-010 allowance', () => {
    const directory = 'public/assets/portraits/';
    expect(
      readdirSync(directory)
        .map((n) => n.replace('.webp', ''))
        .sort(),
    ).toEqual([...ACTOR_ASSETS, ...Object.keys(OWN_DRESSES)].sort());
    let portraitBytes = 0;
    for (const id of [...ACTOR_ASSETS, ...Object.keys(OWN_DRESSES)]) {
      const bytes = readFileSync(directory + id + '.webp');
      portraitBytes += bytes.length;
      expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
      expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
    }
    expect(portraitBytes).toBeLessThanOrEqual(384 * 1024);
    const baseline = JSON.parse(
      readFileSync('docs/verification/rfc010/baseline-inventories.json', 'utf8'),
    ) as Record<ExplorationRegion, { bytes: number }>;
    const regions = Object.fromEntries(
      Object.entries(baseline).map(([region, old]) => {
        const assets = explorationAssets(region as ExplorationRegion);
        const bytes = assets.reduce(
          (sum, n) => sum + readFileSync('public/assets/models/' + n + '.glb').length,
          0,
        );
        expect(bytes - old.bytes, region).toBeLessThanOrEqual(768 * 1024);
        return [region, { assets, bytes, baselineBytes: old.bytes, addedBytes: bytes - old.bytes }];
      }),
    );
    if (process.env.PRESENCE_REVIEW_OUTPUT) {
      const inspect = (directory: string, extension: string) =>
        Object.fromEntries(
          readdirSync(directory)
            .filter((n) => n.endsWith(extension))
            .sort()
            .map((name) => {
              const buffer = readFileSync(directory + name);
              return [
                name.replace(extension, ''),
                { bytes: buffer.length, sha256: createHash('sha256').update(buffer).digest('hex') },
              ];
            }),
        );
      writeFileSync(
        process.env.PRESENCE_REVIEW_OUTPUT,
        JSON.stringify(
          {
            baselineCommit: 'd388fec',
            models: inspect('public/assets/models/', '.glb'),
            portraits: inspect(directory, '.webp'),
            portraitBytes,
            regions,
          },
          null,
          2,
        ) + '\n',
      );
    }
  });
});

describe('the roof account’s doorway', () => {
  it('is crowded until the man rises, then parts to leave his way out clear', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = action(district(), 'roof-enter');
    const roof = new RoofRegion(engine, state);
    try {
      await roof.load(() => {});
      const actors = (roof as unknown as { actors: Map<string, Actor> }).actors;
      const crowd = [...actors].filter(([name]) => name.startsWith('doorway-listener-'));
      expect(crowd.length).toBeGreaterThanOrEqual(4);
      const where = () => crowd.map(([, a]) => ({ x: a.root.position.x, z: a.root.position.z }));
      for (const checkpoint of ROOF_SCENES) {
        roof.update(state);
        expect(state.campaign.roof.checkpoint).toBe(checkpoint);
        if (checkpoint === 'rise') {
          // They are still about the door as he rises, and step aside while he stoops for his
          // mat, before he sets out at 2.6 s, rather than standing elsewhere at once.
          expect(where().some((p) => Math.abs(p.x) < 1)).toBe(true);
          const staged = roof as unknown as { time: number; compose(dt: number): void };
          staged.time = 2.1;
          staged.compose(0);
        }
        const people = where();
        if (checkpoint === 'rise' || checkpoint === 'amazement') {
          // He walks out along x = 0 from the room's middle through the door at z = -6.
          for (const p of people) expect(Math.abs(p.x), checkpoint).toBeGreaterThan(1.1);
        } else {
          // "Not even around the door": someone stands in it, inside and out.
          expect(
            people.some((p) => Math.abs(p.x) < 1 && p.z > -6 && p.z < -4),
            checkpoint,
          ).toBe(true);
          expect(
            people.some((p) => Math.abs(p.x) < 1 && p.z < -6.4),
            checkpoint,
          ).toBe(true);
        }
        // Nobody stands inside another, or inside one of the seated and standing neighbors.
        const everyone = [...actors]
          .filter(([name]) => /^(doorway-listener|neighbor)-/.test(name))
          .map(([, a]) => a.root.position);
        for (let i = 0; i < everyone.length; i++)
          for (let j = i + 1; j < everyone.length; j++)
            expect(
              Math.hypot(everyone[i]!.x - everyone[j]!.x, everyone[i]!.z - everyone[j]!.z),
              checkpoint,
            ).toBeGreaterThan(0.7);
        // The scene's own Continue names the scene being left.
        if (checkpoint !== 'amazement')
          state = transition(state, { type: 'roof-next', checkpoint });
      }
    } finally {
      roof.dispose();
    }
  });

  /**
   * Mark 2:3–4. The four and the mat straddled the house's front wall beside the door, two of
   * them standing inside the room they could not reach, and stood there from the first frame.
   */
  it('brings the four up the lane with the mat to the crowd outside the front wall', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = action(district(), 'roof-enter');
    const roof = new RoofRegion(engine, state);
    try {
      await roof.load(() => {});
      state = transition(state, { type: 'roof-next', checkpoint: 'house' });
      roof.update(state);
      expect(state.campaign.roof.checkpoint).toBe('bearers');
      const staged = roof as unknown as { time: number; compose(dt: number): void };
      const group = [0, 1, 2, 3]
        .map((i) => roof.scene.getTransformNodeByName('bearer-' + i)!)
        .concat(roof.scene.getTransformNodeByName('patient')!);
      const mat = roof.scene.getTransformNodeByName('lowered-mat')!;
      const where = () => group.concat(mat).map((n) => n.position.clone());
      let last = where();
      expect(last[0]!.z).toBeLessThan(-10);
      for (let time = 0.05; time <= 4.001; time += 0.05) {
        staged.time = time;
        staged.compose(0.05);
        const now = where();
        for (const [k, p] of now.entries()) {
          // Outside the front wall at z = -6, with its 0.3 m thickness and a body's width.
          expect(p.z, `${k} at ${time.toFixed(2)}`).toBeLessThan(-6.5);
          expect(Vector3.Distance(p, last[k]!), `${k} at ${time.toFixed(2)}`).toBeLessThan(0.12);
        }
        last = now;
      }
      // Come to a stop, each stands at his end of a pole, faced to the crowd at the door.
      const actors = (roof as unknown as { actors: Map<string, Actor> }).actors;
      for (const i of [0, 1, 2, 3])
        expect(Math.cos(actors.get('bearer-' + i)!.root.rotation.y), 'bearer-' + i).toBeCloseTo(
          -1,
          5,
        );
    } finally {
      roof.dispose();
    }
  });

  /**
   * Up onto the opened roof and back down into the room the camera eased for 2.4 s, while
   * the roof and the bearers on it appeared or vanished in its first frame.
   */
  it('cuts, rather than eases, between the room and the roof', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = action(district(), 'roof-enter');
    const roof = new RoofRegion(engine, state);
    try {
      await roof.load(() => {});
      const shots = (roof as unknown as { shots: { moving: boolean } }).shots;
      for (const checkpoint of ROOF_SCENES.slice(0, -1)) {
        state = transition(state, { type: 'roof-next', checkpoint });
        roof.update(state);
        const next = state.campaign.roof.checkpoint!;
        const place = checkpoint === 'roof' || next === 'roof';
        expect(shots.moving, `${checkpoint} to ${next}`).toBe(!place);
      }
    } finally {
      roof.dispose();
    }
  });
  it('seats the neighbors who sit on a bench, not on the bare floor', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    const roof = new RoofRegion(engine, action(district(), 'roof-enter'));
    try {
      await roof.load(() => {});
      roof.renderFrame();
      const actors = (roof as unknown as { actors: Map<string, Actor> }).actors;
      const seated = [...actors.values()].filter((a) => a.playback.clip === 'BenchSit');
      expect(seated.length).toBeGreaterThanOrEqual(2);
      const bench = roof.scene.getTransformNodeByName('house-bench')!;
      expect(bench).toBeTruthy();
      let min = new Vector3(Infinity, Infinity, Infinity),
        max = new Vector3(-Infinity, -Infinity, -Infinity);
      for (const mesh of bench.getChildMeshes()) {
        mesh.computeWorldMatrix(true);
        const b = mesh.getBoundingInfo().boundingBox;
        min = Vector3.Minimize(min, b.minimumWorld);
        max = Vector3.Maximize(max, b.maximumWorld);
      }
      for (const a of seated) {
        const p = a.root.position;
        // Over the seat, in the bench pose and at the height every bench sitter takes: the
        // older floor 'Sit' stood the skirt out from the lap like a barrel.
        expect(p.x).toBeGreaterThan(min.x);
        expect(p.x).toBeLessThan(max.x);
        expect(p.z).toBeGreaterThan(min.z);
        expect(p.z).toBeLessThan(max.z);
        expect(p.y).toBeCloseTo(0.14, 5);
      }
    } finally {
      roof.dispose();
    }
  });
});

describe('Into the deep follows Luke’s order of places', () => {
  it('stands Jesus on the shore before he boards, and brings Simon to his knees, clear of the net', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: true });
      const box = (name: string) => {
        const node = lake.scene.getTransformNodeByName(name)!;
        let min = new Vector3(Infinity, Infinity, Infinity),
          max = new Vector3(-Infinity, -Infinity, -Infinity);
        for (const mesh of node.getChildMeshes()) {
          mesh.computeWorldMatrix(true);
          const b = mesh.getBoundingInfo().boundingBox;
          min = Vector3.Minimize(min, b.minimumWorld);
          max = Vector3.Maximize(max, b.maximumWorld);
        }
        return { min, max };
      };
      for (const id of SCENE_IDS) {
        lake.update(state);
        lake.renderFrame();
        const jesus = lake.scene.getTransformNodeByName('lake-jesus')!;
        if (id === 'gathering') {
          // Luke 5:1–2: by the lake, both boats empty, the fishermen ashore at their nets.
          expect(jesus.parent).toBeNull();
          expect(jesus.position.x).toBeLessThan(-12);
        } else if (id !== 'return') expect(jesus.parent, id).not.toBeNull();
        if (id === 'astonishment' || id === 'calling') {
          const simon = box('lake-simon'),
            teacher = box('lake-jesus'),
            net = box('lake-net-folded');
          // Along the boat, his reach ends at the teacher's knees.
          expect(teacher.min.z - simon.max.z, id).toBeLessThan(0.45);
          expect(teacher.min.z - simon.max.z, id).toBeGreaterThan(-0.05);
          expect(simon.min.z - net.max.z, `${id}: the net lies behind him`).toBeGreaterThan(0);
        }
        state = transition(state, { type: 'advance-scene', checkpoint: id });
      }
    } finally {
      lake.dispose();
    }
  }, 15_000);

  /**
   * The partners' boat slid sideways through Simon's, bow through the teacher and the net, with
   * both men standing in it and nobody at the oars.
   */
  it('rows the partners round Simon’s bow, never through his hull, there and home', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.update(state);
      lake.renderFrame();
      const staged = lake as unknown as {
        entrance: number;
        actors: Map<string, Actor>;
        positionScene(dt: number): void;
      };
      const boats = [0, 1].map((i) => lake.scene.getTransformNodeByName('lake-boat-' + i)!);
      const lying = () =>
        boats.map((b) => ({ x: b.position.x, z: b.position.z, yaw: b.rotation.y }));
      const john: string[] = [];
      for (const id of SCENE_IDS.slice(0, -1)) {
        state = transition(state, { type: 'advance-scene', checkpoint: id });
        const to = state.episode.checkpoint!;
        lake.update(state);
        for (let entrance = 0; entrance <= 9.001; entrance += 0.05) {
          staged.entrance = entrance;
          staged.positionScene(0);
          const [simon, partners] = lying();
          expect(
            clearance(simon!, partners!),
            `${id} to ${to} at ${entrance.toFixed(2)}`,
          ).toBeGreaterThan(-0.005);
          if (to === 'partners') john.push(staged.actors.get('john')!.playback.clip);
        }
      }
      expect(state.episode.checkpoint).toBe('return');
      // John rows them over, and only then takes hold of the net.
      expect([...new Set(john)]).toEqual(['Row', 'Haul']);
      expect(john.indexOf('Haul') * 0.05).toBeCloseTo(3.9, 0);
    } finally {
      lake.dispose();
    }
  }, 15_000);

  /**
   * Its headrope dipped under the lake with the boat's rise and roll, and for seconds at a time
   * the floats lay in a ring joined by nothing.
   */
  it('keeps the cast net’s headrope above the water however the boat rides', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      const net = lake.scene.getTransformNodeByName('lake-net-cast')!;
      const water = lake.scene.getMeshByName('open-water')!;
      const staged = lake as unknown as {
        entrance: number;
        time: number;
        positionScene(dt: number): void;
      };
      let casts = 0,
        lowest = Infinity,
        highest = -Infinity;
      for (const id of SCENE_IDS) {
        lake.update(state);
        if (net.isEnabled()) {
          casts++;
          for (let k = 0; k < 600; k++) {
            staged.entrance = staged.time = k * 0.1;
            staged.positionScene(0);
            net.parent!.computeWorldMatrix(true);
            const world = net.computeWorldMatrix(true);
            // All round the rim, a little over a metre from its middle.
            for (let a = 0; a < 8; a++) {
              const rim = Vector3.TransformCoordinates(
                new Vector3(
                  Math.cos((a * Math.PI) / 4) * 1.1,
                  0,
                  Math.sin((a * Math.PI) / 4) * 1.1,
                ),
                world,
              );
              const above = rim.y - water.getAbsolutePosition().y;
              lowest = Math.min(lowest, above);
              highest = Math.max(highest, above);
            }
          }
        }
        state = transition(state, { type: 'advance-scene', checkpoint: id });
      }
      expect(casts).toBeGreaterThan(0);
      expect(lowest).toBeGreaterThan(0.02);
      expect(highest).toBeLessThan(0.07);
    } finally {
      lake.dispose();
    }
  }, 15_000);

  /**
   * Luke 5:2–3. The two boats rode five metres out while the fishermen washed their nets, and as
   * he taught from Simon's boat the four were in their places at once, the crowd shuffled into
   * new rows, and the nets on the sand were gone, while the camera had barely begun to move.
   */
  it('walks the four aboard the boats drawn up at the waterline before Simon puts out', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    const state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.update(state);
      lake.renderFrame();
      expect(state.episode.checkpoint).toBe('gathering');
      const boats = [0, 1].map((i) => lake.scene.getTransformNodeByName('lake-boat-' + i)!);
      // Drawn up along the waterline, the land-side gunwale over the sloping sand.
      for (const boat of boats) expect(boat.position.x).toBeLessThan(-10);
      lake.update(transition(state, { type: 'advance-scene', checkpoint: 'gathering' }));
      const staged = lake as unknown as { entrance: number; positionScene(dt: number): void };
      const four = ['jesus', 'simon', 'james', 'john'].map((id) =>
        lake.scene.getTransformNodeByName('lake-' + id)!,
      );
      const crowd = Array.from({ length: 8 }, (_, i) =>
        lake.scene.getTransformNodeByName('shore-listener-' + i)!,
      );
      const everyone = [...four, ...crowd];
      const where = () => {
        for (const b of boats) b.computeWorldMatrix(true);
        return everyone.map((n) => n.computeWorldMatrix(true) && n.getAbsolutePosition().clone());
      };
      let last: Vector3[] | undefined;
      for (let entrance = 0; entrance <= 9.001; entrance += 0.05) {
        staged.entrance = entrance;
        staged.positionScene(0);
        const now = where();
        // The boats wait at the waterline until all four are aboard.
        if (entrance < 2.99)
          for (const b of boats) expect(b.position.x, `${entrance}`).toBeLessThan(-10);
        if (last)
          for (const [i, p] of now.entries())
            expect(
              Math.hypot(p.x - last[i]!.x, p.z - last[i]!.z),
              `${everyone[i]!.name} at ${entrance.toFixed(2)}`,
            ).toBeLessThan(0.12);
        // Nobody walks through anybody, on the sand or over the gunwale.
        if (entrance < 3)
          for (let a = 0; a < now.length; a++)
            for (let b = a + 1; b < now.length; b++)
              expect(
                Math.hypot(now[a]!.x - now[b]!.x, now[a]!.z - now[b]!.z),
                `${everyone[a]!.name} and ${everyone[b]!.name} at ${entrance.toFixed(2)}`,
              ).toBeGreaterThan(0.55);
        last = now;
      }
      for (const n of four) expect(n.parent, n.name).not.toBeNull();
      expect(lake.scene.getTransformNodeByName('shore-washing-net')!.isEnabled()).toBe(true);
    } finally {
      lake.dispose();
    }
  }, 15_000);

  /** Luke 5:4–6: the net was spread on the water, and then full, in the scene's first frame. */
  it('lets the net down to spread on the water, and draws it up laden from under it', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.renderFrame();
      const staged = lake as unknown as { entrance: number; positionScene(dt: number): void };
      const cast = lake.scene.getTransformNodeByName('lake-net-cast')!;
      const full = lake.scene.getTransformNodeByName('lake-net-full')!;
      for (const id of SCENE_IDS.slice(0, SCENE_IDS.indexOf('abundance') + 1)) {
        if (id === 'gathering') continue;
        state = transition(state, {
          type: 'advance-scene',
          checkpoint: SCENE_IDS[SCENE_IDS.indexOf(id) - 1]!,
        });
        lake.update(state);
        if (id !== 'lowering' && id !== 'abundance') continue;
        expect(state.episode.checkpoint).toBe(id);
        const net = id === 'lowering' ? cast : full;
        // Spread as wide as the cast net lies, or as high as the laden net rides.
        const measure = () => (id === 'lowering' ? net.scaling.z : net.position.y);
        staged.entrance = 0;
        staged.positionScene(0);
        if (id === 'lowering') expect(measure()).toBeLessThan(0.2);
        else expect(measure()).toBeLessThan(-0.3);
        let last = measure();
        for (let entrance = 0.05; entrance <= 4.001; entrance += 0.05) {
          staged.entrance = entrance;
          staged.positionScene(0);
          expect(Math.abs(measure() - last), `${id} at ${entrance.toFixed(2)}`).toBeLessThan(0.08);
          last = measure();
        }
        if (id === 'lowering') expect(measure()).toBe(1);
        else {
          // Drawn up to the surface, too heavy to lift aboard (Luke 5:6): its bulk stays under
          // the water and only its heaped top rides above it, below Simon's gunwale.
          expect(measure()).toBeGreaterThan(0.2);
          for (const node of lake.scene.transformNodes) node.computeWorldMatrix(true);
          let top = -Infinity,
            bottom = Infinity;
          for (const mesh of net.getChildMeshes()) {
            const box = mesh.getBoundingInfo().boundingBox;
            mesh.computeWorldMatrix(true);
            top = Math.max(top, box.maximumWorld.y);
            bottom = Math.min(bottom, box.minimumWorld.y);
          }
          const water = -0.16;
          expect(bottom).toBeLessThan(water - 0.5);
          expect(top - water).toBeLessThan(0.8);
          expect(top - water).toBeGreaterThan(0.4);
        }
      }
    } finally {
      lake.dispose();
    }
  }, 15_000);

  /**
   * The net let down was a round that reached in under the boat, and a cork came up through the
   * floor by Jesus' feet each time the hull sank to it.
   */
  it('lets the net down beside the boat, and never up through its floor', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
      lake.renderFrame();
      const staged = lake as unknown as {
        entrance: number;
        time: number;
        positionScene(dt: number): void;
      };
      const boats = [0, 1].map((i) => lake.scene.getTransformNodeByName('lake-boat-' + i)!);
      const nets = (['cast', 'full'] as const).map((id) => ({
        net: lake.scene.getTransformNodeByName('lake-net-' + id)!,
        points: modelVertices(('net_' + id) as 'net_cast').map((v) => new Vector3(v.x, v.y, v.z)),
      }));
      const widest = Math.max(
        ...modelVertices('boat')
          .filter((v) => v.y > 0.05 && v.y < 0.45 && Math.abs(v.z) < 1.3)
          .map((v) => Math.abs(v.x)),
      );
      expect(widest).toBeGreaterThan(0.5);
      let looked = 0;
      const beside = (when: string) => {
        for (const { net, points } of nets) {
          if (!net.isEnabled()) continue;
          for (const boat of boats) {
            const space = net
              .computeWorldMatrix(true)
              .multiply(Matrix.Invert(boat.computeWorldMatrix(true)));
            for (const point of points) {
              const at = Vector3.TransformCoordinates(point, space);
              // Whatever is as high as the boat's floor, or nearly, and below its gunwale.
              if (at.y < 0.03 || at.y > 0.6 || Math.abs(at.z) > 1.3) continue;
              looked++;
              if (Math.abs(at.x) < widest)
                expect.fail(`${net.name} in ${boat.name}: ${when}, ${at}`);
            }
          }
        }
      };
      for (const id of SCENE_IDS.slice(0, SCENE_IDS.indexOf('partners'))) {
        state = transition(state, { type: 'advance-scene', checkpoint: id });
        lake.update(state);
        if (!['lowering', 'abundance', 'partners'].includes(state.episode.checkpoint!)) {
          staged.entrance = 60;
          staged.positionScene(0);
          continue;
        }
        for (let frame = 0; frame < 150; frame++) {
          staged.time += 0.1;
          staged.positionScene(0.1);
          beside(`${state.episode.checkpoint} ${(frame / 10).toFixed(1)}`);
        }
      }
      expect(looked).toBeGreaterThan(1000);
    } finally {
      lake.dispose();
    }
  }, 60_000);

  /**
   * The ring of corks was gone as the catch began, and Simon's cords ran down to bare water until
   * the laden net came up: drawn in now, it meets the net rising under it.
   */
  it('draws in the net that was let down until the laden one has come up in its place', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
      lake.renderFrame();
      const staged = lake as unknown as { entrance: number; positionScene(dt: number): void };
      for (const id of SCENE_IDS.slice(0, SCENE_IDS.indexOf('abundance'))) {
        state = transition(state, { type: 'advance-scene', checkpoint: id });
        lake.update(state);
        staged.entrance = 60;
        staged.positionScene(0);
      }
      expect(state.episode.checkpoint).toBe('abundance');
      const [cast, full] = ['cast', 'full'].map((id) =>
        lake.scene.getTransformNodeByName('lake-net-' + id)!,
      );
      const boat = lake.scene.getTransformNodeByName('lake-boat-0')!;
      const cords = lake.scene.getMeshByName('net-working-cords')!;
      let last: Vector3 | undefined,
        drawn = 0;
      for (let entrance = 0; entrance <= 4.001; entrance += 0.05) {
        staged.entrance = entrance;
        staged.positionScene(0);
        const when = entrance.toFixed(2);
        const surface = Vector3.TransformCoordinates(
          full!.position,
          boat.computeWorldMatrix(true),
        ).y;
        // One or the other is always there to see: the ring, or the net's own rim above water.
        if (cast!.isEnabled()) drawn++;
        else expect(surface, when).toBeGreaterThan(-0.16);
        // Where the cord to Simon's left hand is tied.
        const data = cords.getVerticesData('position')!;
        const tied = Vector3.FromArray(data, 6);
        if (last) expect(Vector3.Distance(tied, last), when).toBeLessThan(0.12);
        last = tied;
      }
      expect(drawn).toBeGreaterThan(10);
      expect(cast!.isEnabled()).toBe(false);
      // Nor is there a ring left over as the partners come.
      state = transition(state, { type: 'advance-scene', checkpoint: 'abundance' });
      lake.update(state);
      expect(cast!.isEnabled()).toBe(false);
      staged.entrance = 60;
      staged.positionScene(0);
      // Emptied into both boats, the laden net comes in to the gunwale before it is stowed.
      const folded = lake.scene.getTransformNodeByName('lake-net-folded')!;
      state = transition(state, { type: 'advance-scene', checkpoint: 'partners' });
      lake.update(state);
      const hung = full!.position.x;
      let size = full!.scaling.x;
      for (let entrance = 0; entrance < 0.96; entrance += 0.05) {
        staged.entrance = entrance;
        staged.positionScene(0);
        expect([full!.isEnabled(), folded.isEnabled()], entrance.toFixed(2)).toEqual([true, false]);
        expect(size - full!.scaling.x).toBeLessThan(0.08);
        size = full!.scaling.x;
      }
      expect(size).toBeLessThan(0.4);
      expect(full!.position.x).toBeLessThan(hung - 0.3);
      staged.entrance = 1.05;
      staged.positionScene(0);
      expect([full!.isEnabled(), folded.isEnabled()]).toEqual([false, true]);
    } finally {
      lake.dispose();
    }
  }, 15_000);

  /**
   * Luke 5:7: "They came." Rowing round Simon's bow, the partners went out of the picture behind
   * the words. The view's slow drift was also added all at once as each crossing ended.
   */
  it.each([
    [1280, 800],
    [390, 844],
    [844, 390],
  ] as const)('keeps the partners in view all the way to him at %i×%i', async (width, height) => {
    const { canvas } = studio(width, height);
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    const panel =
      height < 500
        ? { left: 326, right: width - 12, top: 76, bottom: height - 10 }
        : width > 700
          ? { left: width * 0.66, right: width - 12, top: 200, bottom: height - 12 }
          : { left: 10, right: width - 10, top: height * 0.48, bottom: height - 10 };
    lake.setReadingBounds(panel);
    const area = compositionArea(width, height, panel);
    try {
      await lake.load(() => {});
      lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
      lake.renderFrame();
      const staged = lake as unknown as {
        entrance: number;
        time: number;
        positionScene(dt: number): void;
      };
      for (const id of SCENE_IDS.slice(0, SCENE_IDS.indexOf('partners'))) {
        state = transition(state, { type: 'advance-scene', checkpoint: id });
        lake.update(state);
        staged.entrance = 60;
        // Long enough into the scene for the drift to be at its widest.
        staged.time = 7.5;
        staged.positionScene(0);
      }
      expect(state.episode.checkpoint).toBe('partners');
      const turn = () => [lake.camera.alpha, lake.camera.beta, lake.camera.radius / 20];
      staged.entrance = 0;
      staged.time = 0;
      staged.positionScene(0);
      let last = turn();
      for (let entrance = 0; entrance <= 6; entrance += 0.05) {
        staged.entrance = entrance;
        staged.time = entrance;
        staged.positionScene(0);
        lake.camera.getViewMatrix(true);
        lake.scene.updateTransformMatrix(true);
        const now = turn();
        now.forEach((value, i) =>
          expect(Math.abs(value - last[i]!), `${i} at ${entrance.toFixed(2)}`).toBeLessThan(0.02),
        );
        // Nothing to come to at the end: the last of the way is as gentle as the rest.
        if (entrance > 4)
          now
            .slice(0, 2)
            .forEach((value, i) =>
              expect(Math.abs(value - last[i]!), `${i} at ${entrance.toFixed(2)}`).toBeLessThan(
                0.002,
              ),
            );
        last = now;
        for (const who of ['jesus', 'simon', 'james', 'john']) {
          const node = lake.scene.getTransformNodeByName('lake-' + who)!;
          for (const boat of [0, 1])
            lake.scene.getTransformNodeByName('lake-boat-' + boat)!.computeWorldMatrix(true);
          node.computeWorldMatrix(true);
          const point = Vector3.Project(
            node.getAbsolutePosition().add(new Vector3(0, 1.2, 0)),
            Matrix.Identity(),
            lake.scene.getTransformMatrix(),
            lake.camera.viewport.toGlobal(width, height),
          );
          const label = `${who} at ${entrance.toFixed(2)}`;
          expect(point.x, label).toBeGreaterThan(area.left);
          expect(point.x, label).toBeLessThan(area.right);
          expect(point.y, label).toBeGreaterThan(area.top);
          expect(point.y, label).toBeLessThan(area.bottom);
        }
      }
    } finally {
      lake.dispose();
    }
  });

  /** Luke 5:7: the partners come alongside the laden net, not over it. */
  /** Luke 5:6–7: the laden net rides between the hulls, never through either boat's floor. */
  it('keeps the laden net outside both hulls as it is hauled and the partners come alongside', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      const staged = lake as unknown as { entrance: number; positionScene(dt: number): void };
      for (const id of SCENE_IDS) {
        lake.update(state);
        if (id === 'abundance' || id === 'partners') {
          staged.entrance = 30;
          staged.positionScene(0);
          for (const node of lake.scene.transformNodes) node.computeWorldMatrix(true);
          for (const boat of [0, 1]) {
            // In each boat's own frame: how wide its hull is at each height.
            const root = lake.scene.getTransformNodeByName('lake-boat-' + boat)!;
            const local = Matrix.Invert(root.computeWorldMatrix(true));
            const points = (meshes: AbstractMesh[]) =>
              meshes.flatMap((mesh) => {
                const data = mesh.getPositionData() ?? [];
                const world = mesh.computeWorldMatrix(true).multiply(local);
                return Array.from({ length: data.length / 3 }, (_, i) =>
                  Vector3.TransformCoordinates(Vector3.FromArray(data, i * 3), world),
                );
              });
            const hull = points(
              root.getChildMeshes().filter((m) => m.metadata?.assetId === 'boat'),
            );
            const band = (y: number) => Math.floor(y * 20);
            const width = new Map<number, number>();
            let length = 0;
            for (const p of hull) {
              width.set(band(p.y), Math.max(width.get(band(p.y)) ?? 0, Math.abs(p.x)));
              length = Math.max(length, Math.abs(p.z));
            }
            const keel = Math.min(...hull.map((p) => p.y));
            const inside = points(
              lake.scene.getTransformNodeByName('lake-net-full')!.getChildMeshes(),
            ).filter(
              (p) =>
                p.y > keel &&
                width.has(band(p.y)) &&
                Math.abs(p.z) < length - 0.3 &&
                Math.abs(p.x) < width.get(band(p.y))! - 0.04,
            );
            expect(inside.length, `${id}: the net within boat ${boat}`).toBe(0);
          }
        }
        state = transition(state, { type: 'advance-scene', checkpoint: id });
      }
    } finally {
      lake.dispose();
    }
  });

  /** Luke 5:7: both boats were full in the first frame, the partners' still far off. */
  /**
   * Luke 5:4–11: "Put out into the deep" lay a dozen steps off the beach, in the picture still at
   * the catch. And each of the four was found standing, seated or kneeling between one frame and
   * the next: Simon from his oars to his feet, and from the net to Jesus' knees.
   */
  it('puts out from the shore, and has each of the four move from one place to the next', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let now = 1000;
    vi.stubGlobal('performance', { now: () => now });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.update(state);
      lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
      lake.setPaused(false);
      lake.renderFrame();
      const inBoat = ['jesus', 'simon', 'james', 'john'].map((id, i) => ({
        id,
        root: lake.scene.getTransformNodeByName('lake-' + id)!,
        boat: lake.scene.getTransformNodeByName('lake-boat-' + (i < 2 ? 0 : 1))!,
      }));
      // Each oar's blade, and the net folded in the boat, as they lie in their own hull. The oars
      // swung aft, stopped and were shipped in a single frame, sixty centimeters at a time.
      const things = [0, 1].flatMap((boat) =>
        (['left', 'right'] as const).map((side) => ({
          name: `boat-${boat}-oar-${side}`,
          node: lake.scene.getTransformNodeByName(`boat-${boat}-oar-${side}`)!,
          reach: 1.6,
        })),
      );
      things.push({
        name: 'folded net',
        node: lake.scene.getTransformNodeByName('lake-net-folded')!,
        reach: 0,
      });
      const lie = () =>
        things.map(({ node, reach }) =>
          Vector3.TransformCoordinates(
            new Vector3(0, 0, reach),
            node
              .computeWorldMatrix(true)
              .multiply(Matrix.Invert((node.parent as TransformNode).computeWorldMatrix(true))),
          ),
        );
      let lay = lie();
      /** Where each one's head and hips are in the boat with him. */
      const seen = () =>
        inBoat.map(({ root, boat }) => {
          const into = Matrix.Invert(boat.computeWorldMatrix(true));
          return ['head', 'body'].map((joint) => {
            const points = posedVertices(root, joint);
            const middle = points
              .reduce((sum, v) => sum.addInPlace(v), Vector3.Zero())
              .scaleInPlace(1 / points.length);
            return Vector3.TransformCoordinates(middle, into);
          });
        });
      for (const id of SCENE_IDS.slice(0, -1)) {
        const drawn = seen();
        state = transition(state, { type: 'advance-scene', checkpoint: id });
        lake.update(state);
        const next = state.episode.checkpoint!;
        // The walk aboard and the walk ashore are steps on the land.
        const afloat = !['teaching', 'return'].includes(next);
        let last = afloat ? drawn : undefined;
        for (let k = 0; k < 140; k++) {
          now += 50;
          lake.renderFrame();
          const lies = lie();
          lies.forEach((point, i) =>
            expect(
              Vector3.Distance(point, lay[i]!),
              `${next} at ${((k + 1) * 0.05).toFixed(2)}s: ${things[i]!.name}`,
            ).toBeLessThan(0.45),
          );
          lay = lies;
          if (!last || k > 40) continue;
          const at = seen();
          at.forEach((joints, i) =>
            joints.forEach((point, j) =>
              expect(
                Vector3.Distance(point, last![i]![j]!),
                `${next} at ${((k + 1) * 0.05).toFixed(2)}s: ${inBoat[i]!.id}`,
              ).toBeLessThan(0.16),
            ),
          );
          last = at;
        }
        if (!afloat) continue;
        // The water's edge is at -12: far enough astern to be out of every one of these pictures.
        for (const { boat } of inBoat) expect(boat.position.x, next).toBeGreaterThan(-0.5);
        expect(inBoat[0]!.boat.position.x, next).toBeGreaterThan(4);
      }
    } finally {
      lake.dispose();
    }
  }, 60_000);

  /**
   * Each move was made whole for a reader who waits for it. Read on in the middle of one, the
   * boats were turned straight ahead in a frame, a net half let down lay spread, Simon and John
   * began their washing over, and the four on the shore were found facing where they went.
   */
  it('leaves nobody and nothing out of place when the account is read on early', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let now = 1000;
    vi.stubGlobal('performance', { now: () => now });
    for (const wait of [700, 1500, 2300]) {
      let state = onLake();
      const lake = new LakeRegion(engine, state);
      try {
        await lake.load(() => {});
        lake.update(state);
        lake.applySettings({ ...DEFAULT_SETTINGS, reducedMotion: false });
        lake.setPaused(false);
        const node = (name: string) => lake.scene.getTransformNodeByName(name)!;
        const four = ['jesus', 'simon', 'james', 'john'];
        const boats = [node('lake-boat-0'), node('lake-boat-1')];
        const nets = ['folded', 'cast', 'full'].map((id) => node('lake-net-' + id));
        const heading = (of: TransformNode) => {
          const ahead = Vector3.TransformNormal(Vector3.Forward(), of.computeWorldMatrix(true));
          return Math.atan2(ahead.x, ahead.z);
        };
        const seen = () => ({
          turned: [...boats, ...four.map((id) => node('lake-' + id))].map(heading),
          heads: four.map((id) => {
            const head = node(`lake-${id}:head`);
            head.computeWorldMatrix(true);
            return head.getAbsolutePosition().clone();
          }),
          nets: nets.map((net) => ({
            shown: net.isEnabled(),
            at: net.position.clone(),
            size: net.scaling.x,
          })),
        });
        for (let k = 0; k < 40; k++) {
          now += 25;
          lake.renderFrame();
        }
        let last = seen();
        for (const id of SCENE_IDS.slice(0, -1)) {
          state = transition(state, { type: 'advance-scene', checkpoint: id });
          lake.update(state);
          const next = state.episode.checkpoint!;
          for (let at = 25; at <= wait; at += 25) {
            now += 25;
            lake.renderFrame();
            const what = `${next} at ${at} ms, read on every ${wait}`;
            const drawn = seen();
            drawn.turned.forEach((turn, i) =>
              expect(
                Math.abs(
                  Math.atan2(Math.sin(turn - last.turned[i]!), Math.cos(turn - last.turned[i]!)),
                ),
                `${what}: ${i < 2 ? 'boat ' + i : four[i - 2]}`,
              ).toBeLessThan(i < 2 ? 0.07 : 0.6),
            );
            drawn.heads.forEach((head, i) =>
              expect(Vector3.Distance(head, last.heads[i]!), `${what}: ${four[i]}`).toBeLessThan(
                0.24,
              ),
            );
            drawn.nets.forEach((net, i) => {
              const was = last.nets[i]!;
              if (!net.shown || !was.shown) return;
              expect(Vector3.Distance(net.at, was.at), `${what}: net ${i}`).toBeLessThan(0.12);
              expect(Math.abs(net.size - was.size), `${what}: net ${i}`).toBeLessThan(0.12);
            });
            last = drawn;
          }
        }
      } finally {
        lake.dispose();
      }
    }
  }, 60_000);

  it('fills Simon’s boat from the net, and the partners’ once it comes alongside', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.update(state);
      lake.renderFrame();
      for (const id of SCENE_IDS.slice(0, SCENE_IDS.indexOf('partners')))
        state = transition(state, { type: 'advance-scene', checkpoint: id });
      lake.update(state);
      expect(state.episode.checkpoint).toBe('partners');
      const staged = lake as unknown as {
        entrance: number;
        crossing: number;
        positionScene(dt: number): void;
      };
      const { crossing } = staged;
      const baskets = [0, 1].map((boat) =>
        [0, 1, 2].map((j) => lake.scene.getTransformNodeByName(`boat-${boat}-catch-${j}`)!),
      );
      const heights = () => baskets.map((boat) => boat.map((b) => b.position.y));
      staged.entrance = 0;
      staged.positionScene(0);
      // Below the hull's floor, out of sight, before any is hauled in.
      for (const y of heights().flat()) expect(y).toBeLessThan(-0.2);
      let last = heights().flat();
      for (let entrance = 0.05; entrance <= crossing + 2.1; entrance += 0.05) {
        staged.entrance = entrance;
        staged.positionScene(0);
        const now = heights();
        for (const [k, y] of now.flat().entries())
          expect(Math.abs(y - last[k]!), `${k} at ${entrance.toFixed(2)}`).toBeLessThan(0.05);
        // The partners' boat is filled only once it has come up to the first.
        if (Math.abs(entrance - crossing) < 0.026) {
          for (const y of now[0]!) expect(y).toBeCloseTo(0.1, 2);
          for (const y of now[1]!) expect(y).toBeLessThan(-0.3);
        }
        last = now.flat();
      }
      for (const y of last) expect(y).toBeCloseTo(0.1, 5);
      // Read on before the partners' boat is full, and it goes on filling.
      staged.entrance = crossing + 0.4;
      staged.positionScene(0);
      const part = heights();
      expect(part[1]![0]).toBeLessThan(0);
      const early = transition(state, { type: 'advance-scene', checkpoint: 'partners' });
      lake.update(early);
      last = part.flat();
      for (let entrance = 0; entrance <= 2.5; entrance += 0.05) {
        staged.entrance = entrance;
        staged.positionScene(0);
        const now = heights().flat();
        for (const [k, y] of now.entries())
          expect(Math.abs(y - last[k]!), `read on, ${k} at ${entrance.toFixed(2)}`).toBeLessThan(
            0.05,
          );
        last = now;
      }
      for (const y of last) expect(y).toBeCloseTo(0.1, 5);
      lake.update(state);
      // Scenes after it find both boats already full.
      state = transition(state, { type: 'advance-scene', checkpoint: 'partners' });
      lake.update(state);
      staged.entrance = 0;
      staged.positionScene(0);
      for (const y of heights().flat()) expect(y).toBeCloseTo(0.1, 5);
    } finally {
      lake.dispose();
    }
  }, 15_000);

  /** Luke 5:3. Once he had boarded, the crowd on the shore stood with their backs to the lake. */
  it('turns the crowd on the shore to him, teaching from the boat and coming ashore', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.update(state);
      lake.renderFrame();
      const crowd = (lake as unknown as { extras: Actor[] }).extras;
      const jesus = lake.scene.getTransformNodeByName('lake-jesus')!;
      for (const id of SCENE_IDS.slice(0, -1)) {
        state = transition(state, { type: 'advance-scene', checkpoint: id });
        lake.update(state);
        lake.renderFrame();
        const checkpoint = state.episode.checkpoint!;
        jesus.computeWorldMatrix(true);
        const at = jesus.getAbsolutePosition();
        for (const actor of crowd) {
          const root = actor.root;
          root.computeWorldMatrix(true);
          // The model's front is its local -z, as Actor.face turns it.
          const facing = Vector3.TransformNormal(new Vector3(0, 0, -1), root.getWorldMatrix());
          const toward = at.subtract(root.position);
          toward.y = 0;
          expect(
            Vector3.Dot(facing.normalize(), toward.normalize()),
            `${root.name} in ${checkpoint}`,
          ).toBeGreaterThan(0.9);
        }
      }
    } finally {
      lake.dispose();
    }
  });

  /**
   * At the account's close the four stood on the sand all at once, four-fifths of the way through
   * the boats' run in, while both hulls were still a metre and more out on the water.
   */
  it('brings the four ashore from their own boats once the boats come to land', async () => {
    const { canvas } = studio();
    engine.getRenderingCanvas = () => canvas;
    vi.stubGlobal('document', { hidden: false });
    let state = onLake();
    const lake = new LakeRegion(engine, state);
    try {
      await lake.load(() => {});
      lake.renderFrame();
      for (const id of SCENE_IDS.slice(0, -1))
        state = transition(state, { type: 'advance-scene', checkpoint: id });
      lake.update(state);
      const staged = lake as unknown as { entrance: number; positionScene(dt: number): void };
      const four = ['jesus', 'simon', 'james', 'john'].map((id) =>
        lake.scene.getTransformNodeByName('lake-' + id)!,
      );
      const boats = [0, 1].map((i) => lake.scene.getTransformNodeByName('lake-boat-' + i)!);
      let last: Vector3[] | undefined;
      for (let entrance = 0; entrance <= 6.701; entrance += 0.05) {
        staged.entrance = entrance;
        staged.positionScene(0);
        for (const b of boats) b.computeWorldMatrix(true);
        const now = four.map((n) => n.computeWorldMatrix(true) && n.getAbsolutePosition().clone());
        // Rowed in, and still aboard until the hulls lie at the waterline.
        if (entrance < 3.99) for (const n of four) expect(n.parent, `${entrance}`).not.toBeNull();
        if (last && entrance > 3.99)
          for (const [i, p] of now.entries())
            expect(
              Math.hypot(p.x - last[i]!.x, p.z - last[i]!.z),
              `${four[i]!.name} at ${entrance.toFixed(2)}`,
            ).toBeLessThan(0.12);
        last = now;
      }
      // On the dry sand, each beside his own boat.
      for (const [i, n] of four.entries()) {
        expect(n.parent).toBeNull();
        expect(n.position.x, n.name).toBeLessThan(-12);
        expect(Math.abs(n.position.z - boats[i < 2 ? 0 : 1]!.position.z), n.name).toBeLessThan(1.6);
      }
    } finally {
      lake.dispose();
    }
  }, 15_000);
});
