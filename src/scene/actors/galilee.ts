import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { GameState, Point, Settings } from '../../game/types';
import type { ExplorationRegion } from '../../game/campaign/types';
import type { AssetLibrary, Model } from '../assets';
import type { AssetId } from '../../content/assets';
import { groundHeight } from '../../content/campaign/layouts';
import { CHANNEL_IDS, REST_SITES, REST_SUPPLIES } from '../../game/galilee/types';
import { channelPosition, ports, traceWater } from '../../game/galilee/channel';
import { REST_LAYOUTS, supplyPosition } from '../../game/galilee/arrangement';
import { Actor, ownMoment } from './actor';
import { TakesPlace, coming, type Place } from './takes-place';

/** To the spring's basins from the north, by the road and round behind them. */
const DOWN_THE_ROAD = [
  { x: 0.2, z: 10 },
  { x: 0.2, z: -2 },
  { x: 5, z: -2.9 },
  { x: 10.4, z: -3 },
];

/** Saved geometry arrangements and decorative company are rebuilt at every checkpoint. */
export class GalileeActivity {
  private models = new Map<string, Model>();
  private water = new Map<string, Mesh>();
  private previews: Mesh[] = [];
  private sockets = new Map<string, Mesh>();
  private company: Actor[] = [];
  private places: TakesPlace[] = [];
  /** Whether the work here was finished when last looked at, once it has been. */
  private finished?: boolean;
  private still = false;
  private elapsed = 0;
  private material: StandardMaterial;
  /** The chosen spot is swept earth, not water: a pale scuffed ring and darker beds. */
  private sweptRing?: StandardMaterial;
  private sweptBed?: StandardMaterial;
  constructor(
    private library: AssetLibrary,
    private scene: Scene,
    private region: ExplorationRegion,
  ) {
    // Lit by the sun and sky, as the lake's shallows are; a stronger glow of its own made the
    // channel a flat, near-white cyan beside the basin it fills.
    this.material = new StandardMaterial('galilee-water', scene);
    this.material.diffuseColor = Color3.FromHexString('#3f7f8c');
    this.material.emissiveColor = Color3.FromHexString('#0d1d21');
    this.material.specularColor = Color3.Black();
    if (region === 'galilean-road') {
      for (const id of CHANNEL_IDS) {
        const p = channelPosition(id);
        this.prop(
          id,
          id === 'entry' ? 'channel_straight' : 'channel_bend',
          p.x,
          p.z,
          'channel-' + id,
        );
        for (let d = 0; d < 4; d++) this.pool(id + '-' + d, p.x, p.z, 0.29, 1.03);
      }
      this.prop('north-basin', 'water_basin', 8, -5, 'spring-basins').root.rotation.y = Math.PI;
      this.prop('south-basin', 'water_basin', 8, -9, 'spring-basins').root.rotation.y = Math.PI;
      this.pool('north-basin', 8, -5, 1.22, 1.22, 0.168);
      this.pool('south-basin', 8, -9, 1.22, 1.22, 0.168);
      this.pool('north-inlet', 7.2, -5, 0.48, 0.29, 0.16);
      this.pool('south-inlet', 7.2, -9, 0.48, 0.29, 0.16);
      this.prop('source', 'spring_marker', 2, -7, 'spring-source');
      this.pool('source-flow', 2.9, -7, 1.25, 0.27, 0.14);
      this.prop('rack', 'supply_rack', 4, -11, 'spring-tools');
      this.prop('scoop', 'channel_scoop', 4, -11, 'spring-tools', 0.69);
      this.prop('inlet-stones', 'rock', 3, -7, 'spring-source').root.scaling.setAll(0.32);
      this.prop('silt', 'rock', 4, -7, 'channel-entry').root.scaling.set(0.4, 0.07, 0.34);
      const actor = new Actor(library.instantiate('villager', 'galilee-water-traveler'), true);
      actor.root.setEnabled(false);
      this.company.push(actor);
      this.places.push(
        new TakesPlace(actor, { x: 9.3, z: -5, rotation: Math.PI / 2 }, 'Kneel', this.ground),
      );
    }
    if (region === 'roadside-farm') {
      this.sweptRing = this.earth('galilee-swept-ring', '#cbb586');
      this.sweptBed = this.earth('galilee-swept-bed', '#8f7448');
      this.prop('rack', 'supply_rack', -3, 0, 'rest-supplies');
      for (const [i, id] of REST_SUPPLIES.entries())
        this.prop(
          'stored-' + id,
          id === 'mat' ? 'resting_mat' : id === 'water' ? 'jug' : 'reed_screen',
          -3 + (i - 1) * 0.45,
          0,
          'rest-supplies',
          0.69,
        ).root.scaling.setAll(id === 'screen' ? 0.45 : 0.4);
      for (const site of REST_SITES) {
        const p = REST_LAYOUTS[site];
        this.prop(site + '-bench', 'bench', p.x, p.z + 0.9, 'rest-' + site).root.scaling.x = 0.72;
        for (const id of REST_SUPPLIES)
          this.prop(
            site + '-' + id,
            id === 'mat' ? 'resting_mat' : id === 'water' ? 'jug' : 'reed_screen',
            p.x,
            p.z,
            'rest-' + site,
          );
        const preview = CreateTorus(
          'galilee-' + site + '-placement',
          { diameter: 2.8, thickness: 0.045, tessellation: 32 },
          scene,
        );
        preview.position.set(p.x, groundHeight(region, p) + 0.04, p.z);
        preview.material = this.sweptRing;
        preview.isPickable = false;
        this.previews.push(preview);
        for (const id of REST_SUPPLIES) {
          const socket = CreateBox(
            'galilee-socket-' + site + '-' + id,
            {
              width: id === 'mat' ? 1.5 : id === 'water' ? 0.42 : 1.6,
              depth: id === 'mat' ? 1.35 : id === 'water' ? 0.42 : 0.15,
              height: 0.025,
            },
            scene,
          );
          socket.material = this.sweptBed;
          socket.isPickable = false;
          this.sockets.set(site + '-' + id, socket);
        }
      }
      for (let i = 0; i < 2; i++) {
        const actor = new Actor(
          library.instantiate('villager', 'galilee-resting-traveler-' + i),
          true,
        );
        actor.begins = ownMoment(i);
        actor.root.setEnabled(false);
        this.company.push(actor);
        this.places.push(
          new TakesPlace(actor, { x: -5, z: -5.1, rotation: 0 }, 'BenchSit', this.ground),
        );
      }
    }
  }
  private earth(name: string, hex: string): StandardMaterial {
    const material = new StandardMaterial(name, this.scene);
    material.diffuseColor = Color3.FromHexString(hex);
    material.specularColor = Color3.Black();
    return material;
  }
  private prop(id: string, asset: AssetId, x: number, z: number, target?: string, y = 0): Model {
    const model = this.library.instantiate(asset, 'galilee-' + id, target);
    model.root.position.set(x, groundHeight(this.region, { x, z }) + y, z);
    this.models.set(id, model);
    return model;
  }
  private pool(id: string, x: number, z: number, width: number, depth: number, y = 0.145): void {
    const mesh = CreateBox('galilee-water-' + id, { width, depth, height: 0.016 }, this.scene);
    mesh.position.set(x, groundHeight(this.region, { x, z }) + y, z);
    mesh.material = this.material;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    this.water.set(id, mesh);
  }
  update(s: GameState): void {
    const g = s.galilee;
    if (this.region === 'galilean-road') {
      const flow = traceWater(g.spring.turns);
      for (const mesh of this.water.values()) mesh.setEnabled(false);
      for (const id of CHANNEL_IDS) {
        const p = channelPosition(id),
          rotation = g.spring.turns[id];
        // Imported static GLBs reflect X; rotate the NW bend into the solver's NE basis.
        this.models.get(id)!.root.rotation.y =
          ((rotation + (id === 'entry' ? 0 : 1)) * Math.PI) / 2;
        for (let d = 0; d < 4; d++) {
          const mesh = this.water.get(id + '-' + d)!;
          const delta = [
            { x: 0, z: 0.5 },
            { x: 0.5, z: 0 },
            { x: 0, z: -0.5 },
            { x: -0.5, z: 0 },
          ][d]!;
          mesh.position.set(p.x + delta.x, groundHeight(this.region, p) + 0.145, p.z + delta.z);
          mesh.rotation.y = (d * Math.PI) / 2;
          mesh.setEnabled(
            g.spring.tested &&
              flow.path.includes(id) &&
              ports(id, rotation).includes(d as 0 | 1 | 2 | 3),
          );
        }
      }
      this.water.get('source-flow')!.setEnabled(g.spring.tested);
      if (g.spring.tested && flow.outlet) {
        this.water.get(flow.outlet + '-basin')!.setEnabled(true);
        this.water.get(flow.outlet + '-inlet')!.setEnabled(true);
      }
      for (const id of ['inlet', 'silt'] as const) {
        const model = this.models.get(id === 'inlet' ? 'inlet-stones' : 'silt')!;
        const cleared = g.spring.cleared.includes(id);
        model.root.position.x = cleared ? 2.1 : id === 'inlet' ? 3 : 4;
        model.root.position.z = cleared ? -8.5 - (id === 'silt' ? 0.6 : 0) : -7;
        model.root.position.y = groundHeight(this.region, model.root.position);
      }
      this.models.get('scoop')!.root.setEnabled(s.campaign.carrying !== 'channel-scoop');
      const at = { x: 9.3, z: flow.outlet === 'north' ? -5 : -9, rotation: Math.PI / 2 };
      this.gathers(g.spring.stage === 'complete', [
        { place: at, way: [...DOWN_THE_ROAD, { x: 10.7, z: at.z }] },
      ]);
      this.scene.metadata = {
        ...this.scene.metadata,
        galilee: { flow: g.spring.tested ? flow : null, turns: g.spring.turns },
      };
    }
    if (this.region === 'roadside-farm') {
      const r = g.shelter;
      for (const [i, site] of REST_SITES.entries()) {
        const here = r.site === site,
          p = REST_LAYOUTS[site];
        this.previews[i]!.setEnabled(here && r.stage !== 'complete');
        for (const id of REST_SUPPLIES) {
          const model = this.models.get(site + '-' + id)!,
            point = supplyPosition(site, id, r.screen);
          model.root.setEnabled(here && r.placed.includes(id));
          model.root.position.set(point.x, groundHeight(this.region, point) + 0.03, point.z);
          if (id === 'screen') model.root.rotation.y = (r.screen * Math.PI) / 2;
          const socket = this.sockets.get(site + '-' + id)!;
          socket.position.set(point.x, groundHeight(this.region, point) + 0.045, point.z);
          socket.rotation.y = id === 'screen' ? (r.screen * Math.PI) / 2 : 0;
          socket.setEnabled(here && r.stage === 'arranging' && !r.placed.includes(id));
        }
        this.models.get(site + '-bench')!.root.setEnabled(true);
        if (here)
          this.gathers(
            r.stage === 'complete',
            this.company.map((_, n) => {
              const x = p.x + (n ? 0.4 : -0.4);
              // Seated on the bench as every neighbor on one is: skirt over the lap, not jutting.
              return {
                place: { x, z: p.z + 0.9, rotation: 0 },
                way: [
                  { x: n ? 0.6 : -0.6, z: n ? -13.4 : -12.4 },
                  { x: p.x < 0 ? -1.2 : 5.6, z: -7.6 },
                  { x, z: p.z - 1.2 },
                ],
              };
            }),
          );
      }
      for (const id of REST_SUPPLIES)
        this.models
          .get('stored-' + id)!
          .root.setEnabled(!r.placed.includes(id) && s.campaign.carrying !== 'rest-' + id);
      if (!r.site) this.gathers(false, []);
      this.scene.metadata = {
        ...this.scene.metadata,
        galilee: { site: r.site, placed: r.placed, screen: r.screen, stage: r.stage },
      };
    }
  }
  private ground = (at: Point): number => groundHeight(this.region, at);
  /** Those whom finished work has brought: on their way if it is finished just now. */
  private gathers(finished: boolean, to: { place: Place; way: Point[] }[]): void {
    for (const [i, { place, way }] of to.entries()) {
      const taken = this.places[i]!;
      if (finished && this.finished === false && !this.still) taken.comes(way, 0, place);
      else if (!taken.going) taken.settled(place);
    }
    this.finished = finished;
    for (const actor of this.company) actor.root.setEnabled(finished);
  }
  /** Whoever goes by that name, if they are still on their way here. */
  coming(name: string | undefined): TakesPlace | undefined {
    return coming(this.company, this.places, name);
  }
  settings(s: Settings): void {
    this.still = s.reducedMotion;
  }
  tick(dt: number): void {
    this.elapsed += dt;
    for (const [i, actor] of this.company.entries())
      if (actor.root.isEnabled()) this.places[i]!.tick(dt, this.still);
    this.material.alpha = this.still ? 1 : 0.92 + Math.sin(this.elapsed * 0.7) * 0.05;
  }
}
