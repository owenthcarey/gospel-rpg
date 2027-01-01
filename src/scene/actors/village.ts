import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { episodePlaces, interactables, isLand, obstacles } from '../../content/region';
import { lifePlaces } from '../../content/life/places';
import type { ActorAsset } from '../../content/assets';
import type { GameState, Point, Settings } from '../../game/types';
import { smoothPath } from '../../game/navigation';
import { findPath, WalkGrid } from '../../game/pathfinding';
import { storedJarObstacles } from '../../game/harbor/arrangement';
import { villagePresentation } from '../../game/episode/presentation';
import type { AssetLibrary, Model } from '../assets';
import { looseRope } from '../loose-rope';
import { Actor, ownMoment } from './actor';

/** Where Jesus stands by the water, whom the neighbors come to hear. */
const TEACHER = interactables.find((place) => place.id === 'jesus')!;
/** What Simon's partners look to where they stand: the boats and the water. */
const WATER = { x: 8, z: 2 };
/** Where each comes onto the shore from, as Simon's work there begins: either end of it. */
const PARTNERS_FROM: Readonly<Record<string, Point>> = {
  james: { x: -3, z: 14 },
  john: { x: 0, z: -14 },
};
/**
 * The ground people come up over. A small basket of cord stands on it, which the traveler may step
 * across to reach into, and nobody else has cause to walk through.
 */
const CORD = lifePlaces.capernaum.find((place) => place.id === 'cord-basket')!;
const groundNow = (state: GameState) =>
  new WalkGrid(
    [...obstacles, ...storedJarObstacles(state), { x: CORD.x, z: CORD.z, width: 0.4, depth: 0.4 }],
    isLand,
  );
/** Seconds from one of them setting off to the next. */
const FOLLOWS = 0.23;

export class VillageActivity {
  conversationActor(id: string): Actor | undefined {
    return this.actors.get(id);
  }
  /** Where one of Simon's partners is, on the way to where he will stand and then there. */
  position(id: string): Point | undefined {
    const root = this.actors.get(id)?.root;
    return root?.isEnabled() ? { x: root.position.x, z: root.position.z } : undefined;
  }
  private actors = new Map<string, Actor>();
  private crowd: Actor[] = [];
  private props = new Map<string, Model>();
  private looseRope: AbstractMesh;
  private lastState = '';
  private started = false;
  private gathered = false;
  private highQuality = true;
  private reduced = false;
  private returned = false;
  private gesture = 0;
  private boatOrigins: Vector3[];
  private crowdOrigins: Vector3[] = [];
  constructor(
    library: AssetLibrary,
    scene: Scene,
    private player: Actor,
    private originalPeople: Map<string, TransformNode>,
    private boats: TransformNode[],
  ) {
    this.boatOrigins = boats.map((boat) => boat.position.clone());
    for (const person of episodePlaces.filter((p) => p.asset)) {
      const actor = new Actor(
        library.instantiate(person.asset as ActorAsset, person.id, person.id),
        true,
      );
      actor.begins = ownMoment(this.actors.size);
      actor.root.position.set(person.x, 0, person.z);
      actor.face(WATER);
      this.actors.set(person.id, actor);
    }
    // About the bench and the mat, none of them on ground the bench takes up, and dealt so that
    // no one crosses another's way in coming up.
    const crowdSpots = [
      { x: 1, z: 6 },
      { x: 4, z: 5 },
      { x: 1, z: 11 },
      { x: 1, z: 8 },
      { x: 2, z: 10 },
      { x: 4, z: 10 },
    ];
    for (let i = 0; i < crowdSpots.length; i++) {
      const actor = new Actor(
        library.instantiate(i % 3 === 0 ? 'miriam' : 'villager', 'neighbor-' + i),
        true,
      );
      actor.begins = ownMoment(i);
      actor.root.position.set(crowdSpots[i]!.x, 0, crowdSpots[i]!.z);
      actor.root.scaling.setAll(0.93 + (i % 3) * 0.035);
      actor.face(TEACHER);
      this.crowdOrigins.push(actor.root.position.clone());
      this.crowd.push(actor);
    }
    const prop = (
      key: string,
      asset: Parameters<AssetLibrary['instantiate']>[0],
      x: number,
      z: number,
      y = 0,
      interaction?: string,
    ) => {
      const model = library.instantiate(asset, key, interaction);
      model.root.position.set(x, y, z);
      this.props.set(key, model);
      return model;
    };
    prop('market-basket', 'basket_empty', -4.5, 0.5, 0, 'supply-basket');
    prop('landing-basket', 'basket_empty', 6.3, -1, 0, 'landing');
    prop('landing-full', 'basket_fish', 6.3, -1, 0, 'landing');
    prop('carried', 'basket_empty', 0, 0);
    this.player.attach(this.props.get('carried')!);
    prop('delivered-bread', 'bread_bundle', 6.45, 0.2, 0.72);
    prop('delivered-net', 'net_folded', 7.2, 0.5, 0.576);
    prop('rack-net', 'net_folded', 4, -6.5, 0.01, 'nets');
    prop('rope-coil', 'mooring', 7, 3, 0, 'mooring');
    prop('place-mat', 'landing_mat', 3, 9, 0.02, 'gathering');
    for (let i = 0; i < 4; i++) {
      prop('catch-' + i, 'basket_fish', 9.8 + (i % 2) * 0.65, 1 + Math.floor(i / 2) * 0.6, 0.14);
    }
    const ropeMaterial = new StandardMaterial('loose-rope-material', scene);
    ropeMaterial.diffuseColor = Color3.FromHexString('#7f6a47');
    ropeMaterial.specularColor = Color3.Black();
    // Let fall from the post it is made fast to, and across the path.
    this.looseRope = looseRope(
      'loose-rope',
      [
        [6.95, 2.95],
        [6.35, 2.45],
        [5.75, 2.75],
        [5.5, 3.3],
        [5.05, 3.2],
        [5.1, 2.6],
        [4.6, 2.3],
        [4.2, 2.65],
      ].map(([x, z]) => new Vector3(x, 0.045, z)),
      ropeMaterial,
      scene,
    );
    this.looseRope.metadata = { interactionId: 'mooring', examine: 'loose-rope' };
  }
  update(state: GameState): void {
    const p = villagePresentation(state);
    const key = JSON.stringify(p);
    if (key === this.lastState) return;
    const found = !this.lastState;
    this.lastState = key;
    const enabled = (id: string, value: boolean) => this.props.get(id)!.root.setEnabled(value);
    // What is to be put in order lies about before Simon asks for it, as he says it does.
    enabled('market-basket', !p.basketPlaced && !p.carrying);
    enabled('landing-basket', p.basketPlaced && !p.returned);
    enabled('landing-full', p.returned && p.basketReceived);
    enabled('carried', p.carrying);
    enabled('delivered-bread', p.delivered);
    enabled('delivered-net', p.delivered);
    enabled('rack-net', !p.tookNet);
    enabled('rope-coil', true);
    enabled('place-mat', p.gathering);
    this.looseRope.setEnabled(!p.ropeCoiled);
    for (let i = 0; i < 4; i++) enabled('catch-' + i, p.returned);
    for (const id of ['simon', 'jesus']) this.originalPeople.get(id)?.setEnabled(!p.returned);
    for (const actor of this.actors.values())
      actor.root.setEnabled(p.episodeStarted && !p.returned);
    // They come to the shore as the work on it begins, and are found there afterwards.
    const begins = p.episodeStarted && !this.started && !found,
      gathers = p.gathering && !this.gathered && !found,
      ground = begins || gathers ? groundNow(state) : undefined;
    if (ground && begins)
      for (const { id, x, z } of episodePlaces.filter((place) => PARTNERS_FROM[place.id])) {
        const actor = this.actors.get(id)!,
          from = ground.nearest(PARTNERS_FROM[id]!)!;
        actor.root.position.set(from.x, 0, from.z);
        const way = smoothPath(ground, from, findPath(ground, from, ground.nearest({ x, z })!));
        actor.walk([...way, { x, z }], WATER);
      }
    this.started = p.episodeStarted;
    this.returned = p.returned;
    // Found gathered already, on coming back to the shore, they are there and not walking up again.
    if (ground && gathers) {
      // Short authored routes use the same collision grid as the traveler.
      this.crowd.forEach((actor, i) => {
        const to = this.crowdOrigins[i]!;
        const from = ground.nearest({ x: -3 + (i % 2), z: i - 1 }) ?? to;
        actor.root.position.set(from.x, 0, from.z);
        // The foremost set off first, rather than all in step like a squad.
        const way = smoothPath(ground, from, findPath(ground, from, to));
        actor.walk(way, TEACHER, (this.crowd.length - 1 - i) * FOLLOWS);
      });
    }
    this.gathered = p.gathering;
    this.crowd.forEach((actor, i) =>
      actor.root.setEnabled(p.gathering && !p.returned && (this.highQuality || i < 3)),
    );
    // Both boats remain visible after the fishermen leave.
    this.boats.forEach((boat, i) => {
      if (p.returned) {
        boat.position.x = 10.5 + i * 1.4;
        boat.position.z = 1.3 + i * 3.2;
      } else {
        boat.position.x = this.boatOrigins[i]!.x;
        boat.position.z = this.boatOrigins[i]!.z;
      }
    });
  }
  perform(): void {
    this.gesture = 1.6;
  }
  playerClip(moving: boolean, carrying: boolean): 'Idle' | 'Walk' | 'Carry' | 'Haul' {
    if (this.gesture > 0) return 'Haul';
    if (carrying) return 'Carry';
    return moving ? 'Walk' : 'Idle';
  }
  tick(dt: number, paused: boolean): void {
    if (paused) return;
    this.gesture = Math.max(0, this.gesture - dt);
    for (const actor of [...this.actors.values(), ...this.crowd]) {
      if (actor.root.isEnabled()) actor.tick(dt, this.reduced);
    }
  }
  settings(settings: Settings): void {
    this.highQuality = settings.quality === 'high';
    this.reduced = settings.reducedMotion;
    this.crowd.forEach((actor, i) =>
      actor.root.setEnabled(this.gathered && !this.returned && (this.highQuality || i < 3)),
    );
  }
  dispose(): void {
    // The region scene owns mesh disposal; these release animation groups explicitly.
    for (const actor of [...this.actors.values(), ...this.crowd]) actor.dispose();
  }
}
